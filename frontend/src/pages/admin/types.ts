export type Section = 'overview' | 'vendors' | 'bookings' | 'activity';

export type AuditEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string | null;
  recordLabel: string | null;
  createdAt: string;
};

export type Dashboard = {
  asOf: string;
  timeZone: string;
  pendingVendors: number;
  activeVendors: number;
  requested: number;
  confirmed: number;
  cancelled: number;
  onlineBases: number;
  capacity: number;
  reserved: number;
  daily: { date: string; count: number }[];
  period: { from: string; to: string; requested: number; confirmed: number; cancelled: number };
  serviceDemand: { service: string; count: number }[];
  providerStates: { active: number; pending: number; rejected: number; restricted: number };
  activity: AuditEntry[];
};

export const formatDate = (value: string) =>
  new Date(value).toLocaleString('en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo',
  });

export const shortDay = (date: string) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', timeZone: 'UTC',
  });
