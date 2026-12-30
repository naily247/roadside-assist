import { useEffect, useState, type FormEvent } from 'react';
import { ClipboardCopy, RefreshCw, CheckCircle2, Clock3, XCircle } from 'lucide-react';
import { api, message } from '../../lib/api';
import { type Booking, serviceName, vehicleName } from '../../lib/types';
import { Notice, PageTitle, Status } from '../../components/ui';
function saved() {
  try {
    const pending = sessionStorage.getItem('roadside.pendingKey');
    if (pending) return { reference: '', key: pending };
    return JSON.parse(sessionStorage.getItem('roadside.lastBooking') || 'null') as {
      reference: string;
      key: string;
    } | null;
  } catch {
    return null;
  }
}
export default function Track() {
  const [initial] = useState(saved),
    [reference, setReference] = useState(initial?.reference || ''),
    [key, setKey] = useState(initial?.key || ''),
    [booking, setBooking] = useState<Booking | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [showKey, setShowKey] = useState(false);
  async function load() {
    setBusy(true);
    setError('');
    setBooking(null);
    try {
      const r = await api<{ booking: Booking }>(
        reference.trim()
          ? '/bookings/guest/' + encodeURIComponent(reference.trim().toUpperCase())
          : '/bookings/guest',
        {},
        key.trim(),
      );
      setBooking(r.booking);
      setReference(r.booking.reference);
      sessionStorage.removeItem('roadside.pendingKey');
      sessionStorage.setItem(
        'roadside.lastBooking',
        JSON.stringify({ reference: r.booking.reference, key: key.trim() }),
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (initial) void load();
  }, []); // Initial recovery from same-tab storage.
  async function cancel() {
    if (!booking || !window.confirm('Cancel this assistance request?')) return;
    setBusy(true);
    setError('');
    try {
      const r = await api<{ booking: Booking }>(
        '/bookings/guest/' + encodeURIComponent(booking.reference) + '/cancel',
        { method: 'POST' },
        key.trim(),
      );
      setBooking(r.booking);
      setNotice('Request cancelled.');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="container section narrow">
      <PageTitle
        title="Track your request"
        description="Use your private access key, with or without the booking reference. You don't need an account."
      />
      <form
        className="panel stack"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void load();
        }}
      >
        <label>
          Booking reference (optional if you have your key)
          <input
            value={reference}
            onChange={(e) => {
              setReference(e.target.value);
              setBooking(null);
            }}
            placeholder="RA-XXXXXXXXXXXX"
          />
        </label>
        <label>
          Private access key
          <input
            required
            type={showKey ? 'text' : 'password'}
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setBooking(null);
            }}
            autoComplete="off"
          />
        </label>
        <div className="inline-actions">
          <button type="button" className="text-button" onClick={() => setShowKey(!showKey)}>
            {showKey ? 'Hide' : 'Show'} access key
          </button>
          <button className="button primary" disabled={busy}>
            <RefreshCw size={17} /> {busy ? 'Checking…' : 'Check status'}
          </button>
        </div>
        <Notice error>{error}</Notice>
        <Notice>{notice}</Notice>
      </form>
      {booking && (
        <article className="panel tracking stack">
          <div className="tracking-title">
            {booking.status === 'CONFIRMED' ? (
              <CheckCircle2 size={36} />
            ) : booking.status === 'CANCELLED' ? (
              <XCircle size={36} />
            ) : (
              <Clock3 size={36} />
            )}
            <div>
              <Status value={booking.status} />
              <h2>{booking.reference}</h2>
            </div>
          </div>
          <p>
            {booking.status === 'REQUESTED'
              ? 'Your request is awaiting administrator review. No technician has been dispatched.'
              : booking.status === 'CONFIRMED'
                ? 'Your request has been accepted for coordination. Dispatch, quotation and payment are not enabled in this preview.'
                : 'This request was cancelled.'}
          </p>
          <dl className="detail-grid">
            <dt>Service</dt>
            <dd>{serviceName(booking.service)}</dd>
            <dt>Vehicle</dt>
            <dd>{vehicleName(booking.vehicleType)}</dd>
            <dt>Service provider</dt>
            <dd>{booking.branch?.vendor.name || 'Not assigned'}</dd>
            <dt>Created</dt>
            <dd>{new Date(booking.createdAt).toLocaleString()}</dd>
          </dl>
          <h3>Activity</h3>
          <ol className="timeline">
            {booking.events.map((event, i) => (
              <li key={i}>
                <span />
                <div>
                  <strong>{event.status.replaceAll('_', ' ')}</strong>
                  <small>{new Date(event.createdAt).toLocaleString()}</small>
                </div>
              </li>
            ))}
          </ol>
          <Notice>
            Keep your reference and private key safe. The key expires after seven days; this preview
            has no contact-based recovery yet.
          </Notice>
          <div className="inline-actions">
            <button
              className="button secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(booking.reference + '\n' + key);
                  setNotice('Reference and key copied.');
                } catch {
                  setNotice('Copy unavailable. Reveal and save the access key manually.');
                }
              }}
            >
              <ClipboardCopy size={17} /> Copy access details
            </button>
            {booking.status !== 'CANCELLED' && (
              <button className="button danger" disabled={busy} onClick={() => void cancel()}>
                Cancel request
              </button>
            )}
          </div>
        </article>
      )}
    </section>
  );
}
