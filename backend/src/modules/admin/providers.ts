import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { reason } from '../../lib/validation.js';
import { identity } from '../../middleware/auth.js';
import { vendorView } from '../vendors.js';
import { bothEvidence, directoryOrder, directoryQuery, directoryWhere, summarizeBases } from './provider-directory.js';

const router = Router();
// The parent admin router authenticates and authorizes every request.
router.get('/', async (req, res) => {
  const input = directoryQuery.parse(req.query);
  const where = directoryWhere(input);
  const result = await db.$transaction(async (tx) => {
    const [total, states, readyToReview] = await Promise.all([
      tx.vendor.count({ where }),
      tx.vendor.groupBy({ by: ['verification', 'accountStatus'], _count: { _all: true } }),
      tx.vendor.count({ where: { AND: [{ verification: 'PENDING' }, bothEvidence] } }),
    ]);
    const pages = Math.max(1, Math.ceil(total / input.pageSize));
    const page = Math.min(input.page, pages);
    const rows = await tx.vendor.findMany({
      where, orderBy: directoryOrder(input.sort),
      skip: (page - 1) * input.pageSize, take: input.pageSize,
      select: {
        id: true, name: true, registrationNo: true, address: true, verification: true,
        accountStatus: true, createdAt: true, isDemo: true,
        branches: { select: { approved: true, availability: true, capacity: true, reserved: true } },
        evidence: { select: { type: true } },
      },
    });
    const count = (verification: string, active?: boolean) => states
      .filter((row) => row.verification === verification && (active === undefined || (row.accountStatus === 'ACTIVE') === active))
      .reduce((sum, row) => sum + row._count._all, 0);
    const summary = {
      all: states.reduce((sum, row) => sum + row._count._all, 0),
      pending: count('PENDING'), active: count('APPROVED', true),
      restricted: count('APPROVED', false), rejected: count('REJECTED'), readyToReview,
    };
    return {
      vendors: rows.map(({ branches, evidence, ...vendor }) => ({
        ...vendor,
        evidenceTypes: evidence.map((file) => file.type),
        ...summarizeBases({ ...vendor, branches }),
      })),
      summary, total, page, pageSize: input.pageSize, pages,
    };
  }, { isolationLevel: 'RepeatableRead' });
  res.json(result);
});

router.get('/:id', async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const result = await db.$transaction(async (tx) => {
    const vendor = await tx.vendor.findUnique({
      where: { id },
      select: { ...vendorView, reviewedBy: true, owner: { select: { name: true, email: true } } },
    });
    if (!vendor) throw new AppError(404, 'Provider not found.');
    const [statusCounts, history, reviewer] = await Promise.all([
      tx.booking.groupBy({
        by: ['status'], where: { branch: { vendorId: id } }, _count: { _all: true },
      }),
      tx.auditLog.findMany({
        where: { OR: [
          { entityType: 'Vendor', entityId: id, action: { in: ['VENDOR_REVIEWED', 'VENDOR_ACCOUNT_CHANGED'] } },
          { entityType: 'Evidence', entityId: { in: vendor.evidence.map((file) => file.id) }, action: 'EVIDENCE_ACCESSED' },
        ] },
        select: { id: true, action: true, actorId: true, entityType: true, entityId: true, details: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20,
      }),
      vendor.reviewedBy ? tx.user.findUnique({ where: { id: vendor.reviewedBy }, select: { name: true } }) : null,
    ]);
    const actorIds = [...new Set(history.flatMap((entry) => entry.actorId ? [entry.actorId] : []))];
    const actors = await tx.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
    const names = new Map(actors.map((actor) => [actor.id, actor.name]));
    const { reviewedBy: _reviewedBy, ...profile } = vendor;
    return {
      vendor: profile, reviewerName: reviewer?.name ?? null,
      ...summarizeBases(vendor),
      bookings: {
        requested: statusCounts.find((row) => row.status === 'REQUESTED')?._count._all ?? 0,
        confirmed: statusCounts.find((row) => row.status === 'CONFIRMED')?._count._all ?? 0,
        cancelled: statusCounts.find((row) => row.status === 'CANCELLED')?._count._all ?? 0,
      },
      history: history.map((entry) => {
        const details = entry.details && typeof entry.details === 'object' && !Array.isArray(entry.details) ? entry.details : {};
        const string = (key: string) => typeof details[key] === 'string' ? details[key] : null;
        return {
          id: entry.id, action: entry.action, createdAt: entry.createdAt,
          actorName: entry.actorId ? names.get(entry.actorId) ?? null : null,
          reason: entry.action !== 'EVIDENCE_ACCESSED' ? string('reason') : null,
          decision: entry.action === 'VENDOR_REVIEWED' ? string('decision') : null,
          from: entry.action === 'VENDOR_ACCOUNT_CHANGED' ? string('from') : null,
          to: entry.action === 'VENDOR_ACCOUNT_CHANGED' ? string('to') : null,
          evidenceType: entry.entityType === 'Evidence' ? vendor.evidence.find((file) => file.id === entry.entityId)?.type ?? null : null,
        };
      }),
    };
  }, { isolationLevel: 'RepeatableRead' });
  res.json(result);
});
router.post('/:id/review', async (req, res) => {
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
router.patch('/:id/account', async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const input = z
    .object({ status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']), reason })
    .parse(req.body);
  const actor = identity(req);
  const updated = await db.$transaction(
    async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id }, include: { branches: true } });
      if (!vendor) throw new AppError(404, 'Provider not found.');
      if (vendor.verification !== 'APPROVED')
        throw new AppError(409, 'Review the provider application first.');
      if (vendor.accountStatus === input.status)
        throw new AppError(409, 'This provider already has the selected account status.');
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
export default router;
