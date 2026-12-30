import { useEffect, useState, type FormEvent } from 'react';
import { Building2, FileCheck2, Power, RefreshCw, Upload, ClipboardList } from 'lucide-react';
import { api, json, message } from '../../lib/api';
import { type Vendor, serviceName, vehicleName } from '../../lib/types';
import { Loading, Notice, PageTitle, Status } from '../../components/ui';
type Job = {
  reference: string;
  service: string;
  vehicleType: string;
  status: string;
  createdAt: string;
  branch?: { name: string };
};
export default function VendorPage() {
  const [vendor, setVendor] = useState<Vendor | null>(null),
    [jobs, setJobs] = useState<Job[]>([]),
    [busy, setBusy] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  async function load() {
    setBusy(true);
    setError('');
    try {
      const [v, j] = await Promise.all([
        api<{ vendor: Vendor }>('/vendors/me'),
        api<{ bookings: Job[] }>('/vendors/me/bookings'),
      ]);
      setVendor(v.vendor);
      setJobs(j.bookings);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api('/vendors/me/evidence', { method: 'POST', body: new FormData(e.currentTarget) });
      setNotice('Evidence uploaded.');
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }
  async function availability(branchId: string, availability: 'ONLINE' | 'OFFLINE') {
    setSaving(true);
    setError('');
    try {
      await api('/vendors/me/availability', json({ branchId, availability }, 'PATCH'));
      setNotice('Availability updated.');
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="container section portal">
      <PageTitle
        title="Provider workspace"
        description={vendor?.name || 'Manage your service application and availability.'}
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
        vendor && (
          <>
            <div className="status-grid">
              <div className="panel stat">
                <Building2 />
                <span>Verification</span>
                <Status value={vendor.verification} />
              </div>
              <div className="panel stat">
                <FileCheck2 />
                <span>Account status</span>
                <Status value={vendor.accountStatus} />
              </div>
              <div className="panel stat">
                <Power />
                <span>Service base availability</span>
                <strong>
                  {vendor.branches.filter((b) => b.availability === 'ONLINE').length} online
                </strong>
              </div>
            </div>
            {vendor.reviewNote && <Notice>Review note: {vendor.reviewNote}</Notice>}
            <div className="portal-grid">
              <article className="panel stack">
                <h2>Verification documents</h2>
                <p className="muted">
                  Private uploads, accessible only to you and the administrator. Use synthetic
                  sample files only.
                </p>
                {['IDENTITY', 'BUSINESS_REGISTRATION'].map((type) => {
                  const file = vendor.evidence.find((e) => e.type === type);
                  return (
                    <div key={type} className="evidence-item">
                      <div>
                        <strong>
                          {type === 'IDENTITY'
                            ? 'Representative identity'
                            : 'Business registration'}
                        </strong>
                        <small>{file ? file.originalName : 'Not submitted'}</small>
                      </div>
                      {file ? (
                        <a className="text-button" href={'/api/vendors/evidence/' + file.id}>
                          Download
                        </a>
                      ) : (
                        <Status value="PENDING" />
                      )}
                    </div>
                  );
                })}
                {vendor.verification === 'PENDING' && vendor.evidence.length < 2 && (
                  <form className="stack upload-form" onSubmit={upload}>
                    <label>
                      Evidence category
                      <select name="type">
                        {['IDENTITY', 'BUSINESS_REGISTRATION']
                          .filter((t) => !vendor.evidence.some((e) => e.type === t))
                          .map((t) => (
                            <option key={t} value={t}>
                              {t === 'IDENTITY' ? 'Identity' : 'Business registration'}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Sample file (PDF, PNG, JPEG; 5 MB max)
                      <input type="file" name="file" accept=".pdf,.png,.jpeg,.jpg" required />
                    </label>
                    <button className="button secondary" disabled={saving}>
                      <Upload size={17} /> Upload document
                    </button>
                  </form>
                )}
                {vendor.verification === 'PENDING' && vendor.evidence.length === 2 && (
                  <Notice>Documents submitted. Administrator review is pending.</Notice>
                )}
                {vendor.isDemo &&
                  vendor.verification === 'APPROVED' &&
                  vendor.evidence.length === 0 && (
                    <Notice>
                      Pre-approved synthetic seed record. No real evidence was verified.
                    </Notice>
                  )}
              </article>
              <article className="panel stack">
                <h2>Service bases</h2>
                {vendor.branches.map((branch) => (
                  <div key={branch.id} className="base-card">
                    <div className="card-heading">
                      <div>
                        <h3>{branch.name}</h3>
                        <p>{branch.address}</p>
                      </div>
                      <Status value={branch.availability} />
                    </div>
                    <div className="detail-grid">
                      <span>Coverage</span>
                      <strong>{branch.coverageKm} km</strong>
                      <span>Capacity</span>
                      <strong>
                        {branch.reserved} / {branch.capacity} reserved
                      </strong>
                      <span>Approved</span>
                      <strong>{branch.approved ? 'Yes' : 'No'}</strong>
                    </div>
                    <div className="chips">
                      {branch.offerings.map((o) => (
                        <span key={o.service}>{serviceName(o.service)}</span>
                      ))}
                    </div>
                    <button
                      className="button secondary full"
                      disabled={
                        saving ||
                        vendor.verification !== 'APPROVED' ||
                        vendor.accountStatus !== 'ACTIVE' ||
                        !branch.approved
                      }
                      onClick={() =>
                        void availability(
                          branch.id,
                          branch.availability === 'ONLINE' ? 'OFFLINE' : 'ONLINE',
                        )
                      }
                    >
                      <Power size={16} />{' '}
                      {branch.availability === 'ONLINE' ? 'Go offline' : 'Go online'}
                    </button>
                  </div>
                ))}
              </article>
            </div>
            <article className="panel stack">
              <h2>
                <ClipboardList size={22} /> Confirmed requests
              </h2>
              <p className="muted">
                Only administrator-confirmed requests appear here. Customer contact and location
                remain restricted until assignment is implemented.
              </p>
              {jobs.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Reference</th>
                        <th>Service</th>
                        <th>Vehicle</th>
                        <th>Base</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobs.map((j) => (
                        <tr key={j.reference}>
                          <td>{j.reference}</td>
                          <td>{serviceName(j.service)}</td>
                          <td>{vehicleName(j.vehicleType)}</td>
                          <td>{j.branch?.name}</td>
                          <td>
                            <Status value={j.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty compact">No confirmed requests yet.</div>
              )}
            </article>
          </>
        )
      )}
    </section>
  );
}
