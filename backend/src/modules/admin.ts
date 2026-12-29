import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { reason } from '../lib/validation.js';
import { identity, requireAuth } from '../middleware/auth.js';
import { vendorView } from './vendors.js';
import { findMatches } from './discovery.js';

const router = Router();
router.use(requireAuth('ADMIN'));
router.get('/summary', async (_req, res) => {
  const [pendingVendors, activeVendors, requests, confirmed, cancelled] = await db.$transaction([
    db.vendor.count({ where: { verification: 'PENDING' } }),
    db.vendor.count({ where: { verification: 'APPROVED', accountStatus: 'ACTIVE' } }),
    db.booking.count({ where: { status: 'REQUESTED' } }),
    db.booking.count({ where: { status: 'CONFIRMED' } }),
    db.booking.count({ where: { status: 'CANCELLED' } }),
  ]);
  res.json({ pendingVendors, activeVendors, requests, confirmed, cancelled });
});
router.get('/vendors', async (_req, res) => {
  const vendors = await db.vendor.findMany({
    select: vendorView,
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({ vendors });
});
router.post('/vendors/:id/review', async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const input = z
    .object({
      decision: z.enum(['APPROVED', 'REJECTED']),
      reason,
      evidenceReviewed: z.boolean().default(false),
    })
    .parse(req.body);
  const actor = identity(req);
  const vendor = await db.$transaction(
    async (tx) => {
      const record = await tx.vendor.findUnique({ where: { id }, include: { evidence: true } });
      if (!record) throw new AppError(404, 'Application not found.');
      if (record.verification !== 'PENDING')
        throw new AppError(409, 'This application has already been reviewed.');
      if (
        input.decision === 'APPROVED' &&
        (!input.evidenceReviewed ||
          !['IDENTITY', 'BUSINESS_REGISTRATION'].every((type) =>
            record.evidence.some((e) => e.type === type),
          ))
      ) {
        throw new AppError(
          409,
          'Review both required documents and attest to the review before approval.',
        );
      }
      await tx.branch.updateMany({
        where: { vendorId: id },
        data: { approved: input.decision === 'APPROVED', availability: 'OFFLINE' },
      });
      const result = await tx.vendor.update({
        where: { id },
        data: {
          verification: input.decision,
          accountStatus: input.decision === 'APPROVED' ? 'ACTIVE' : 'INACTIVE',
          reviewNote: input.reason,
          reviewedAt: new Date(),
          reviewedBy: actor.id,
        },
        select: vendorView,
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'VENDOR_REVIEWED',
          entityType: 'Vendor',
          entityId: id,
          details: { decision: input.decision, reason: input.reason },
        },
      });
      return result;
    },
    { isolationLevel: 'Serializable' },
  );
  res.json({ vendor });
});
router.patch('/vendors/:id/account', async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const input = z
    .object({ status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']), reason })
    .parse(req.body);
  const actor = identity(req);
  const updated = await db.$transaction(
    async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id }, include: { branches: true } });
      if (!vendor) throw new AppError(404, 'Provider not found.');
      if (input.status === 'ACTIVE' && vendor.verification !== 'APPROVED')
        throw new AppError(409, 'Verify the provider first.');
      if (input.status !== 'ACTIVE' && vendor.branches.some((b) => b.reserved > 0))
        throw new AppError(409, 'Resolve confirmed bookings before disabling this provider.');
      if (input.status !== 'ACTIVE')
        await tx.branch.updateMany({ where: { vendorId: id }, data: { availability: 'OFFLINE' } });
      const result = await tx.vendor.update({
        where: { id },
        data: { accountStatus: input.status },
        select: vendorView,
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'VENDOR_ACCOUNT_CHANGED',
          entityType: 'Vendor',
          entityId: id,
          details: { from: vendor.accountStatus, to: input.status, reason: input.reason },
        },
      });
      return result;
    },
    { isolationLevel: 'Serializable' },
  );
  res.json({ vendor: updated });
});
const date = z.iso.date();
router.get('/bookings', async (req, res) => {
  const input = z
    .object({
      status: z.enum(['REQUESTED', 'CONFIRMED', 'CANCELLED']).optional(),
      from: date.optional(),
      to: date.optional(),
    })
    .parse(req.query);
  if (input.from && input.to && input.from > input.to)
    throw new AppError(400, 'Start date must precede end date.');
  const toExclusive = input.to
    ? new Date(new Date(input.to + 'T00:00:00Z').getTime() + 86400000)
    : undefined;
  const bookings = await db.booking.findMany({
    where: {
      status: input.status,
      createdAt: {
        gte: input.from ? new Date(input.from + 'T00:00:00Z') : undefined,
        lt: toExclusive,
      },
    },
    select: {
      id: true,
      reference: true,
      name: true,
      phone: true,
      service: true,
      vehicleType: true,
      status: true,
      createdAt: true,
      landmark: true,
      branch: { select: { name: true, vendor: { select: { name: true } } } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({ bookings });
});
router.post('/bookings/:id/confirm', async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const input = z.object({ reason }).parse(req.body);
  const actor = identity(req);
  const booking = await db.$transaction(
    async (tx) => {
      const record = await tx.booking.findUnique({ where: { id } });
      if (!record || !record.branchId) throw new AppError(404, 'Booking not found.');
      if (record.status !== 'REQUESTED')
        throw new AppError(409, 'Only requested bookings can be confirmed.');
      if (
        !(
          await findMatches(tx, {
            latitude: record.latitude,
            longitude: record.longitude,
            service: record.service,
            vehicleType: record.vehicleType,
            branchId: record.branchId,
          })
        ).length
      )
        throw new AppError(
          409,
          'Provider is no longer eligible. Ask the guest to make a new request.',
        );
      const reserved =
        await tx.$executeRaw`UPDATE "Branch" SET reserved = reserved + 1 WHERE id = ${record.branchId}::uuid AND reserved < capacity AND availability = 'ONLINE' AND approved`;
      if (reserved !== 1) throw new AppError(409, 'Provider has no available capacity.');
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'BOOKING_CONFIRMED',
          entityType: 'Booking',
          entityId: id,
          details: { reason: input.reason },
        },
      });
      return tx.booking.update({
        where: { id },
        data: {
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          events: { create: { status: 'CONFIRMED', actorId: actor.id, note: input.reason } },
        },
        select: { reference: true, status: true },
      });
    },
    { isolationLevel: 'Serializable' },
  );
  res.json({ booking });
});
export default router;
