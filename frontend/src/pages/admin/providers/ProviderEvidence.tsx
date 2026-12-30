import { useState } from 'react';
import { CheckCircle2, Download, FileText, FileWarning, LockKeyhole } from 'lucide-react';
import { Notice } from '../../../components/ui';
import { message } from '../../../lib/api';
import { formatDate } from '../types';
import { documents, type ProviderDetail } from './types';

export default function ProviderEvidence({ vendor, onAccess }: {
  vendor: ProviderDetail['vendor']; onAccess: () => void;
}) {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState('');
  const count = documents.filter((doc) => vendor.evidence.some((file) => file.type === doc.type)).length;
  async function download(id: string, type: string) {
    setDownloading(id); setError('');
    try {
      const res = await fetch('/api/vendors/evidence/' + encodeURIComponent(id), { credentials: 'same-origin' });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? 'Unable to download evidence. Refresh and try again.');
      }
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const filename = disposition.match(/filename="?(evidence-[a-z_]+\.(pdf|png|jpg))"?/i)?.[1] ?? 'evidence-' + type.toLowerCase();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = filename;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      onAccess();
    } catch (err) { setError(message(err)); }
    finally { setDownloading(null); }
  }
  return (
    <section className="panel provider-profile-panel">
      <div className="provider-panel-heading"><div><h2>Verification evidence</h2><p>Restricted administrator access</p></div><span className="provider-kpi-icon"><LockKeyhole size={18} /></span></div>
      <div className="provider-evidence-progress"><strong>{count} of 2 documents uploaded</strong><div className="provider-meter"><span style={{ width: count * 50 + '%' }} /></div></div>
      <Notice error>{error}</Notice>
      {documents.map((doc) => {
        const file = vendor.evidence.find((item) => item.type === doc.type);
        return <article key={doc.type} className="provider-document">
          <span className={'provider-document-icon ' + (file ? '' : 'missing')}>{file ? <FileText size={21} /> : <FileWarning size={21} />}</span>
          <div className="provider-document-meta">
            <strong>{doc.label}</strong>
            {file ? <><span>{file.originalName}</span><small>{file.size < 1024 ? file.size + ' B' : (file.size / 1024).toFixed(1) + ' KB'} · {formatDate(file.createdAt)}</small></> : <span>Not submitted</span>}
          </div>
          {file ? <button className="button secondary small" disabled={downloading !== null} onClick={() => void download(file.id, doc.type)}><Download size={15} /> {downloading === file.id ? 'Downloading…' : 'Download'}</button> : <span className="status status-pending">Missing</span>}
        </article>;
      })}
      <div className="provider-file-note"><CheckCircle2 size={17} /><span>{count === 2 ? 'Both files are available. Download and inspect them before approving; an upload alone is not verification.' : vendor.isDemo && vendor.verification === 'APPROVED' ? 'Approved demo records may be pre-seeded without uploaded evidence.' : 'Both required documents must be submitted before approval.'} Document access is audited.</span></div>
    </section>
  );
}
