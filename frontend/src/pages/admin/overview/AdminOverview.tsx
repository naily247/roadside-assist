import { useEffect, useState } from 'react';
import { Activity, ArrowRight, Building2, CalendarDays, ClipboardList, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { api, message } from '../../../lib/api';
import { services } from '../../../lib/types';
import { Loading, Notice } from '../../../components/ui';
import AuditTable from '../activity/AuditTable';
import { formatDate, shortDay, type Dashboard, type Section } from '../types';
import { DailyChart, Distribution, Donut } from './Charts';
import './analytics.css';

type Period = 7 | 14 | 30;

export default function AdminOverview({ section, navigate }: { section: 'overview' | 'activity'; navigate: (section: Section, providerView?: 'pending') => void }) {
  const [days, setDays] = useState<Period>(7);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<Dashboard | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    setBusy(true);
    setError('');
    setData(null);
    api<Dashboard>('/admin/dashboard?days=' + days)
      .then((result) => { if (alive) setData(result); })
      .catch((err) => { if (alive) setError(message(err)); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [days, reload]);

  const periodTotal = data ? data.period.requested + data.period.confirmed + data.period.cancelled : 0;
  const available = data ? data.capacity - data.reserved : 0;

  return (
    <>
      <header className="page-heading analytics-heading">
        <div>
          <h1>{section === 'overview' ? 'Operations overview' : 'Audit activity'}</h1>
          <p>{section === 'overview' ? 'Monitor demand, service availability and decisions that need your attention.' : 'Review recorded administrative actions and their associated records.'}</p>
        </div>
        <div className="analytics-controls">
          {section === 'overview' && (
            <div className="analytics-period" aria-label="Reporting period">
              {([7, 14, 30] as const).map((period) => (
                <button key={period} aria-pressed={days === period} disabled={busy}
                  onClick={() => { if (period !== days) { setBusy(true); setDays(period); } }} className={days === period ? 'active' : ''}>{period}D</button>
              ))}
            </div>
          )}
          <button className="button secondary small" disabled={busy} onClick={() => { setBusy(true); setReload((n) => n + 1); }}><RefreshCw size={16} /> Refresh</button>
        </div>
      </header>
      <Notice error>{error}</Notice>
      {busy ? <Loading /> : data && (section === 'activity' ? (
        <section className="panel stack">
          <div className="card-heading"><h2>Audit history</h2><span className="muted small-text">Latest 50 entries · Sri Lanka time</span></div>
          <AuditTable entries={data.activity} full />
        </section>
      ) : (
        <div className="analytics-overview">
          <div className="analytics-context">
            <span><CalendarDays size={15} /> {shortDay(data.period.from)} – {shortDay(data.period.to)}, {data.period.to.slice(0, 4)} · Sri Lanka</span>
            <small>Updated {formatDate(data.asOf)}</small>
          </div>
          <div className="analytics-kpis">
            {[
              { label: 'All-time bookings', value: data.requested + data.confirmed + data.cancelled, detail: periodTotal + ' in selected period', Icon: ClipboardList, accent: 'teal' },
              { label: 'Awaiting confirmation', value: data.requested, detail: 'Across all dates', Icon: Activity, accent: 'orange' },
              { label: 'Active providers', value: data.activeVendors, detail: 'Approved accounts', Icon: Users, accent: 'teal' },
              { label: 'Online service bases', value: data.onlineBases, detail: available + ' available slots', Icon: Building2, accent: 'teal' },
            ].map(({ label, value, detail, Icon, accent }) => (
              <article className="panel analytics-kpi" key={label}>
                <div><span>{label}</span><span className={'analytics-kpi-icon ' + accent}><Icon size={19} /></span></div>
                <strong>{value.toLocaleString('en-GB')}</strong>
                <small>{detail}</small>
              </article>
            ))}
          </div>
          <section className="panel analytics-queue">
            <div className="analytics-queue-title"><ShieldCheck size={22} /><div><h2>Action queue</h2><small>{data.pendingVendors + data.requested === 0 ? 'No pending decisions' : 'Review outstanding items'}</small></div></div>
            <button className={data.pendingVendors ? 'needs-review' : ''} onClick={() => navigate('vendors', 'pending')}>
              <span>Provider applications</span><strong>{data.pendingVendors}</strong><ArrowRight size={16} />
            </button>
            <button className={data.requested ? 'needs-review' : ''} onClick={() => navigate('bookings')}>
              <span>Booking requests</span><strong>{data.requested}</strong><ArrowRight size={16} />
            </button>
          </section>
          <div className="analytics-grid">
            <section className="panel analytics-panel analytics-trend">
              <div className="analytics-panel-heading"><div><h2>Booking activity</h2><p>Requests created per day</p></div><div className="analytics-highlight"><strong>{periodTotal}</strong><small>requests</small></div></div>
              <DailyChart days={data.daily} />
            </section>
            <section className="panel analytics-panel analytics-status">
              <div className="analytics-panel-heading"><div><h2>Booking status</h2><p>Current status of bookings created in this period</p></div></div>
              <Donut centerLabel="requests" segments={[
                { label: 'Requested', count: data.period.requested, color: 'var(--signal)' },
                { label: 'Confirmed', count: data.period.confirmed, color: 'var(--teal)' },
                { label: 'Cancelled', count: data.period.cancelled, color: '#98a5b3' },
              ]} />
              <button className="analytics-link" onClick={() => navigate('bookings')}>View bookings <ArrowRight size={16} /></button>
            </section>
            <section className="panel analytics-panel analytics-demand">
              <div className="analytics-panel-heading"><div><h2>Service demand</h2><p>Requests by assistance type in this period</p></div></div>
              <Distribution segments={services.map(([service, label]) => ({
                label, count: data.serviceDemand.find((row) => row.service === service)?.count ?? 0, color: 'var(--teal)',
              })).sort((a, b) => b.count - a.count)} />
            </section>
            <section className="panel analytics-panel analytics-capacity">
              <div className="analytics-panel-heading"><div><h2>Service capacity</h2><p>Approved, active, online service bases</p></div></div>
              <Donut centerLabel="total slots" segments={[
                { label: 'Available', count: available, color: 'var(--teal)' },
                { label: 'Reserved', count: data.reserved, color: 'var(--signal)' },
              ]} />
              <div className="analytics-divider" />
              <h3>Provider accounts</h3>
              <Donut centerLabel="providers" segments={[
                { label: 'Approved & active', count: data.providerStates.active, color: 'var(--teal)' },
                { label: 'Pending review', count: data.providerStates.pending, color: 'var(--signal)' },
                { label: 'Rejected', count: data.providerStates.rejected, color: '#a95050' },
                { label: 'Approved, restricted', count: data.providerStates.restricted, color: '#98a5b3' },
              ]} />
              <button className="analytics-link" onClick={() => navigate('vendors')}>View providers <ArrowRight size={16} /></button>
            </section>
          </div>
          <section className="panel analytics-panel">
            <div className="analytics-panel-heading"><div><h2>Recent administrative activity</h2><p>Latest recorded actions · Sri Lanka time</p></div><button className="analytics-link" onClick={() => navigate('activity')}>All activity <ArrowRight size={16} /></button></div>
            <AuditTable entries={data.activity.slice(0, 5)} />
          </section>
        </div>
      ))}
    </>
  );
}
