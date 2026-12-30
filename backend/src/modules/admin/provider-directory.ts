import { Prisma, ServiceType } from '@prisma/client';
import { z } from 'zod';

export const directoryQuery = z.object({
  q: z.string().trim().max(120).default(''),
  view: z.enum(['all', 'pending', 'active', 'restricted', 'rejected']).default('all'),
  evidence: z.enum(['all', 'ready', 'missing']).default('all'),
  availability: z.enum(['all', 'online', 'offline']).default('all'),
  service: z.enum(ServiceType).optional(),
  sort: z.enum(['recent', 'oldest', 'name']).default('recent'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(15),
});

const identityFile: Prisma.VendorWhereInput = { evidence: { some: { type: 'IDENTITY' } } };
const businessFile: Prisma.VendorWhereInput = { evidence: { some: { type: 'BUSINESS_REGISTRATION' } } };
export const bothEvidence: Prisma.VendorWhereInput = { AND: [identityFile, businessFile] };
export const eligibleOnlineBase: Prisma.VendorWhereInput = {
  verification: 'APPROVED',
  accountStatus: 'ACTIVE',
  branches: { some: { approved: true, availability: 'ONLINE' } },
};

const literalSearch = (text: string) => text.replace(/[\\%_]/g, '\\$&');

export function directoryWhere(input: z.infer<typeof directoryQuery>): Prisma.VendorWhereInput {
  const filters: Prisma.VendorWhereInput[] = [];
  switch (input.view) {
    case 'pending': filters.push({ verification: 'PENDING' }); break;
    case 'active': filters.push({ verification: 'APPROVED', accountStatus: 'ACTIVE' }); break;
    case 'restricted': filters.push({ verification: 'APPROVED', accountStatus: { not: 'ACTIVE' } }); break;
    case 'rejected': filters.push({ verification: 'REJECTED' }); break;
  }
  if (input.q) {
    const term = literalSearch(input.q);
    const registration = input.q.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const contains = { contains: term, mode: 'insensitive' as const };
    filters.push({ OR: [
      { name: contains }, { registrationNo: contains }, { address: contains },
      ...(registration ? [{ registrationNo: { contains: registration } }] : []),
      { branches: { some: { address: contains } } },
    ] });
  }
  if (input.evidence === 'ready') filters.push(bothEvidence);
  if (input.evidence === 'missing') filters.push({ NOT: bothEvidence });
  if (input.availability === 'online') filters.push(eligibleOnlineBase);
  if (input.availability === 'offline') filters.push({ NOT: eligibleOnlineBase });
  if (input.service) filters.push({ branches: { some: { offerings: { some: { service: input.service, enabled: true } } } } });
  return { AND: filters };
}

export function directoryOrder(sort: z.infer<typeof directoryQuery>['sort']): Prisma.VendorOrderByWithRelationInput[] {
  if (sort === 'name') return [{ name: 'asc' }, { id: 'asc' }];
  return [{ createdAt: sort === 'oldest' ? 'asc' : 'desc' }, { id: 'asc' }];
}

export function summarizeBases(
  vendor: { verification: string; accountStatus: string; branches: { approved: boolean; availability: string; capacity: number; reserved: number }[] },
) {
  const online = vendor.verification === 'APPROVED' && vendor.accountStatus === 'ACTIVE'
    ? vendor.branches.filter((branch) => branch.approved && branch.availability === 'ONLINE')
    : [];
  return {
    totalBases: vendor.branches.length,
    onlineBases: online.length,
    capacity: online.reduce((sum, branch) => sum + branch.capacity, 0),
    reserved: online.reduce((sum, branch) => sum + branch.reserved, 0),
  };
}
