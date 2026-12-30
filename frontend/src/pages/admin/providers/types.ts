import type { Vendor, Evidence, Branch } from '../../../lib/types';

export type ProviderView = 'all' | 'pending' | 'active' | 'restricted' | 'rejected';
export const views: { id: ProviderView; label: string }[] = [
  { id: 'all', label: 'All providers' },
  { id: 'pending', label: 'Pending review' },
  { id: 'active', label: 'Approved & active' },
  { id: 'restricted', label: 'Restricted' },
  { id: 'rejected', label: 'Rejected' },
];
export const documents = [
  { type: 'IDENTITY', label: 'Representative identity' },
  { type: 'BUSINESS_REGISTRATION', label: 'Business registration' },
] as const;
export const evidenceName = (type: string | null) => documents.find((document) => document.type === type)?.label ?? 'Evidence';
export type ProviderRow = Pick<Vendor, 'id' | 'name' | 'registrationNo' | 'address' | 'verification' | 'accountStatus' | 'createdAt' | 'isDemo'> & {
  evidenceTypes: string[];
  totalBases: number;
  onlineBases: number;
  capacity: number;
  reserved: number;
};
export type DirectoryResult = {
  vendors: ProviderRow[];
  summary: Record<ProviderView, number> & { readyToReview: number };
  total: number;
  page: number;
  pageSize: number;
  pages: number;
};
export type ProviderDetail = {
  vendor: Omit<Vendor, 'evidence' | 'branches'> & {
    owner: { name: string; email: string };
    reviewedAt: string | null;
    evidence: (Evidence & { createdAt: string })[];
    branches: (Omit<Branch, 'offerings'> & { offerings: (Branch['offerings'][number] & { enabled: boolean })[] })[];
  };
  reviewerName: string | null;
  totalBases: number;
  onlineBases: number;
  capacity: number;
  reserved: number;
  bookings: { requested: number; confirmed: number; cancelled: number };
  history: {
    id: string; action: string; createdAt: string; actorName: string | null; reason: string | null;
    decision: string | null; from: string | null; to: string | null; evidenceType: string | null;
  }[];
};
export type ProviderAction =
  | { kind: 'review'; value: 'APPROVED' | 'REJECTED'; label: string }
  | { kind: 'account'; value: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED'; label: string };
