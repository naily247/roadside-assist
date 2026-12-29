import { useEffect, useState, type FormEvent } from 'react';
import { Users, ShieldCheck, Clock3, ClipboardCheck, RefreshCw, ListFilter } from 'lucide-react';
import { api, json, message } from '../lib/api';
import { type Vendor, type AdminBooking, serviceName, vehicleName } from '../lib/types';
import { Loading, Notice, PageTitle, Status } from '../components/ui';
type Summary = {
  pendingVendors: number;
  activeVendors: number;
  requests: number;
  confirmed: number;
  cancelled: number;
};
type Action = { kind: 'review' | 'account' | 'confirm'; id: string; label: string; value?: string };
export default function Admin() {
  const [summary, setSummary] = useState<Summary | null>(null),
    [vendors, setVendors] = useState<Vendor[]>([]),
    [bookings, setBookings] = useState<AdminBooking[]>([]),
    [tab, setTab] = useState<'vendors' | 'bookings'>('vendors'),
    [busy, setBusy] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [filter, setFilter] = useState({ status: '', from: '', to: '' }),
    [action, setAction] = useState<Action | null>(null),
    [reason, setReason] = useState(''),
    [attested, setAttested] = useState(false);
  const bookingPath = () => {
    const q = new URLSearchParams();
    Object.entries(filter).forEach(([k, v]) => {
      if (v) q.set(k, v);
    });
    return '/admin/bookings?' + q;
  };
  async function load() {
    setBusy(true);
    setError('');
    try {
      const [s, v, b] = await Promise.all([
        api<Summary>('/admin/summary'),
        api<{ vendors: Vendor[] }>('/admin/vendors'),
        api<{ bookings: AdminBooking[] }>(bookingPath()),
      ]);
      setSummary(s);
      setVendors(v.vendors);
      setBookings(b.bookings);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  function begin(a: Action) {
    setAction(a);
    setReason('');
    setAttested(false);
    setError('');
    setNotice('');
  }
  async function perform(e: FormEvent) {
    e.preventDefault();
    if (!action) return;
    setSaving(true);
    setError('');
    try {
      if (action.kind === 'review')
        await api(
          '/admin/vendors/' + action.id + '/review',
          json({ decision: action.value, reason, evidenceReviewed: attested }),
        );
      else if (action.kind === 'account')
        await api(
          '/admin/vendors/' + action.id + '/account',
          json({ status: action.value, reason }, 'PATCH'),
        );
      else await api('/admin/bookings/' + action.id + '/confirm', json({ reason }));
      setNotice('Action saved.');
      setAction(null);
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }
  const stats = summary
    ? [
        { label: 'Pending applications', value: summary.pendingVendors, Icon: Users },
        { label: 'Active providers', value: summary.activeVendors, Icon: ShieldCheck },
        { label: 'Awaiting confirmation', value: summary.requests, Icon: Clock3 },
        { label: 'Confirmed requests', value: summary.confirmed, Icon: ClipboardCheck },
      ]
    : [];
  return (
    <section className="container section portal">
      <PageTitle
        title="Operations console"
        description="Review provider applications and oversee booking requests."
        action={
          <button className="button secondary small" onClick={() => void load()} disabled={busy}>
            <RefreshCw size={16} /> Refresh
          </button>
        }
      />
      <Notice error>{error}</Notice>
      <Notice>{notice}</Notice>
      {busy ? (
        <Loading />
      ) : (
        <>
          <div className="status-grid four">
            {stats.map(({ label, value, Icon }) => (
              <div className="panel stat" key={label}>
                <Icon size={23} />
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className="admin-tabs">
            <button className={tab === 'vendors' ? 'active' : ''} onClick={() => setTab('vendors')}>
              <Users size={19} /> Providers
            </button>
            <button
              className={tab === 'bookings' ? 'active' : ''}
              onClick={() => setTab('bookings')}
            >
              <ClipboardCheck size={19} /> Bookings
            </button>
          </div>
          {tab === 'vendors' ? (
            <div className="stack">
              {vendors.length === 0 && <div className="panel empty">No provider applications.</div>}
              {vendors.map((v) => (
                <article className="panel admin-vendor" key={v.id}>
                  <div className="card-heading">
                    <div>
                      <h2>{v.name}</h2>
                      <p className="muted">
                        {v.registrationNo} · {v.address}
                      </p>
                    </div>
                    <div className="chips">
                      <Status value={v.verification} />
                      <Status value={v.accountStatus} />
                      {v.isDemo && <span className="status">demo</span>}
                    </div>
                  </div>
                  <div className="admin-details">
                    <div>
                      <strong>Evidence</strong>
                      {v.evidence.length ? (
                        v.evidence.map((file) => (
                          <a href={'/api/vendors/evidence/' + file.id} key={file.id}>
                            {file.type.replaceAll('_', ' ')} ↓
                          </a>
                        ))
                      ) : (
                        <span className="muted">No evidence files</span>
                      )}
                    </div>
                    <div>
                      <strong>Service base</strong>
                      {v.branches.map((b) => (
                        <span key={b.id}>
                          {b.name} · {b.coverageKm} km · {b.reserved}/{b.capacity} reserved
                        </span>
                      ))}
                    </div>
                    <div>
                      <strong>Review note</strong>
                      <span>{v.reviewNote || 'Not reviewed'}</span>
                    </div>
                  </div>
                  <div className="inline-actions">
                    {v.verification === 'PENDING' ? (
                      <>
                        <button
                          className="button primary small"
                          disabled={v.evidence.length < 2}
                          onClick={() =>
                            begin({
                              kind: 'review',
                              id: v.id,
                              label: 'Approve ' + v.name,
                              value: 'APPROVED',
                            })
                          }
                        >
                          Approve application
                        </button>
                        <button
                          className="button danger small"
                          onClick={() =>
                            begin({
                              kind: 'review',
                              id: v.id,
                              label: 'Reject ' + v.name,
                              value: 'REJECTED',
                            })
                          }
                        >
                          Reject
                        </button>
                        {v.evidence.length < 2 && (
                          <span className="muted small-text">
                            Two evidence files required for approval.
                          </span>
                        )}
                      </>
                    ) : (
                      v.verification === 'APPROVED' && (
                        <button
                          className="button secondary small"
                          onClick={() =>
                            begin({
                              kind: 'account',
                              id: v.id,
                              label:
                                (v.accountStatus === 'ACTIVE' ? 'Deactivate ' : 'Activate ') +
                                v.name,
                              value: v.accountStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                            })
                          }
                        >
                          {v.accountStatus === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                        </button>
                      )
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <article className="panel stack">
              <div className="card-heading">
                <h2>Booking requests</h2>
                <span className="muted small-text">Latest 100 results · UTC dates</span>
              </div>
              <form
                className="filters"
                onSubmit={(e) => {
                  e.preventDefault();
                  void load();
                }}
              >
                <label>
                  Status
                  <select
                    value={filter.status}
                    onChange={(e) => setFilter({ ...filter, status: e.target.value })}
                  >
                    <option value="">All statuses</option>
                    <option>REQUESTED</option>
                    <option>CONFIRMED</option>
                    <option>CANCELLED</option>
                  </select>
                </label>
                <label>
                  From
                  <input
                    type="date"
                    value={filter.from}
                    onChange={(e) => setFilter({ ...filter, from: e.target.value })}
                  />
                </label>
                <label>
                  To
                  <input
                    type="date"
                    value={filter.to}
                    onChange={(e) => setFilter({ ...filter, to: e.target.value })}
                  />
                </label>
                <button className="button secondary small">
                  <ListFilter size={17} /> Apply filters
                </button>
              </form>
              {bookings.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Reference / date</th>
                        <th>Guest</th>
                        <th>Service</th>
                        <th>Provider</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bookings.map((b) => (
                        <tr key={b.id}>
                          <td>
                            <strong>{b.reference}</strong>
                            <small>{new Date(b.createdAt).toLocaleString()}</small>
                          </td>
                          <td>
                            {b.name}
                            <small>{b.phone}</small>
                          </td>
                          <td>
                            {serviceName(b.service)}
                            <small>{vehicleName(b.vehicleType)}</small>
                          </td>
                          <td>{b.branch?.vendor.name || 'None'}</td>
                          <td>
                            <Status value={b.status} />
                          </td>
                          <td>
                            {b.status === 'REQUESTED' && (
                              <button
                                className="button primary small"
                                onClick={() =>
                                  begin({
                                    kind: 'confirm',
                                    id: b.id,
                                    label: 'Confirm ' + b.reference,
                                  })
                                }
                              >
                                Confirm
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty compact">No booking requests match the current filters.</div>
              )}
            </article>
          )}
        </>
      )}
      {action && (
        <div className="dialog-backdrop">
          <form
            className="dialog panel stack"
            onSubmit={perform}
            role="dialog"
            aria-modal="true"
            aria-labelledby="action-title"
          >
            <h2 id="action-title">{action.label}</h2>
            <p className="muted">
              {action.kind === 'confirm'
                ? 'Confirmation reserves capacity for coordination; it does not dispatch a technician.'
                : 'This action will be recorded in the audit log.'}
            </p>
            {action.kind === 'review' && action.value === 'APPROVED' && (
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={attested}
                  onChange={(e) => setAttested(e.target.checked)}
                  required
                />{' '}
                I reviewed both sample evidence files and the provider profile.
              </label>
            )}
            <label>
              Reason (required)
              <textarea
                rows={4}
                minLength={8}
                maxLength={500}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <Notice error>{error}</Notice>
            <div className="inline-actions">
              <button
                type="button"
                className="button secondary"
                disabled={saving}
                onClick={() => setAction(null)}
              >
                Close
              </button>
              <button
                className="button primary"
                disabled={
                  saving || (action.kind === 'review' && action.value === 'APPROVED' && !attested)
                }
              >
                {saving ? 'Saving…' : 'Confirm action'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
