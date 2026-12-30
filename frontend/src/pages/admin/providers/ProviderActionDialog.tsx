import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, json, message } from '../../../lib/api';
import { Notice } from '../../../components/ui';
import type { ProviderAction } from './types';

export default function ProviderActionDialog({ id, name, action, onClose, onSaved }: {
  id: string; name: string; action: ProviderAction; onClose: () => void; onSaved: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState('');
  const [attested, setAttested] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const approving = action.kind === 'review' && action.value === 'APPROVED';
  const description = approving
    ? 'The application will be approved and the account activated. Service bases remain offline until the provider makes them available.'
    : action.kind === 'review'
      ? 'The application will be rejected and the provider cannot receive requests. This review is final in the current workflow.'
      : action.value === 'ACTIVE'
        ? 'The approved account will be activated. Offline service bases must be brought online by the provider.'
        : 'All service bases will be taken offline and the provider will be excluded from new matches. Existing confirmed bookings must be resolved first.';
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || reason.trim().length < 8 || (approving && !attested)) return;
    setSaving(true); setError('');
    try {
      if (action.kind === 'review') {
        await api('/admin/vendors/' + id + '/review', json({ decision: action.value, reason, evidenceReviewed: attested }));
      } else {
        await api('/admin/vendors/' + id + '/account', json({ status: action.value, reason }, 'PATCH'));
      }
      onSaved();
    } catch (err) { setError(message(err)); }
    finally { setSaving(false); }
  }
  return (
    <dialog ref={ref} className="provider-action-dialog" aria-labelledby="provider-decision-title" onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}>
      <form className="stack" onSubmit={submit}>
        <div><h2 id="provider-decision-title">{action.label}</h2><p className="muted">{name}</p></div>
        <p>{description}</p>
        {approving && <label className="check-row"><input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} required disabled={saving} />I have downloaded and reviewed both required evidence files and the provider profile.</label>}
        <label>Decision reason (required)
          <textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} rows={4} minLength={8} maxLength={500} required disabled={saving} placeholder="Record the reason for this decision." />
          <small className="muted">{reason.length}/500 · The reason and your action will be recorded in the audit log.</small>
        </label>
        <Notice error>{error}</Notice>
        <div className="provider-dialog-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className={'button ' + (action.value === 'REJECTED' || action.value === 'SUSPENDED' ? 'danger' : 'primary')} disabled={saving || reason.trim().length < 8 || (approving && !attested)}>
            {saving ? 'Saving…' : action.label}
          </button>
        </div>
      </form>
    </dialog>
  );
}
