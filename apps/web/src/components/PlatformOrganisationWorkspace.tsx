import { useCallback, useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type Tenant = { id: string; display_name: string; legal_name: string; organisation_type: string; status: string };
type Member = { id: string; email: string; display_name: string; account_status: string; role_code: string; membership_status: string; outlet_ids: string[] };

export default function PlatformOrganisationWorkspace({ token }: { token: string }) {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState('');
  const [loadingMembers, setLoadingMembers] = useState(false);

  const request = useCallback(async (path: string) => {
    const response = await fetch(`${API}/api/v1${path}`, { headers: { Authorization: `Bearer ${token}` } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error?.message ?? body?.error?.code ?? `Request failed (${response.status})`);
    return body.data;
  }, [token]);

  const refreshTenants = useCallback(async () => {
    setError('');
    try {
      const rows = await request('/platform/tenants?limit=100');
      setTenants(rows);
      setSelectedId((current: string) => current || rows[0]?.id || '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load platform tenants');
    }
  }, [request]);

  useEffect(() => {
    void refreshTenants();
  }, [refreshTenants]);

  useEffect(() => {
    if (!selectedId) { setMembers([]); return; }
    let active = true;
    setLoadingMembers(true);
    setError('');
    void request(`/platform/tenants/${selectedId}/members`).then(rows => {
      if (active) setMembers(rows);
    }).catch(e => {
      if (active) setError(e instanceof Error ? e.message : 'Unable to load tenant team');
    }).finally(() => {
      if (active) setLoadingMembers(false);
    });
    return () => { active = false; };
  }, [request, selectedId]);

  const selectedTenant = tenants.find(tenant => tenant.id === selectedId);

  return <div className="workspace-stack">
    <div className="notice"><strong>Platform organisation and team directory</strong><span>Review tenant records and membership status across organisations. Membership changes remain tenant-scoped and are not performed from this cross-tenant view.</span></div>
    {error && <p className="device-warning" role="alert">{error}</p>}
    <section className="panel">
      <div className="panel-head"><div><h2>Organisations</h2><p>Select a tenant to view its current team.</p></div><button className="device-secondary" onClick={() => void refreshTenants()}>Refresh</button></div>
      <div className="table-wrap"><table><thead><tr><th>Organisation</th><th>Type</th><th>Status</th><th>Team</th></tr></thead><tbody>
        {tenants.map(tenant => <tr key={tenant.id}>
          <td><strong>{tenant.display_name}</strong><small>{tenant.legal_name}</small></td>
          <td>{tenant.organisation_type}</td><td>{tenant.status}</td>
          <td><button className="text-button" aria-pressed={selectedId === tenant.id} onClick={() => setSelectedId(tenant.id)}>View team</button></td>
        </tr>)}
        {!tenants.length && <tr><td colSpan={4}>No organisations found.</td></tr>}
      </tbody></table></div>
    </section>
    <section className="panel">
      <div className="panel-head"><div><h2>{selectedTenant ? `${selectedTenant.display_name} team` : 'Tenant team'}</h2><p>Current member, account, role and outlet-access status.</p></div><span className="tag">{loadingMembers ? 'Loading' : `${members.length} members`}</span></div>
      <div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Account</th><th>Membership</th><th>Outlet access</th></tr></thead><tbody>
        {members.map(member => <tr key={member.id}>
          <td>{member.display_name}</td><td>{member.email}</td><td>{member.role_code}</td>
          <td>{member.account_status}</td><td>{member.membership_status}</td><td>{member.outlet_ids.length}</td>
        </tr>)}
        {!members.length && !loadingMembers && <tr><td colSpan={6}>No team members found for this organisation.</td></tr>}
      </tbody></table></div>
    </section>
  </div>;
}
