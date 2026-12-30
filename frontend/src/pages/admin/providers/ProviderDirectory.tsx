import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Building2, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Clock, Filter, RefreshCw, Search, ShieldOff, Users } from 'lucide-react';
import { Loading, Notice, Status } from '../../../components/ui';
import { api, message } from '../../../lib/api';
import { services } from '../../../lib/types';
import { documents, views, type DirectoryResult, type ProviderView } from './types';

const filterKeys = ['view', 'q', 'evidence', 'availability', 'service', 'sort', 'page', 'pageSize'] as const;
function requestQuery(params: URLSearchParams) {
  const query = new URLSearchParams();
  for (const key of filterKeys) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  return query.toString();
}
type Filters = { q: string; evidence: string; availability: string; service: string; sort: string; pageSize: string };
const defaults: Filters = { q: '', evidence: 'all', availability: 'all', service: '', sort: 'recent', pageSize: '15' };
const readFilters = (params: URLSearchParams): Filters => ({
  q: params.get('q') ?? '', evidence: params.get('evidence') ?? 'all',
  availability: params.get('availability') ?? 'all', service: params.get('service') ?? '',
  sort: params.get('sort') ?? 'recent', pageSize: params.get('pageSize') ?? '15',
});

export default function ProviderDirectory({ open }: { open: (id: string) => void }) {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState(() => readFilters(params));
  const [data, setData] = useState<DirectoryResult | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const view = views.find((item) => item.id === params.get('view'))?.id ?? 'all';
  const queryString = requestQuery(params);
  useEffect(() => {
    let alive = true;
    setBusy(true); setError('');
    setFilters(readFilters(new URLSearchParams(queryString)));
    api<DirectoryResult>('/admin/vendors?' + queryString)
      .then((result) => { if (alive) setData(result); })
      .catch((err) => { if (alive) { setError(message(err)); setData(null); } })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [queryString, reload]);

  function update(next: URLSearchParams) {
    if (next.toString() !== params.toString()) {
      if (requestQuery(next) !== queryString) setBusy(true);
      setParams(next);
    }
  }
  function selectView(nextView: ProviderView, ready = false) {
    const next = new URLSearchParams({ section: 'vendors', view: nextView });
    if (nextView === 'pending') next.set('sort', 'oldest');
    if (ready) next.set('evidence', 'ready');
    update(next);
  }
  function apply(e: FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams({ section: 'vendors', view });
    Object.entries(filters).forEach(([key, value]) => {
      if (value && value !== 'all') next.set(key, value.trim());
    });
    update(next);
  }
  function clear() {
    setFilters({ ...defaults, sort: view === 'pending' ? 'oldest' : 'recent' });
    selectView(view);
  }
  function page(n: number) {
    const next = new URLSearchParams(params);
    next.set('page', String(n));
    update(next);
  }
  function field<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
  }
  const summary = data?.summary;
  return (
    <section className="provider-management">
      <header className="page-heading">
        <div><h1>Service providers</h1><p>Review applications, monitor service availability and manage provider accounts.</p></div>
        <button className="button secondary small" disabled={busy} onClick={() => { setBusy(true); setReload((n) => n + 1); }}><RefreshCw size={16} /> Refresh</button>
      </header>
      <Notice error>{error}</Notice>
      {summary && (
        <>
          <div className="provider-kpis">
            {[
              { label: 'Registered providers', count: summary.all, detail: 'All applications', icon: Users, target: 'all' },
              { label: 'Pending review', count: summary.pending, detail: summary.readyToReview + ' with both documents', icon: Clock, target: 'pending' },
              { label: 'Approved & active', count: summary.active, detail: 'Eligible with online bases', icon: CheckCircle2, target: 'active' },
              { label: 'Restricted accounts', count: summary.restricted, detail: 'Inactive or suspended', icon: ShieldOff, target: 'restricted' },
            ].map(({ label, count, detail, icon: Icon, target }) => (
              <button type="button" className="panel provider-kpi" key={target} onClick={() => selectView(target as ProviderView)} disabled={busy}>
                <span className="provider-kpi-heading">{label}<span className={'provider-kpi-icon ' + (target === 'pending' ? 'warm' : '')}><Icon size={19} /></span></span>
                <strong>{count}</strong><small>{detail}</small>
              </button>
            ))}
          </div>
          <div className="provider-review-strip">
            <span className="provider-kpi-icon warm"><ClipboardCheck size={21} /></span>
            <div><strong>{summary.readyToReview} ready for document review</strong><small>{summary.pending - summary.readyToReview} pending applications still missing required evidence.</small></div>
            <button className="button secondary small" disabled={busy} onClick={() => selectView('pending', true)}>Review queue <ArrowRight size={16} /></button>
          </div>
        </>
      )}
      <section className="panel provider-directory">
        <div className="provider-directory-head"><div><h2>Provider directory</h2><p>All registered providers and their current eligibility.</p></div></div>
        <div className="provider-tabs" aria-label="Provider category">
          {views.map(({ id, label }) => (
            <button key={id} disabled={busy} className={view === id ? 'selected' : ''} aria-pressed={view === id} onClick={() => selectView(id)}>
              {label}{summary && <span>{summary[id]}</span>}
            </button>
          ))}
        </div>
        <form onSubmit={apply} className="provider-filters">
          <label className="provider-search">Search
            <span className="provider-search-control"><Search size={17} /><input value={filters.q} onChange={(e) => field('q', e.target.value)} maxLength={120} placeholder="Name, registration or location" /></span>
          </label>
          <label>Documents
            <select value={filters.evidence} onChange={(e) => field('evidence', e.target.value)}>
              <option value="all">All evidence</option><option value="ready">Both uploaded</option><option value="missing">Evidence missing</option>
            </select>
          </label>
          <label>Service bases
            <select value={filters.availability} onChange={(e) => field('availability', e.target.value)}>
              <option value="all">All availability</option><option value="online">Eligible online</option><option value="offline">No eligible online base</option>
            </select>
          </label>
          <label>Assistance
            <select value={filters.service} onChange={(e) => field('service', e.target.value)}>
              <option value="">All services</option>{services.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Sort by
            <select value={filters.sort} onChange={(e) => field('sort', e.target.value)}>
              <option value="recent">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option>
            </select>
          </label>
          <div className="provider-filter-actions">
            <button className="button primary small" disabled={busy}><Filter size={16} /> Apply</button>
            <button type="button" className="text-button" disabled={busy} onClick={clear}>Clear</button>
          </div>
        </form>
        {busy ? <Loading /> : data && (
          <>
            <div className="provider-result-summary"><span>{data.total} matching {data.total === 1 ? 'provider' : 'providers'}</span><span className="muted">Status counts above include all accounts.</span></div>
            {data.vendors.length ? (
              <div className="table-scroll">
                <table className="provider-table">
                  <thead><tr><th>Provider</th><th>Verification</th><th>Account</th><th>Online bases</th><th>Registered (SL)</th><th><span className="provider-accessible">Profile</span></th></tr></thead>
                  <tbody>
                    {data.vendors.map((vendor) => {
                      const evidenceCount = documents.filter((doc) => vendor.evidenceTypes.includes(doc.type)).length;
                      return (
                        <tr key={vendor.id}>
                          <td><div className="provider-name"><span className="provider-avatar"><Building2 size={18} /></span><div><button className="provider-name-link" onClick={() => open(vendor.id)}>{vendor.name}</button><small>{vendor.registrationNo}{vendor.isDemo ? ' · Demo' : ''}</small><small className="provider-address">{vendor.address}</small></div></div></td>
                          <td><Status value={vendor.verification} /><div className="provider-evidence-mini"><span className="provider-mini-segments" aria-label={evidenceCount + ' of 2 documents uploaded'}>{documents.map((doc) => <i key={doc.type} className={vendor.evidenceTypes.includes(doc.type) ? 'complete' : ''} />)}</span><small>{evidenceCount}/2 files</small></div></td>
                          <td><Status value={vendor.accountStatus} /></td>
                          <td><strong>{vendor.onlineBases} / {vendor.totalBases}</strong><small>{vendor.onlineBases ? (vendor.capacity - vendor.reserved) + ' slots available' : 'Not accepting requests'}</small></td>
                          <td>{new Date(vendor.createdAt).toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Colombo' })}</td>
                          <td><button className="button secondary small" onClick={() => open(vendor.id)}>{vendor.verification === 'PENDING' ? 'Review' : 'Details'} <ChevronRight size={15} /></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : <div className="provider-empty"><Search size={25} /><strong>No matching providers</strong><span>Try another search or clear your filters.</span><button className="button secondary small" onClick={clear}>Clear filters</button></div>}
            <div className="provider-pagination">
              <span>{data.total ? (data.page - 1) * data.pageSize + 1 : 0}–{Math.min(data.page * data.pageSize, data.total)} of {data.total}</span>
              <div><label className="provider-page-size">Per page <select value={data.pageSize} onChange={(e) => { const next = new URLSearchParams(params); next.set('pageSize', e.target.value); next.delete('page'); update(next); }}>
                {[15, 30, 50].map((n) => <option key={n} value={n}>{n}</option>)}
              </select></label>
              <button className="icon-button" aria-label="Previous page" disabled={data.page <= 1} onClick={() => page(data.page - 1)}><ChevronLeft size={17} /></button>
              <span>Page {data.page} of {data.pages}</span>
              <button className="icon-button" aria-label="Next page" disabled={data.page >= data.pages} onClick={() => page(data.page + 1)}><ChevronRight size={17} /></button></div>
            </div>
          </>
        )}
      </section>
    </section>
  );
}
