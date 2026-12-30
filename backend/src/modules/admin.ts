import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { reason } from '../lib/validation.js';
import { identity, requireAuth } from '../middleware/auth.js';
import providerAdmin from './admin/providers.js';
import { findMatches } from './discovery.js';
import { getDashboard } from './admin/dashboard.js';
import { reportingDayStart } from './admin/reporting.js';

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

router.get('/dashboard', async (req, res) => {
  const { days } = z.object({
    days: z.enum(['7', '14', '30']).default('7'),
  }).parse(req.query);
  res.json(await getDashboard(Number(days)));
});
router.use('/vendors', providerAdmin);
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
    ? new Date(reportingDayStart(input.to).getTime() + 86400000)
    : undefined;
  const bookings = await db.booking.findMany({
    where: {
      status: input.status,
      createdAt: {
        gte: input.from ? reportingDayStart(input.from) : undefined,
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
