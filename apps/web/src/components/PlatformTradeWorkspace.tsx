import { useCallback, useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type Partner = {
  organisation_id: string;
  display_name: string;
  legal_name: string;
  organisation_type: string;
  organisation_status: string;
  public_name: string | null;
  profile_status: string | null;
  contact_email: string | null;
};
type Relationship = { id: string; status: string; requested_at: string; supplier_name: string; buyer_name: string };

export default function PlatformTradeWorkspace({ token }: { token: string }) {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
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
    try {
      const data = await request('/platform/trade/overview');
      setPartners(data.partners);
      setRelationships(data.relationships);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load platform trade data');
    }
  }, [request]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function approve(partner: Partner) {
    setBusy(true); setError(''); setMessage('');
    try {
      await request(`/platform/trade/profiles/${partner.organisation_id}/approve`, { method: 'POST', body: '{}' });
      setMessage(`${partner.public_name || partner.display_name} approved as a trade partner.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to approve trade profile');
    } finally { setBusy(false); }
  }

  return <div className="workspace-stack">
    <div className="notice"><strong>Platform trade oversight</strong><span>Review submitted partner profiles and inspect trade relationships across tenants. Orders and relationship requests are managed by the participating organisations.</span></div>
    {error && <p className="device-warning" role="alert">{error}</p>}
    {message && <p className="success-message" role="status">{message}</p>}
    <section className="panel">
      <div className="panel-head"><div><h2>Trade partner profiles</h2><p>Only submitted profiles can be approved for supplier discovery.</p></div><button className="device-secondary" disabled={busy} onClick={() => void refresh()}>Refresh</button></div>
      <div className="table-wrap"><table><thead><tr><th>Partner</th><th>Type</th><th>Organisation</th><th>Profile</th><th>Contact</th><th>Action</th></tr></thead><tbody>
        {partners.map(partner => <tr key={partner.organisation_id}>
          <td><strong>{partner.public_name || partner.display_name}</strong><small>{partner.legal_name}</small></td>
          <td>{partner.organisation_type}</td><td>{partner.organisation_status}</td>
          <td>{partner.profile_status || 'NOT SUBMITTED'}</td><td>{partner.contact_email || '—'}</td>
          <td>{partner.profile_status === 'SUBMITTED'
            ? <button className="text-button" disabled={busy} onClick={() => void approve(partner)}>Approve</button>
            : '—'}</td>
        </tr>)}
        {!partners.length && <tr><td colSpan={6}>No brand or distributor organisations found.</td></tr>}
      </tbody></table></div>
    </section>
    <section className="panel">
      <div className="panel-head"><div><h2>Trade relationships</h2><p>Read-only cross-tenant relationship status and request history.</p></div><span className="tag">{relationships.length} relationships</span></div>
      <div className="table-wrap"><table><thead><tr><th>Supplier</th><th>Buyer</th><th>Status</th><th>Requested</th></tr></thead><tbody>
        {relationships.map(relationship => <tr key={relationship.id}>
          <td>{relationship.supplier_name}</td><td>{relationship.buyer_name}</td>
          <td>{relationship.status}</td><td>{new Date(relationship.requested_at).toLocaleDateString()}</td>
        </tr>)}
        {!relationships.length && <tr><td colSpan={4}>No trade relationships found.</td></tr>}
      </tbody></table></div>
    </section>
  </div>;
}
