import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, ListFilter } from 'lucide-react';
import { api, json, message } from '../../../lib/api';
import { type AdminBooking, serviceName, vehicleName } from '../../../lib/types';
import { Loading, Notice, PageTitle, Status } from '../../../components/ui';
type Action = { id: string; label: string };
export default function AdminBookings() {
  const [bookings, setBookings] = useState<AdminBooking[]>([]),
    [busy, setBusy] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [filter, setFilter] = useState({ status: '', from: '', to: '' }),
    [action, setAction] = useState<Action | null>(null),
    [reason, setReason] = useState('');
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
      const b = await api<{ bookings: AdminBooking[] }>(bookingPath());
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
    setError('');
    setNotice('');
  }
  async function perform(e: FormEvent) {
    e.preventDefault();
    if (!action) return;
    setSaving(true);
    setError('');
    try {
      await api('/admin/bookings/' + action.id + '/confirm', json({ reason }));
      setNotice('Action saved.');
      setAction(null);
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="admin-workspace-section portal">
      <PageTitle
        title="Bookings"
        description="Review and confirm assistance requests."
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
            <article className="panel stack">
              <div className="card-heading">
                <h2>Booking requests</h2>
                <span className="muted small-text">Latest 100 results · Sri Lanka dates</span>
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
                            <small>{new Date(b.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Colombo' })}</small>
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
              Confirmation reserves capacity for coordination; it does not dispatch a technician.
            </p>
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
                disabled={saving}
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
