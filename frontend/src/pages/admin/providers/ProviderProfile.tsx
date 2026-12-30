import { useEffect, useState } from 'react';
import { ArrowLeft, Ban, Building2, Check, ChevronRight, Clock, MapPin, RefreshCw, ShieldCheck, UserRound, X } from 'lucide-react';
import { api, message } from '../../../lib/api';
import { serviceName, vehicleName } from '../../../lib/types';
import { Loading, Notice, Status } from '../../../components/ui';
import { formatDate } from '../types';
import ProviderEvidence from './ProviderEvidence';
import ProviderActionDialog from './ProviderActionDialog';
import { documents, evidenceName, type ProviderAction, type ProviderDetail } from './types';

const titles: Record<string, string> = {
  VENDOR_REVIEWED: 'Application reviewed',
  VENDOR_ACCOUNT_CHANGED: 'Account status changed',
  EVIDENCE_ACCESSED: 'Evidence accessed',
};
const display = (value: string) => value.replaceAll('_', ' ').toLowerCase();

export default function ProviderProfile({ id, back }: { id: string; back: () => void }) {
  const [profile, setProfile] = useState<ProviderDetail | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const [action, setAction] = useState<ProviderAction | null>(null);
  useEffect(() => {
    let alive = true;
    setBusy(true); setError('');
    api<ProviderDetail>('/admin/vendors/' + encodeURIComponent(id))
      .then((result) => { if (alive) setProfile(result); })
      .catch((err) => { if (alive) { setError(message(err)); setProfile(null); } })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [id, reload]);
  function refresh() { setBusy(true); setReload((n) => n + 1); }
  function saved() { setAction(null); setNotice('Provider decision saved and recorded in the audit log.'); refresh(); }

  const vendor = profile?.vendor;
  const ready = vendor && documents.every((doc) => vendor.evidence.some((file) => file.type === doc.type));
  const hasReservations = vendor?.branches.some((branch) => branch.reserved > 0) ?? false;
  return (
    <section className="provider-management">
      <div className="provider-breadcrumb"><button className="provider-back" onClick={back}><ArrowLeft size={17} /> Service providers</button><ChevronRight size={14} /><span>Provider details</span></div>
      <header className="page-heading provider-profile-heading">
        <div><h1>{vendor?.name ?? 'Provider profile'}</h1><p>{vendor ? vendor.registrationNo + ' · Registered ' + formatDate(vendor.createdAt) : 'Review the provider application and eligibility.'}</p></div>
        <button className="button secondary small" onClick={refresh} disabled={busy}><RefreshCw size={16} /> Refresh</button>
      </header>
      <Notice error>{error}</Notice><Notice>{notice}</Notice>
      {!profile || !vendor ? (busy ? <Loading /> : null) : (
        <div className="provider-profile" aria-busy={busy}>
          <section className="panel provider-profile-banner">
            <span className="provider-profile-avatar"><Building2 size={30} /></span>
            <div className="provider-profile-identity"><span>{vendor.address}</span><div className="chips"><Status value={vendor.verification} /><Status value={vendor.accountStatus} />{vendor.isDemo && <span className="status">Demo</span>}</div></div>
            <div className="provider-banner-metric"><span>Online service bases</span><strong>{profile.onlineBases}<small> / {profile.totalBases}</small></strong></div>
            <div className="provider-banner-metric"><span>Available online slots</span><strong>{profile.capacity - profile.reserved}</strong></div>
            <div className="provider-banner-metric"><span>Confirmed bookings</span><strong>{profile.bookings.confirmed}</strong></div>
          </section>
          <div className="provider-profile-grid">
            <div className="provider-profile-column">
              <section className="panel provider-profile-panel">
                <div className="provider-panel-heading"><div><h2>Business profile</h2><p>Registration and representative information</p></div><span className="provider-kpi-icon"><UserRound size={19} /></span></div>
                <dl className="provider-info-grid">
                  <div><dt>Business name</dt><dd>{vendor.name}</dd></div>
                  <div><dt>Registration number</dt><dd>{vendor.registrationNo}</dd></div>
                  <div><dt>Representative</dt><dd>{vendor.owner.name}</dd></div>
                  <div><dt>Account email</dt><dd>{vendor.owner.email}</dd></div>
                  <div><dt>Contact number</dt><dd>{vendor.phone}</dd></div>
                  <div><dt>Application date (SL)</dt><dd>{formatDate(vendor.createdAt)}</dd></div>
                  <div className="provider-info-wide"><dt>Business address</dt><dd>{vendor.address}</dd></div>
                </dl>
              </section>
              <ProviderEvidence vendor={vendor} onAccess={refresh} />
              <section className="panel provider-profile-panel">
                <div className="provider-panel-heading"><div><h2>Service bases</h2><p>Coverage, services and available capacity</p></div><span className="provider-kpi-icon"><MapPin size={19} /></span></div>
                {!vendor.branches.length && <p className="muted">No service bases registered.</p>}
                {vendor.branches.map((branch) => {
                  const onlineEligible = vendor.verification === 'APPROVED' && vendor.accountStatus === 'ACTIVE' && branch.approved && branch.availability === 'ONLINE';
                  const enabled = branch.offerings.filter((offering) => offering.enabled);
                  return <article className="provider-base" key={branch.id}>
                    <div className="provider-panel-heading"><div><h3>{branch.name}</h3><p>{branch.address}</p></div><div className="chips"><Status value={branch.availability} /><Status value={branch.approved ? 'APPROVED' : 'PENDING'} /></div></div>
                    <dl className="provider-info-grid">
                      <div><dt>Coverage radius</dt><dd>{branch.coverageKm} km</dd></div>
                      <div><dt>Coordinates</dt><dd>{branch.latitude.toFixed(4)}, {branch.longitude.toFixed(4)}</dd></div>
                      <div><dt>Matching eligibility</dt><dd>{onlineEligible ? (branch.capacity > branch.reserved ? 'Online with free capacity' : 'At capacity') : 'Unavailable'}</dd></div>
                      <div><dt>Reserved capacity</dt><dd>{branch.reserved} / {branch.capacity} slots</dd></div>
                    </dl>
                    <div className="provider-meter capacity"><span style={{ width: branch.capacity ? branch.reserved / branch.capacity * 100 + '%' : '0%' }} /></div>
                    <div className="provider-offerings"><strong>Enabled assistance types</strong>{enabled.length ? enabled.map((offering) => <div key={offering.service}><span>{serviceName(offering.service)}</span><small>{offering.vehicleTypes.map(vehicleName).join(' · ')}</small></div>) : <p className="muted">No enabled services.</p>}</div>
                  </article>;
                })}
              </section>
            </div>
            <div className="provider-profile-column">
              <section className="panel provider-profile-panel provider-decision-panel">
                <div className="provider-panel-heading"><div><h2>{vendor.verification === 'PENDING' ? 'Application decision' : 'Account controls'}</h2><p>Administrative decisions require a reason.</p></div><span className="provider-kpi-icon warm"><ShieldCheck size={20} /></span></div>
                <div className="provider-current-state"><div><span>Verification</span><Status value={vendor.verification} /></div><div><span>Account status</span><Status value={vendor.accountStatus} /></div></div>
                {vendor.verification === 'PENDING' ? (
                  <>
                    <p className="muted small-text">{ready ? 'Both documents have been uploaded. Review the evidence and business details before approval.' : 'Approval is unavailable until both required evidence files have been uploaded.'}</p>
                    <button className="button primary full" disabled={!ready || busy} onClick={() => setAction({ kind: 'review', value: 'APPROVED', label: 'Approve application' })}><Check size={17} /> Approve application</button>
                    <button className="button danger full" disabled={busy} onClick={() => setAction({ kind: 'review', value: 'REJECTED', label: 'Reject application' })}><X size={17} /> Reject application</button>
                  </>
                ) : vendor.verification === 'APPROVED' ? (
                  <>
                    <p className="muted small-text">These controls affect service eligibility, not the representative’s ability to sign in and view account status.</p>
                    {hasReservations && <div className="provider-warning">Resolve confirmed bookings before taking this provider offline or restricting its account.</div>}
                    {vendor.accountStatus !== 'ACTIVE' && <button className="button primary full" disabled={busy} onClick={() => setAction({ kind: 'account', value: 'ACTIVE', label: 'Activate account' })}><Check size={17} /> Activate account</button>}
                    {vendor.accountStatus !== 'INACTIVE' && <button className="button secondary full" disabled={busy || hasReservations} onClick={() => setAction({ kind: 'account', value: 'INACTIVE', label: 'Deactivate account' })}><Ban size={17} /> Deactivate account</button>}
                    {vendor.accountStatus !== 'SUSPENDED' && <button className="button danger full" disabled={busy || hasReservations} onClick={() => setAction({ kind: 'account', value: 'SUSPENDED', label: 'Suspend account' })}><ShieldCheck size={17} /> Suspend account</button>}
                  </>
                ) : <p className="muted">Rejected applications cannot be activated. Reapplication and appeals are not enabled in this milestone.</p>}
                <div className="provider-review-note"><strong>Review record</strong><span>{vendor.reviewNote || 'No review note recorded.'}</span>{vendor.reviewedAt && <small>{profile.reviewerName ?? 'Administrator'} · {formatDate(vendor.reviewedAt)}</small>}</div>
              </section>
              <section className="panel provider-profile-panel">
                <div className="provider-panel-heading"><div><h2>Booking overview</h2><p>All-time requests assigned to this provider’s bases</p></div></div>
                <div className="provider-booking-stats">
                  {[{ label: 'Requested', count: profile.bookings.requested, color: 'var(--signal)' }, { label: 'Confirmed', count: profile.bookings.confirmed, color: 'var(--teal)' }, { label: 'Cancelled', count: profile.bookings.cancelled, color: '#98a5b3' }].map((item) => <div key={item.label}><span style={{ background: item.color }} /><strong>{item.count}</strong><small>{item.label}</small></div>)}
                </div>
                <div className="provider-booking-bar" aria-label={'Requested ' + profile.bookings.requested + ', confirmed ' + profile.bookings.confirmed + ', cancelled ' + profile.bookings.cancelled}>
                  {[{ value: profile.bookings.requested, color: 'var(--signal)' }, { value: profile.bookings.confirmed, color: 'var(--teal)' }, { value: profile.bookings.cancelled, color: '#98a5b3' }].filter((item) => item.value > 0).map((item) => <span key={item.color} style={{ flex: item.value, background: item.color }} />)}
                </div>
              </section>
              <section className="panel provider-profile-panel">
                <div className="provider-panel-heading"><div><h2>Review &amp; account history</h2><p>Latest 20 recorded decisions and evidence accesses</p></div><Clock size={19} /></div>
                {!profile.history.length && <p className="muted small-text">No administrative activity recorded.</p>}
                <ol className="provider-timeline">
                  {profile.history.map((entry) => <li key={entry.id}>
                    <span className="provider-timeline-dot" /><div><strong>{titles[entry.action] ?? entry.action}</strong>
                    {entry.decision && <Status value={entry.decision} />}
                    {entry.from && entry.to && <span>{display(entry.from)} → {display(entry.to)}</span>}
                    {entry.evidenceType && <span>{evidenceName(entry.evidenceType)}</span>}
                    {entry.reason && <p>{entry.reason}</p>}
                    <small>{entry.actorName ?? 'Unknown administrator'} · {formatDate(entry.createdAt)}</small></div>
                  </li>)}
                </ol>
              </section>
            </div>
          </div>
        </div>
      )}
      {action && vendor && <ProviderActionDialog id={id} name={vendor.name} action={action} onClose={() => setAction(null)} onSaved={saved} />}
    </section>
  );
}
