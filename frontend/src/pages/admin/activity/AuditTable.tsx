import { formatDate, type AuditEntry } from '../types';

const actionNames: Record<string, string> = {
  VENDOR_REVIEWED: 'Provider application reviewed',
  VENDOR_ACCOUNT_CHANGED: 'Provider account status changed',
  BOOKING_CONFIRMED: 'Booking confirmed',
  EVIDENCE_ACCESSED: 'Verification evidence accessed',
};

export default function AuditTable({ entries, full = false }: { entries: AuditEntry[]; full?: boolean }) {
  if (!entries.length) return <div className="empty compact">No audit activity recorded.</div>;
  return (
    <div className="table-scroll">
      <table className="admin-audit-table">
        <thead><tr><th>Action</th><th>Record</th><th>Administrator</th><th>Date and time (SL)</th></tr></thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td><strong>{actionNames[entry.action] ?? entry.action.replaceAll('_', ' ').toLowerCase()}</strong></td>
              <td title={entry.entityId}>
                {entry.recordLabel ?? entry.entityType}
                {full && <small className="admin-record-id">{entry.entityType} · {entry.entityId}</small>}
              </td>
              <td>{entry.actorName ?? 'Unknown or system'}</td>
              <td>{formatDate(entry.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
