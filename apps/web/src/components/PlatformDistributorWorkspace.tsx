import { useCallback, useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type Distributor = {
  organisation_id: string;
  display_name: string;
  legal_name: string;
  organisation_status: string;
  public_name: string | null;
  gstin: string | null;
  contact_email: string | null;
  verification_status: string | null;
};

export default function PlatformDistributorWorkspace({ token }: { token: string }) {
  const [distributors, setDistributors] = useState<Distributor[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${API}/api/v1${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error?.message ?? body?.error?.code ?? `Request failed (${response.status})`);
    return body.data;
  }, [token]);

  const refresh = useCallback(async () => {
    setError('');
    try { setDistributors(await request('/platform/distributor-portal')); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load platform distributor data'); }
  }, [request]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function review(distributor: Distributor, decision: 'VERIFIED' | 'REJECTED') {
    const reviewReference = window.prompt(`Review reference for ${distributor.display_name}:`)?.trim();
    if (!reviewReference) return;
    if (reviewReference.length < 4) { setError('Review reference must contain at least 4 characters.'); return; }
    const reviewNote = window.prompt('Review note (at least 3 characters):')?.trim();
    if (!reviewNote) return;
    if (reviewNote.length < 3) { setError('Review note must contain at least 3 characters.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      await request(`/platform/distributor-portal/${distributor.organisation_id}/review`, {
        method: 'POST', body: JSON.stringify({ decision, reviewReference, reviewNote })
      });
      setMessage(`${distributor.display_name} profile marked ${decision}.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to review distributor profile');
    } finally { setBusy(false); }
  }

  return <div className="workspace-stack">
    <div className="notice"><strong>Platform distributor oversight</strong><span>Review distributor verification before provisioning outlet assignments. Distributor users manage their own profile and fulfilment.</span></div>
    {error && <p className="device-warning" role="alert">{error}</p>}
    {message && <p className="success-message" role="status">{message}</p>}
    <section className="panel">
      <div className="panel-head"><div><h2>Distributor directory</h2><p>Cross-tenant view with auditable verification actions.</p></div><button className="device-secondary" disabled={busy} onClick={() => void refresh()}>Refresh</button></div>
      <div className="table-wrap"><table><thead><tr><th>Distributor</th><th>Organisation</th><th>GSTIN</th><th>Contact</th><th>Verification</th><th>Review</th></tr></thead><tbody>
        {distributors.map(distributor => <tr key={distributor.organisation_id}>
          <td><strong>{distributor.public_name || distributor.display_name}</strong><small>{distributor.legal_name}</small></td>
          <td>{distributor.organisation_status}</td><td>{distributor.gstin || '—'}</td>
          <td>{distributor.contact_email || '—'}</td><td>{distributor.verification_status || 'NOT SUBMITTED'}</td>
          <td>{distributor.verification_status === 'PENDING'
            ? <><button className="text-button" disabled={busy} onClick={() => void review(distributor, 'VERIFIED')}>Verify</button>{' '}
              <button className="text-button" disabled={busy} onClick={() => void review(distributor, 'REJECTED')}>Reject</button></>
            : '—'}</td>
        </tr>)}
        {!distributors.length && <tr><td colSpan={6}>No distributor organisations found.</td></tr>}
      </tbody></table></div>
    </section>
  </div>;
}
