import { FormEvent, ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
const PAGE_SIZE = 25;

type TenantStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
type Tenant = {
  id: string;
  display_name: string;
  legal_name: string;
  organisation_type: string;
  status: TenantStatus;
  country_code: string;
  created_at: string;
  plan_name?: string | null;
  subscription_status?: string | null;
};
type Member = {
  id: string;
  email: string;
  display_name: string;
  account_status: string;
  role_code: string;
  membership_status: string;
  created_at: string;
  outlet_ids: string[];
};
type Outlet = { id: string; outlet_code: string; name: string; status: string };
type Invitation = {
  id: string;
  email: string;
  display_name: string;
  role_code: string;
  status: string;
  expires_at: string;
  created_at: string;
};
type AuditEvent = {
  id: string;
  actor_user_id: string;
  event_type: string;
  entity_type: string;
  entity_id: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  occurred_at: string;
};
type ApiEnvelope<T> = {
  data: T;
  pagination?: { limit: number; offset: number; returned: number; total: number };
  error?: { code?: string; message?: string };
};
type DirectoryTab = 'team' | 'outlets' | 'invitations' | 'activity';

const tenantRoles: Record<string, string[]> = {
  RETAILER: ['RETAIL_OWNER', 'RETAIL_MANAGER', 'CASHIER', 'OUTLET_MANAGER', 'AUDITOR'],
  BAR_OPERATOR: ['BAR_OWNER', 'BAR_MANAGER', 'BARTENDER', 'OUTLET_MANAGER', 'AUDITOR'],
  BRAND: ['BRAND_ADMIN', 'BRAND_ANALYST', 'AUDITOR'],
  DISTRIBUTOR: ['DISTRIBUTOR_ADMIN', 'SALES_REP', 'AUDITOR']
};
const tenantAdminRole: Record<string, string> = {
  RETAILER: 'RETAIL_OWNER',
  BAR_OPERATOR: 'BAR_OWNER',
  BRAND: 'BRAND_ADMIN',
  DISTRIBUTOR: 'DISTRIBUTOR_ADMIN'
};
const lifecycleTransitions: Record<TenantStatus, TenantStatus[]> = {
  PENDING: ['ACTIVE', 'SUSPENDED', 'CLOSED'],
  ACTIVE: ['SUSPENDED', 'CLOSED'],
  SUSPENDED: ['ACTIVE', 'CLOSED'],
  CLOSED: []
};

export default function PlatformOrganisationWorkspace({ token }: { token: string }) {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [totalTenants, setTotalTenants] = useState(0);
  const [offset, setOffset] = useState(0);
  const [searchDraft, setSearchDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [activeTab, setActiveTab] = useState<DirectoryTab>('team');
  const [loadingTenants, setLoadingTenants] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [memberEdit, setMemberEdit] = useState<{ userId: string; roleCode: string; status: string; reason: string } | null>(null);
  const [outletEdit, setOutletEdit] = useState<{ userId: string; outletIds: string[]; reason: string } | null>(null);
  const [lifecycleEdit, setLifecycleEdit] = useState<{ status: TenantStatus; reason: string } | null>(null);
  const [invitationToRevoke, setInvitationToRevoke] = useState<{ id: string; email: string; reason: string } | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ email: '', displayName: '', expiresInHours: '72', reason: '' });
  const [invitationToken, setInvitationToken] = useState('');
  const tenantRequestId = useRef(0);
  const detailsRequestId = useRef(0);

  const request = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<ApiEnvelope<T>> => {
    const response = await fetch(`${API}/api/v1${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...init.headers
      }
    });
    const payload = await response.json() as ApiEnvelope<T>;
    if (!response.ok) {
      throw new Error(payload?.error?.message ?? payload?.error?.code ?? `Request failed (${response.status})`);
    }
    if (!payload || !('data' in payload)) throw new Error('The server returned an invalid response.');
    return payload;
  }, [token]);

  const loadTenants = useCallback(async () => {
    const requestId = ++tenantRequestId.current;
    setLoadingTenants(true);
    setError('');
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
    if (status) params.set('status', status);
    if (search) params.set('q', search);
    try {
      const response = await request<Tenant[]>(`/platform/tenants?${params.toString()}`);
      if (!Array.isArray(response.data) || !Number.isInteger(response.pagination?.total)) {
        throw new Error('The organisation directory response is invalid.');
      }
      if (requestId !== tenantRequestId.current) return;
      if (offset > 0 && offset >= response.pagination!.total) {
        setOffset(response.pagination!.total === 0 ? 0 : Math.floor((response.pagination!.total - 1) / PAGE_SIZE) * PAGE_SIZE);
        return;
      }
      setTenants(response.data);
      setTotalTenants(response.pagination!.total);
      setSelectedId((current) => current && response.data.some((tenant) => tenant.id === current)
        ? current
        : response.data[0]?.id ?? '');
    } catch (reasonValue) {
      if (requestId === tenantRequestId.current) setError(reasonValue instanceof Error ? reasonValue.message : 'Unable to load organisations.');
    } finally {
      if (requestId === tenantRequestId.current) setLoadingTenants(false);
    }
  }, [offset, request, search, status]);

  useEffect(() => { void loadTenants(); }, [loadTenants]);

  const loadTenantDetails = useCallback(async () => {
    const requestId = ++detailsRequestId.current;
    if (!selectedId) {
      setMembers([]);
      setOutlets([]);
      setInvitations([]);
      setAuditEvents([]);
      setLoadingDetails(false);
      return;
    }
    setLoadingDetails(true);
    setError('');
    try {
      const [memberResponse, outletResponse, invitationResponse, auditResponse] = await Promise.all([
        request<Member[]>(`/platform/tenants/${selectedId}/members`),
        request<Outlet[]>(`/platform/tenants/${selectedId}/outlets`),
        request<Invitation[]>(`/platform/tenants/${selectedId}/invitations`),
        request<AuditEvent[]>(`/platform/tenants/${selectedId}/audit-events`)
      ]);
      if (![memberResponse.data, outletResponse.data, invitationResponse.data, auditResponse.data].every(Array.isArray)) {
        throw new Error('The selected organisation details are invalid.');
      }
      if (requestId !== detailsRequestId.current) return;
      setMembers(memberResponse.data);
      setOutlets(outletResponse.data);
      setInvitations(invitationResponse.data);
      setAuditEvents(auditResponse.data);
    } catch (reasonValue) {
      if (requestId === detailsRequestId.current) setError(reasonValue instanceof Error ? reasonValue.message : 'Unable to load organisation details.');
    } finally {
      if (requestId === detailsRequestId.current) setLoadingDetails(false);
    }
  }, [request, selectedId]);

  useEffect(() => { void loadTenantDetails(); }, [loadTenantDetails]);

  const selectedTenant = useMemo(() => tenants.find((tenant) => tenant.id === selectedId) ?? null, [selectedId, tenants]);
  const pendingInvitations = invitations.filter((invitation) => invitation.status === 'PENDING').length;
  const firstResult = totalTenants === 0 ? 0 : offset + 1;
  const lastResult = offset + tenants.length;

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    setOffset(0);
    setSearch(searchDraft.trim());
    setStatus(statusDraft);
  }

  function clearFilters() {
    setSearchDraft('');
    setStatusDraft('');
    setSearch('');
    setStatus('');
    setOffset(0);
  }

  async function saveMember(event: FormEvent) {
    event.preventDefault();
    if (!selectedTenant || !memberEdit) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/platform/tenants/${selectedTenant.id}/members/${memberEdit.userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ roleCode: memberEdit.roleCode, status: memberEdit.status, reason: memberEdit.reason })
      });
      setMemberEdit(null);
      setMessage('Membership updated and recorded in the tenant audit log.');
      await loadTenantDetails();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'Unable to update membership.');
    } finally {
      setBusy(false);
    }
  }

  async function saveOutletAccess(event: FormEvent) {
    event.preventDefault();
    if (!selectedTenant || !outletEdit) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/platform/tenants/${selectedTenant.id}/members/${outletEdit.userId}/outlets`, {
        method: 'PUT',
        body: JSON.stringify({ outletIds: outletEdit.outletIds, reason: outletEdit.reason })
      });
      setOutletEdit(null);
      setMessage('Outlet access updated and recorded in the tenant audit log.');
      await loadTenantDetails();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'Unable to update outlet access.');
    } finally {
      setBusy(false);
    }
  }

  async function updateTenantStatus(event: FormEvent) {
    event.preventDefault();
    if (!selectedTenant || !lifecycleEdit) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/platform/tenants/${selectedTenant.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: lifecycleEdit.status, reason: lifecycleEdit.reason })
      });
      setLifecycleEdit(null);
      setMessage(`${selectedTenant.display_name} moved to ${humanise(lifecycleEdit.status)}.`);
      await loadTenants();
      await loadTenantDetails();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'Unable to change organisation status.');
    } finally {
      setBusy(false);
    }
  }

  async function createAdminInvitation(event: FormEvent) {
    event.preventDefault();
    if (!selectedTenant) return;
    setBusy(true);
    setError('');
    setMessage('');
    setInvitationToken('');
    try {
      const response = await request<{ invitationToken: string }>(`/platform/tenants/${selectedTenant.id}/admin-invitations`, {
        method: 'POST',
        body: JSON.stringify({
          email: inviteForm.email,
          displayName: inviteForm.displayName,
          expiresInHours: Number(inviteForm.expiresInHours),
          reason: inviteForm.reason
        })
      });
      if (!response.data?.invitationToken) throw new Error('The server did not return the one-time invitation token.');
      setInvitationToken(response.data.invitationToken);
      setMessage(`Administrator invitation created for ${inviteForm.email}. No email was sent.`);
      await loadTenantDetails();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'Unable to create the administrator invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function revokeInvitation(event: FormEvent) {
    event.preventDefault();
    if (!selectedTenant || !invitationToRevoke) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/platform/tenants/${selectedTenant.id}/admin-invitations/${invitationToRevoke.id}/revoke`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: invitationToRevoke.reason })
      });
      setInvitationToRevoke(null);
      setMessage(`Invitation for ${invitationToRevoke.email} was revoked.`);
      await loadTenantDetails();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'Unable to revoke invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function copyInvitationToken() {
    try {
      await navigator.clipboard.writeText(invitationToken);
      setMessage('One-time invitation token copied.');
    } catch {
      setError('Clipboard access is unavailable. Select and copy the token manually.');
    }
  }

  function openInviteDialog() {
    setError('');
    setInvitationToken('');
    setInviteForm({ email: '', displayName: '', expiresInHours: '72', reason: '' });
    setInviteOpen(true);
  }

  const visibleMembers = members.filter((member) => member.membership_status !== 'INVITED');
  const tabs: { id: DirectoryTab; label: string; count: number }[] = [
    { id: 'team', label: 'Team', count: visibleMembers.length },
    { id: 'outlets', label: 'Outlets', count: outlets.length },
    { id: 'invitations', label: 'Invitations', count: invitations.length },
    { id: 'activity', label: 'Audit activity', count: auditEvents.length }
  ];

  return <div className="platform-admin-workspace platform-org-team-workspace">
    <section className="panel platform-admin-summary">
      <div className="platform-admin-title">
        <div>
          <span className="platform-eyebrow">Platform oversight</span>
          <h2>Organisations &amp; team</h2>
          <p>Review tenant status, membership, outlet access, invitations and audited changes from one workspace.</p>
        </div>
        <button type="button" className="platform-button platform-button-secondary" disabled={loadingTenants || busy} onClick={() => {
          void loadTenants();
          void loadTenantDetails();
        }}>Refresh data</button>
      </div>
      {error && <p className="platform-alert platform-alert-error" role="alert">{error}</p>}
      {message && <p className="platform-alert platform-alert-success" role="status">{message}</p>}
      <div className="platform-admin-stats">
        <div><strong>{loadingTenants ? '…' : totalTenants}</strong><span>Matching organisations</span></div>
        <div><strong>{loadingTenants ? '…' : tenants.filter((tenant) => tenant.status === 'ACTIVE').length}</strong><span>Active on this page</span></div>
        <div><strong>{loadingTenants ? '…' : tenants.filter((tenant) => tenant.status === 'PENDING').length}</strong><span>Pending on this page</span></div>
        <div><strong>{loadingDetails ? '…' : pendingInvitations}</strong><span>Pending invites for selection</span></div>
      </div>
    </section>

    <section className="panel platform-admin-section">
      <div className="platform-section-heading">
        <div><h2>Organisation directory</h2><p>Search and filter the complete tenant directory. Select an organisation to inspect its team.</p></div>
      </div>
      <form className="platform-filters" onSubmit={applyFilters}>
        <label>Search by organisation name<input value={searchDraft} maxLength={120} placeholder="Legal or display name" onChange={(event) => setSearchDraft(event.target.value)} /></label>
        <label>Status<select value={statusDraft} onChange={(event) => setStatusDraft(event.target.value)}>
          <option value="">All statuses</option>
          {(['PENDING', 'ACTIVE', 'SUSPENDED', 'CLOSED'] as TenantStatus[]).map((value) => <option key={value} value={value}>{humanise(value)}</option>)}
        </select></label>
        <button type="submit" className="platform-button" disabled={busy}>Apply filters</button>
        <button type="button" className="platform-button platform-button-secondary" disabled={busy || (!searchDraft && !statusDraft && !search && !status)} onClick={clearFilters}>Clear</button>
      </form>
      <div className="platform-table-wrap">
        <table className="platform-table platform-org-directory-table">
          <thead><tr><th>Organisation</th><th>Type</th><th>Status</th><th>Plan</th><th>Created</th><th>Team</th></tr></thead>
          <tbody>{tenants.map((tenant) => <tr key={tenant.id} className={selectedId === tenant.id ? 'platform-org-selected-row' : undefined}>
            <td><strong>{tenant.display_name}</strong><small>{tenant.legal_name} · {tenant.country_code}</small></td>
            <td>{humanise(tenant.organisation_type)}</td>
            <td><span className={`platform-status platform-status-${tenant.status.toLowerCase()}`}>{humanise(tenant.status)}</span></td>
            <td>{tenant.plan_name ?? 'Unassigned'}<small>{tenant.subscription_status ? humanise(tenant.subscription_status) : 'No subscription'}</small></td>
            <td>{formatDate(tenant.created_at)}</td>
            <td><button type="button" className={selectedId === tenant.id ? 'platform-button' : 'platform-button platform-button-secondary'}
              aria-current={selectedId === tenant.id ? 'true' : undefined} onClick={() => { setSelectedId(tenant.id); setActiveTab('team'); }}>View team</button></td>
          </tr>)}
          {!loadingTenants && tenants.length === 0 && <tr><td className="platform-empty" colSpan={6}>{search || status ? 'No organisations match these filters.' : 'No organisations are available.'}</td></tr>}
          {loadingTenants && tenants.length === 0 && <tr><td className="platform-empty" colSpan={6}>Loading organisations…</td></tr>}
        </tbody></table>
      </div>
      <div className="platform-pagination">
        <span>{loadingTenants ? 'Loading…' : `Showing ${firstResult}–${lastResult} of ${totalTenants}`}</span>
        <div>
          <button type="button" className="platform-button platform-button-secondary" disabled={busy || loadingTenants || offset === 0} onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}>Previous</button>
          <button type="button" className="platform-button platform-button-secondary" disabled={busy || loadingTenants || lastResult >= totalTenants} onClick={() => setOffset((current) => current + PAGE_SIZE)}>Next</button>
        </div>
      </div>
    </section>

    <section className="panel platform-admin-section">
      <div className="platform-section-heading">
        <div>
          <h2>{selectedTenant ? selectedTenant.display_name : 'Organisation details'}</h2>
          <p>{selectedTenant ? `${selectedTenant.legal_name} · ${humanise(selectedTenant.organisation_type)} · ${selectedTenant.country_code}` : 'Select an organisation above to inspect its records.'}</p>
        </div>
        {selectedTenant && <div className="platform-toolbar-actions">
          <button type="button" className="platform-button platform-button-secondary" disabled={busy || loadingDetails} onClick={() => void loadTenantDetails()}>Refresh details</button>
          {selectedTenant.status !== 'CLOSED' && <button type="button" className="platform-button" disabled={busy} onClick={openInviteDialog}>Invite administrator</button>}
          {lifecycleTransitions[selectedTenant.status].length > 0 && <button type="button" className="platform-button platform-button-danger" disabled={busy}
            onClick={() => setLifecycleEdit({ status: lifecycleTransitions[selectedTenant.status][0], reason: '' })}>Manage status</button>}
        </div>}
      </div>
      {selectedTenant && <>
        <div className="platform-tenant-summary">
          <span className={`platform-status platform-status-${selectedTenant.status.toLowerCase()}`}>{humanise(selectedTenant.status)}</span>
          <span>{members.length} team memberships</span>
          <span>{outlets.length} outlets</span>
          <span>{pendingInvitations} pending invitations</span>
          <span>Created {formatDate(selectedTenant.created_at)}</span>
        </div>
        <div className="platform-org-tabs" role="group" aria-label="Organisation detail sections">
          {tabs.map((tab) => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id}
            className={activeTab === tab.id ? 'platform-org-tab is-active' : 'platform-org-tab'} onClick={() => setActiveTab(tab.id)}>
            {tab.label}<span>{tab.count}</span>
          </button>)}
        </div>
        {loadingDetails ? <p className="platform-org-loading" role="status">Loading organisation records…</p> : <>
          {activeTab === 'team' && <div className="platform-table-wrap"><table className="platform-table platform-detail-table platform-org-team-table">
            <thead><tr><th>Member</th><th>Role</th><th>Account</th><th>Membership</th><th>Outlet access</th><th>Actions</th></tr></thead>
            <tbody>{visibleMembers.map((member) => <tr key={member.id}>
              <td><strong>{member.display_name}</strong><small>{member.email}</small><small>Joined {formatDate(member.created_at)}</small></td>
              <td>{humanise(member.role_code)}</td>
              <td><span className={`platform-status platform-status-${member.account_status.toLowerCase()}`}>{humanise(member.account_status)}</span></td>
              <td><span className={`platform-status platform-status-${member.membership_status.toLowerCase()}`}>{humanise(member.membership_status)}</span></td>
              <td>{member.outlet_ids.length} assigned</td>
              <td><div className="platform-row-actions">
                <button type="button" className="platform-button platform-button-secondary" disabled={busy || member.membership_status === 'INVITED'}
                  onClick={() => setMemberEdit({ userId: member.id, roleCode: member.role_code, status: member.membership_status, reason: '' })}>Manage member</button>
                <button type="button" className="platform-button platform-button-quiet" disabled={busy || member.membership_status !== 'ACTIVE'}
                  onClick={() => setOutletEdit({ userId: member.id, outletIds: member.outlet_ids, reason: '' })}>Outlet access</button>
              </div></td>
            </tr>)}
            {!visibleMembers.length && <tr><td className="platform-empty" colSpan={6}>No joined team members for this organisation.</td></tr>}
          </tbody></table></div>}

          {activeTab === 'outlets' && <div className="platform-table-wrap"><table className="platform-table platform-detail-table">
            <thead><tr><th>Outlet</th><th>Code</th><th>Status</th><th>Member access</th></tr></thead>
            <tbody>{outlets.map((outlet) => <tr key={outlet.id}>
              <td><strong>{outlet.name}</strong></td><td>{outlet.outlet_code}</td>
              <td><span className={`platform-status platform-status-${outlet.status.toLowerCase()}`}>{humanise(outlet.status)}</span></td>
              <td>{members.filter((member) => member.outlet_ids.includes(outlet.id)).length} member(s)</td>
            </tr>)}
            {!outlets.length && <tr><td className="platform-empty" colSpan={4}>No outlets are registered for this organisation.</td></tr>}
          </tbody></table></div>}

          {activeTab === 'invitations' && <div className="platform-table-wrap"><table className="platform-table platform-detail-table">
            <thead><tr><th>Invitee</th><th>Tenant role</th><th>Status</th><th>Expires</th><th>Action</th></tr></thead>
            <tbody>{invitations.map((invitation) => <tr key={invitation.id}>
              <td><strong>{invitation.display_name}</strong><small>{invitation.email}</small></td>
              <td>{humanise(invitation.role_code)}</td>
              <td><span className={`platform-status platform-status-${invitation.status.toLowerCase()}`}>{humanise(invitation.status)}</span></td>
              <td>{formatDate(invitation.expires_at)}</td>
              <td>{invitation.status === 'PENDING' && invitation.role_code === tenantAdminRole[selectedTenant?.organisation_type ?? '']
                ? <button type="button" className="platform-button platform-button-danger" disabled={busy} onClick={() => setInvitationToRevoke({ id: invitation.id, email: invitation.email, reason: '' })}>Revoke</button>
                : '—'}</td>
            </tr>)}
            {!invitations.length && <tr><td className="platform-empty" colSpan={5}>No invitations have been issued.</td></tr>}
          </tbody></table></div>}

          {activeTab === 'activity' && <div className="platform-audit-list platform-org-audit-list">
            {auditEvents.map((event) => <article key={event.id}>
              <div><strong>{humanise(event.event_type)}</strong><time>{formatDateTime(event.occurred_at)}</time></div>
              <p>{event.reason || 'No reason recorded'}</p>
              <small>{humanise(event.entity_type)} · Actor {event.actor_user_id}</small>
            </article>)}
            {!auditEvents.length && <p className="platform-empty">No audit activity is available for this organisation.</p>}
          </div>}
        </>}
      </>}
    </section>

    <WorkflowDialog open={Boolean(memberEdit)} title="Manage team membership" error={error}
      onClose={() => setMemberEdit(null)}>
      {memberEdit && selectedTenant && <form className="platform-form-grid" onSubmit={(event) => void saveMember(event)}>
        <label>Tenant role<select value={memberEdit.roleCode} onChange={(event) => setMemberEdit({ ...memberEdit, roleCode: event.target.value })}>
          {(tenantRoles[selectedTenant.organisation_type] ?? []).map((role) => <option key={role} value={role}>{humanise(role)}</option>)}
        </select></label>
        <label>Membership status<select value={memberEdit.status} onChange={(event) => setMemberEdit({ ...memberEdit, status: event.target.value })}>
          {['ACTIVE', 'SUSPENDED', 'REVOKED'].map((value) => <option key={value} value={value}>{humanise(value)}</option>)}
        </select></label>
        {memberEdit.status === 'REVOKED' && <p className="platform-modal-intro platform-field-wide">Revoking this membership removes access. The final active tenant administrator is protected.</p>}
        <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={memberEdit.reason} onChange={(event) => setMemberEdit({ ...memberEdit, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setMemberEdit(null)}>Cancel</button><button className="platform-button" disabled={busy}>Save membership</button></div>
      </form>}
    </WorkflowDialog>

    <WorkflowDialog open={Boolean(outletEdit)} title="Assign outlet access" error={error} onClose={() => setOutletEdit(null)}>
      {outletEdit && <form className="platform-form-grid" onSubmit={(event) => void saveOutletAccess(event)}>
        <fieldset className="platform-field-wide platform-outlet-picker"><legend>Allowed outlets</legend>
          {outlets.map((outlet) => <label key={outlet.id} className="platform-check">
            <input type="checkbox" checked={outletEdit.outletIds.includes(outlet.id)} onChange={(event) => setOutletEdit({
              ...outletEdit,
              outletIds: event.target.checked
                ? [...outletEdit.outletIds, outlet.id]
                : outletEdit.outletIds.filter((id) => id !== outlet.id)
            })} />{outlet.name} <small>{outlet.outlet_code} · {humanise(outlet.status)}</small>
          </label>)}
          {!outlets.length && <p>No outlets are registered for this organisation.</p>}
        </fieldset>
        <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={outletEdit.reason} onChange={(event) => setOutletEdit({ ...outletEdit, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setOutletEdit(null)}>Cancel</button><button className="platform-button" disabled={busy}>Save outlet access</button></div>
      </form>}
    </WorkflowDialog>

    <WorkflowDialog open={Boolean(lifecycleEdit)} title="Change organisation status" error={error} onClose={() => setLifecycleEdit(null)}>
      {lifecycleEdit && selectedTenant && <form className="platform-form-grid" onSubmit={(event) => void updateTenantStatus(event)}>
        <p className="platform-modal-intro platform-field-wide">
          {lifecycleEdit.status === 'CLOSED' ? 'Closing is permanent and cannot be reversed.' : lifecycleEdit.status === 'SUSPENDED' ? 'Suspending blocks organisation access.' : 'Activating makes this organisation available to its members.'}
        </p>
        <label>New status<select value={lifecycleEdit.status} onChange={(event) => setLifecycleEdit({ ...lifecycleEdit, status: event.target.value as TenantStatus })}>
          {lifecycleTransitions[selectedTenant.status].map((value) => <option key={value} value={value}>{humanise(value)}</option>)}
        </select></label>
        <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={lifecycleEdit.reason} onChange={(event) => setLifecycleEdit({ ...lifecycleEdit, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setLifecycleEdit(null)}>Cancel</button><button className="platform-button" disabled={busy}>Apply status change</button></div>
      </form>}
    </WorkflowDialog>

    <WorkflowDialog open={inviteOpen} title={`Invite ${tenantAdminRole[selectedTenant?.organisation_type ?? ''] ?? 'tenant'} administrator`} error={error}
      onClose={() => { setInviteOpen(false); setInvitationToken(''); }}>
      {invitationToken ? <div className="platform-invite-result">
        <strong>One-time invitation token</strong>
        <p>Copy and deliver this token using your approved secure channel. It will not be shown again after this dialog closes. No email was sent.</p>
        <textarea readOnly rows={3} value={invitationToken} aria-label="One-time invitation token" onFocus={(event) => event.currentTarget.select()} />
        <div className="platform-modal-actions">
          <button type="button" className="platform-button platform-button-secondary" onClick={() => { setInviteOpen(false); setInvitationToken(''); }}>Done</button>
          <button type="button" className="platform-button" onClick={() => void copyInvitationToken()}>Copy token</button>
        </div>
      </div> : <form className="platform-form-grid" onSubmit={(event) => void createAdminInvitation(event)}>
        <p className="platform-modal-intro platform-field-wide">Creates the organisation-type administrator role. Email delivery is not configured in this application.</p>
        <label>Administrator name<input required minLength={2} maxLength={100} value={inviteForm.displayName} onChange={(event) => setInviteForm({ ...inviteForm, displayName: event.target.value })} /></label>
        <label>Administrator email<input required type="email" maxLength={254} value={inviteForm.email} onChange={(event) => setInviteForm({ ...inviteForm, email: event.target.value })} /></label>
        <label>Expires in hours<input required type="number" min="1" max="168" step="1" value={inviteForm.expiresInHours} onChange={(event) => setInviteForm({ ...inviteForm, expiresInHours: event.target.value })} /></label>
        <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={inviteForm.reason} onChange={(event) => setInviteForm({ ...inviteForm, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setInviteOpen(false)}>Cancel</button><button className="platform-button" disabled={busy}>Create invitation</button></div>
      </form>}
    </WorkflowDialog>

    <WorkflowDialog open={Boolean(invitationToRevoke)} title="Revoke administrator invitation" error={error} onClose={() => setInvitationToRevoke(null)}>
      {invitationToRevoke && <form className="platform-form-grid" onSubmit={(event) => void revokeInvitation(event)}>
        <p className="platform-modal-intro platform-field-wide">This invalidates the pending invitation for <strong>{invitationToRevoke.email}</strong>.</p>
        <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={invitationToRevoke.reason} onChange={(event) => setInvitationToRevoke({ ...invitationToRevoke, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setInvitationToRevoke(null)}>Cancel</button><button className="platform-button platform-button-danger" disabled={busy}>Revoke invitation</button></div>
      </form>}
    </WorkflowDialog>
  </div>;
}

function WorkflowDialog({ open, title, error, onClose, children }: {
  open: boolean;
  title: string;
  error: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return <dialog ref={dialog} className="platform-dialog" aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="platform-dialog-content">
      <header><h2 id={titleId}>{title}</h2><button type="button" className="platform-dialog-close" aria-label="Close dialog" onClick={onClose}>×</button></header>
      {error && <p className="platform-alert platform-alert-error" role="alert">{error}</p>}
      {children}
    </div>
  </dialog>;
}

function humanise(value: string): string {
  return value.toLowerCase().split('_').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

function formatDate(value: string): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

function formatDateTime(value: string): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}
