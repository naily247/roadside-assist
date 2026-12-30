import { db } from '../../lib/db.js';
import { reportingDays, REPORTING_TIME_ZONE } from './reporting.js';

export async function getDashboard(length: number) {
  const asOf = new Date();
  const days = reportingDays(length, asOf);
  const first = days[0]!;
  const last = days[days.length - 1]!;
  const periodWhere = {
    createdAt: { gte: first.start, lt: last.end },
  };

  return db.$transaction(async (tx) => {
    const [
      pendingVendors, activeVendors, counts, bases, activity,
      periodStatus, serviceDemand, daily, providerStates,
    ] = await Promise.all([
      tx.vendor.count({ where: { verification: 'PENDING' } }),
      tx.vendor.count({ where: { verification: 'APPROVED', accountStatus: 'ACTIVE' } }),
      tx.booking.groupBy({ by: ['status'], _count: { _all: true } }),
      tx.branch.aggregate({
        where: {
          approved: true,
          availability: 'ONLINE',
          vendor: { verification: 'APPROVED', accountStatus: 'ACTIVE' },
        },
        _count: { _all: true },
        _sum: { capacity: true, reserved: true },
      }),
      tx.auditLog.findMany({
        select: {
          id: true, action: true, entityType: true, entityId: true,
          actorId: true, createdAt: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 50,
      }),
      tx.booking.groupBy({ by: ['status'], where: periodWhere, _count: { _all: true } }),
      tx.booking.groupBy({
        by: ['service'], where: periodWhere, _count: { _all: true },
        orderBy: { _count: { service: 'desc' } },
      }),
      Promise.all(days.map(async (day) => ({
        date: day.date,
        count: await tx.booking.count({
          where: { createdAt: { gte: day.start, lt: day.end } },
        }),
      }))),
      tx.vendor.groupBy({
        by: ['verification', 'accountStatus'],
        _count: { _all: true },
      }),
    ]);

    const actorIds = [...new Set(activity.flatMap((entry) => entry.actorId ? [entry.actorId] : []))];
    const recordIds = (type: string) =>
      activity.filter((entry) => entry.entityType === type).map((entry) => entry.entityId);

    const [actors, vendors, bookings, evidence] = await Promise.all([
      tx.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } }),
      tx.vendor.findMany({ where: { id: { in: recordIds('Vendor') } }, select: { id: true, name: true } }),
      tx.booking.findMany({ where: { id: { in: recordIds('Booking') } }, select: { id: true, reference: true } }),
      tx.evidence.findMany({
        where: { id: { in: recordIds('Evidence') } },
        select: { id: true, type: true, vendor: { select: { name: true } } },
      }),
    ]);

    const names = new Map(actors.map((actor) => [actor.id, actor.name]));
    const labels = new Map([
      ...vendors.map((vendor) => ['Vendor:' + vendor.id, vendor.name] as const),
      ...bookings.map((booking) => ['Booking:' + booking.id, booking.reference] as const),
      ...evidence.map((file) => [
        'Evidence:' + file.id,
        file.vendor.name + ' · ' + (file.type === 'IDENTITY' ? 'Identity' : 'Business registration'),
      ] as const),
    ]);

    return {
      asOf: asOf.toISOString(),
      timeZone: REPORTING_TIME_ZONE,
      pendingVendors,
      activeVendors,
      requested: counts.find((row) => row.status === 'REQUESTED')?._count._all ?? 0,
      confirmed: counts.find((row) => row.status === 'CONFIRMED')?._count._all ?? 0,
      cancelled: counts.find((row) => row.status === 'CANCELLED')?._count._all ?? 0,
      onlineBases: bases._count._all,
      capacity: bases._sum.capacity ?? 0,
      reserved: bases._sum.reserved ?? 0,
      daily,
      period: {
        from: first.date,
        to: last.date,
        requested: periodStatus.find((row) => row.status === 'REQUESTED')?._count._all ?? 0,
        confirmed: periodStatus.find((row) => row.status === 'CONFIRMED')?._count._all ?? 0,
        cancelled: periodStatus.find((row) => row.status === 'CANCELLED')?._count._all ?? 0,
      },
      serviceDemand: serviceDemand.map((row) => ({ service: row.service, count: row._count._all })),
      providerStates: {
        active: activeVendors,
        pending: pendingVendors,
        rejected: providerStates.filter((row) => row.verification === 'REJECTED').reduce((sum, row) => sum + row._count._all, 0),
        restricted: providerStates.filter((row) => row.verification === 'APPROVED' && row.accountStatus !== 'ACTIVE').reduce((sum, row) => sum + row._count._all, 0),
      },
      activity: activity.map(({ actorId, ...entry }) => ({
        ...entry,
        actorName: actorId ? names.get(actorId) ?? null : null,
        recordLabel: labels.get(entry.entityType + ':' + entry.entityId) ?? null,
      })),
    };
  }, { isolationLevel: 'RepeatableRead' });
}
