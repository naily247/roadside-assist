import { Router } from 'express';
import { Prisma, type ServiceType, type VehicleType } from '@prisma/client';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { service, vehicle } from '../lib/validation.js';

export type Search = {
  latitude: number;
  longitude: number;
  service: ServiceType;
  vehicleType: VehicleType;
  sort?: 'nearest' | 'name' | 'recommended';
  branchId?: string;
};
export type Match = {
  branchId: string;
  vendorId: string;
  name: string;
  branchName: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  coverageKm: number;
  isDemo: boolean;
};
type Queryable = Pick<Prisma.TransactionClient, '$queryRaw'>;
export async function findMatches(client: Queryable, search: Search): Promise<Match[]> {
  // Static, parameterised SQL. Coverage and eligibility are mandatory; sorting never bypasses them.
  const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${search.longitude}, ${search.latitude}), 4326)::geography`;
  const order =
    search.sort === 'name'
      ? Prisma.sql`v.name ASC, b.id ASC`
      : Prisma.sql`"distanceKm" ASC, v.name ASC, b.id ASC`;
  return client.$queryRaw<Match[]>(Prisma.sql`
    SELECT b.id AS "branchId", v.id AS "vendorId", v.name, b.name AS "branchName",
           b.address, b.latitude, b.longitude, b."coverageKm", v."isDemo",
           ST_Distance(b.location, ${point}) / 1000 AS "distanceKm"
    FROM "Branch" b JOIN "Vendor" v ON v.id = b."vendorId"
    JOIN "User" u ON u.id = v."ownerId"
    JOIN "Offering" o ON o."branchId" = b.id
    WHERE v.verification = 'APPROVED' AND v."accountStatus" = 'ACTIVE' AND u.status = 'ACTIVE'
      AND b.approved AND b.availability = 'ONLINE' AND b.reserved < b.capacity
      AND o.enabled AND o.service = ${search.service}::"ServiceType"
      AND ${search.vehicleType}::"VehicleType" = ANY(o."vehicleTypes")
      AND ST_DWithin(b.location, ${point}, 100000)
      AND ST_DWithin(b.location, ${point}, b."coverageKm" * 1000)
      ${search.branchId ? Prisma.sql`AND b.id = ${search.branchId}::uuid` : Prisma.empty}
    ORDER BY ${order} LIMIT 30
  `);
}
const router = Router();
router.get('/', async (req, res) => {
  const query = z
    .object({
      latitude: z.string().trim().min(1).transform(Number).pipe(z.number().min(-90).max(90)),
      longitude: z.string().trim().min(1).transform(Number).pipe(z.number().min(-180).max(180)),
      service,
      vehicleType: vehicle,
      sort: z.enum(['nearest', 'name', 'recommended']).default('recommended'),
    })
    .parse(req.query);
  res.json({
    providers: await findMatches(db, query),
    distanceBasis: 'Straight-line distance from service base; not a technician ETA.',
    rankingBasis: 'Eligible providers sorted by distance from service base.',
  });
});
export default router;
