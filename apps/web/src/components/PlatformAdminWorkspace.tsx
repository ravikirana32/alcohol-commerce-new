import { FormEvent, ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import PlatformAdminAdvancedControls from './PlatformAdminAdvancedControls.js';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
const PAGE_SIZE = 25;

type Tenant = {
  id: string;
  legal_name: string;
  display_name: string;
  organisation_type: string;
  status: string;
  country_code: string;
  created_at: string;
  subscription_id?: string | null;
  plan_code?: string | null;
  plan_name?: string | null;
  subscription_status?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
};

type Plan = {
  id: string;
  plan_code: string;
  name: string;
  description?: string | null;
  currency: string;
  billing_interval: string;
  amount_minor: number | string;
  active: boolean;
  limits: Record<string, number>;
  entitlements: Record<string, boolean>;
};

type Member = {
  id: string;
  email: string;
  display_name: string;
  account_status: string;
  role_code: string;
  membership_status: string;
  created_at: string;
};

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
  entity_id?: string | null;
  reason?: string | null;
  metadata: Record<string, unknown>;
  occurred_at: string;
};

type PlanForm = {
  planCode: string;
  name: string;
  description: string;
  amountMinor: string;
  currency: string;
  billingInterval: string;
  limitsJson: string;
  entitlementsJson: string;
  reason: string;
};

type PlanEditForm = Omit<PlanForm, 'planCode' | 'currency' | 'billingInterval'> & {
  active: boolean;
};

type Dialog = 'provision' | 'create-plan' | 'edit-plan' | 'manage-tenant' | 'tenant-details' | 'invite-admin' | null;
type TenantDetails = { members: Member[]; invitations: Invitation[]; events: AuditEvent[] };

const initialTenantForm = {
  legalName: '',
  displayName: '',
  organisationType: 'RETAILER',
  countryCode: 'IN',
  planCode: '',
  reason: ''
};

const initialPlanForm: PlanForm = {
  planCode: '',
  name: '',
  description: '',
  amountMinor: '0',
  currency: 'INR',
  billingInterval: 'MONTHLY',
  limitsJson: '{}',
  entitlementsJson: '{}',
  reason: ''
};

const tenantAdminRole: Record<string, string> = {
  RETAILER: 'RETAIL_OWNER',
  BAR_OPERATOR: 'BAR_OWNER',
  BRAND: 'BRAND_ADMIN',
  DISTRIBUTOR: 'DISTRIBUTOR_ADMIN'
};

export default function PlatformAdminWorkspace({ token }: { token: string }) {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [totalTenants, setTotalTenants] = useState(0);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [tenantOffset, setTenantOffset] = useState(0);
  const [tenantSearchDraft, setTenantSearchDraft] = useState('');
  const [tenantStatusDraft, setTenantStatusDraft] = useState('');
  const [tenantSearch, setTenantSearch] = useState('');
  const [tenantStatus, setTenantStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  const [tenantForm, setTenantForm] = useState(initialTenantForm);
  const [planForm, setPlanForm] = useState(initialPlanForm);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [planEditForm, setPlanEditForm] = useState<PlanEditForm | null>(null);
  const [lifecycleReason, setLifecycleReason] = useState('');
  const [assignmentReason, setAssignmentReason] = useState('');
  const [selectedPlanCode, setSelectedPlanCode] = useState('');
  const [inviteForm, setInviteForm] = useState({ email: '', displayName: '', expiresInHours: '72', reason: '' });
  const [inviteToken, setInviteToken] = useState('');
  const [tenantDetails, setTenantDetails] = useState<TenantDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [revokingInvitationId, setRevokingInvitationId] = useState('');
  const [revocationReason, setRevocationReason] = useState('');

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${API}/api/v1/platform${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...init.headers
      }
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error?.message ?? payload?.error?.code ?? `Platform request failed (${response.status})`);
    }
    return payload;
  }, [token]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(tenantOffset) });
    if (tenantStatus) params.set('status', tenantStatus);
    if (tenantSearch) params.set('q', tenantSearch);
    try {
      const [tenantResponse, planResponse] = await Promise.all([
        request(`/tenants?${params.toString()}`),
        request('/plans')
      ]);
      if (!Array.isArray(tenantResponse.data) || !Array.isArray(planResponse.data)
        || !Number.isInteger(tenantResponse.pagination?.total)) {
        throw new Error('Platform data response is invalid');
      }
      if (tenantOffset > 0 && tenantOffset >= tenantResponse.pagination.total) {
        setTenantOffset(tenantResponse.pagination.total === 0
          ? 0
          : Math.floor((tenantResponse.pagination.total - 1) / PAGE_SIZE) * PAGE_SIZE);
        return;
      }
      setTenants(tenantResponse.data);
      setTotalTenants(tenantResponse.pagination.total);
      setPlans(planResponse.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load platform data');
    } finally {
      setLoading(false);
    }
  }, [request, tenantOffset, tenantSearch, tenantStatus]);

  useEffect(() => { void load(); }, [load]);

  function applyTenantFilters(event: FormEvent) {
    event.preventDefault();
    setTenantOffset(0);
    setTenantSearch(tenantSearchDraft.trim());
    setTenantStatus(tenantStatusDraft);
  }

  function clearTenantFilters() {
    setTenantSearchDraft('');
    setTenantStatusDraft('');
    setTenantSearch('');
    setTenantStatus('');
    setTenantOffset(0);
  }

  function openProvisionDialog() {
    setError('');
    setTenantForm(initialTenantForm);
    setDialog('provision');
  }

  function openPlanDialog() {
    setError('');
    setPlanForm(initialPlanForm);
    setDialog('create-plan');
  }

  function openManageDialog(tenant: Tenant) {
    setError('');
    setSelectedTenant(tenant);
    setLifecycleReason('');
    setAssignmentReason('');
    setSelectedPlanCode('');
    setDialog('manage-tenant');
  }

  async function openDetailsDialog(tenant: Tenant) {
    setError('');
    setSelectedTenant(tenant);
    setTenantDetails(null);
    setDetailsLoading(true);
    setRevokingInvitationId('');
    setDialog('tenant-details');
    try {
      const [members, invitations, events] = await Promise.all([
        request(`/tenants/${tenant.id}/members`),
        request(`/tenants/${tenant.id}/invitations`),
        request(`/tenants/${tenant.id}/audit-events`)
      ]);
      if (!Array.isArray(members.data) || !Array.isArray(invitations.data) || !Array.isArray(events.data)) {
        throw new Error('Tenant details response is invalid');
      }
      setTenantDetails({ members: members.data, invitations: invitations.data, events: events.data });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load tenant details');
    } finally {
      setDetailsLoading(false);
    }
  }

  function openInviteDialog(tenant: Tenant) {
    setError('');
    setSelectedTenant(tenant);
    setInviteForm({ email: '', displayName: '', expiresInHours: '72', reason: '' });
    setInviteToken('');
    setDialog('invite-admin');
  }

  async function provision(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/tenants', {
        method: 'POST',
        body: JSON.stringify({ ...tenantForm, planCode: tenantForm.planCode || undefined })
      });
      setTenantForm(initialTenantForm);
      setDialog(null);
      setTenantOffset(0);
      setMessage('Tenant created in PENDING status. No payment or regulated operation was activated.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Tenant provisioning failed');
    } finally {
      setBusy(false);
    }
  }

  async function createPlan(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const limits = parseNumberMap(planForm.limitsJson, 'Limits');
      const entitlements = parseBooleanMap(planForm.entitlementsJson, 'Entitlements');
      await request('/plans', {
        method: 'POST',
        body: JSON.stringify({
          planCode: planForm.planCode,
          name: planForm.name,
          description: planForm.description || undefined,
          amountMinor: Number(planForm.amountMinor),
          currency: planForm.currency,
          billingInterval: planForm.billingInterval,
          limits,
          entitlements,
          reason: planForm.reason
        })
      });
      setPlanForm(initialPlanForm);
      setDialog(null);
      setMessage('Subscription plan created. Payment collection remains disabled.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Plan creation failed');
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(status: 'ACTIVE' | 'SUSPENDED' | 'CLOSED') {
    if (!selectedTenant) return;
    const reason = lifecycleReason.trim();
    if (reason.length < 8) {
      setError('Enter a lifecycle reason of at least 8 characters.');
      return;
    }
    const action = status === 'CLOSED' ? 'Permanently close' : status === 'SUSPENDED' ? 'Suspend' : 'Activate';
    const warning = status === 'CLOSED' ? ' Closed tenants cannot be reopened.' : status === 'SUSPENDED' ? ' Organisation access will be blocked.' : '';
    if (!window.confirm(`${action} ${selectedTenant.display_name}?${warning}`)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/tenants/${selectedTenant.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason })
      });
      const updatedTenant = { ...selectedTenant, status };
      setSelectedTenant(updatedTenant);
      setTenants((current) => current.map((tenant) => tenant.id === updatedTenant.id ? updatedTenant : tenant));
      setLifecycleReason('');
      setMessage(`${updatedTenant.display_name} status changed to ${status}.`);
      await load();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'Status change failed');
    } finally {
      setBusy(false);
    }
  }

  async function assignPlan(event: FormEvent) {
    event.preventDefault();
    if (!selectedTenant || !selectedPlanCode) return;
    const reason = assignmentReason.trim();
    if (reason.length < 8) {
      setError('Enter a plan-assignment reason of at least 8 characters.');
      return;
    }
    const hasLiveSubscription = ['trial', 'active', 'past_due'].includes(selectedTenant.subscription_status ?? '');
    if (hasLiveSubscription && !window.confirm(`Replace ${selectedTenant.display_name}'s current subscription? The existing subscription will be cancelled.`)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await request(`/tenants/${selectedTenant.id}/subscription`, {
        method: 'POST',
        body: JSON.stringify({ planCode: selectedPlanCode, status: 'trial', reason })
      });
      setSelectedTenant((current) => current ? {
        ...current,
        plan_code: result.data.planCode,
        plan_name: result.data.planName,
        subscription_status: result.data.status
      } : current);
      setAssignmentReason('');
      setSelectedPlanCode('');
      setMessage(`Plan ${selectedPlanCode} assigned to ${selectedTenant.display_name} in trial status.`);
      await load();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'Subscription assignment failed');
    } finally {
      setBusy(false);
    }
  }

  function beginPlanEdit(plan: Plan) {
    setEditingPlan(plan);
    setPlanEditForm({
      name: plan.name,
      description: plan.description ?? '',
      amountMinor: String(plan.amount_minor),
      limitsJson: JSON.stringify(plan.limits ?? {}, null, 2),
      entitlementsJson: JSON.stringify(plan.entitlements ?? {}, null, 2),
      active: plan.active,
      reason: ''
    });
    setDialog('edit-plan');
  }

  async function updatePlan(event: FormEvent) {
    event.preventDefault();
    if (!editingPlan || !planEditForm) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (editingPlan.active && !planEditForm.active
        && !window.confirm(`Deactivate ${editingPlan.name}? Existing tenant subscriptions will not be cancelled.`)) return;
      const limits = parseNumberMap(planEditForm.limitsJson, 'Limits');
      const entitlements = parseBooleanMap(planEditForm.entitlementsJson, 'Entitlements');
      await request(`/plans/${editingPlan.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: planEditForm.name,
          description: planEditForm.description,
          amountMinor: Number(planEditForm.amountMinor),
          limits,
          entitlements,
          active: planEditForm.active,
          reason: planEditForm.reason
        })
      });
      setDialog(null);
      setEditingPlan(null);
      setPlanEditForm(null);
      setMessage('Subscription plan updated and audited.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Plan update failed');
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
    try {
      const result = await request(`/tenants/${selectedTenant.id}/admin-invitations`, {
        method: 'POST',
        body: JSON.stringify({
          email: inviteForm.email,
          displayName: inviteForm.displayName,
          expiresInHours: Number(inviteForm.expiresInHours),
          reason: inviteForm.reason
        })
      });
      setInviteToken(result.data.invitationToken);
      setMessage('One-time administrator invitation created. Deliver the link through an approved channel.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Administrator invitation failed');
    } finally {
      setBusy(false);
    }
  }

  async function revokeInvitation(invitationId: string) {
    if (!selectedTenant || revocationReason.trim().length < 8) {
      setError('Enter a revocation reason of at least 8 characters.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await request(`/tenants/${selectedTenant.id}/admin-invitations/${invitationId}/revoke`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: revocationReason.trim() })
      });
      setRevokingInvitationId('');
      setRevocationReason('');
      setMessage('Pending invitation revoked.');
      const invitations = await request(`/tenants/${selectedTenant.id}/invitations`);
      setTenantDetails((current) => current ? { ...current, invitations: invitations.data } : current);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Invitation revocation failed');
    } finally {
      setBusy(false);
    }
  }

  async function copyInvitationLink() {
    const url = `${window.location.origin}/accept-invitation#${inviteToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Invitation link copied. Deliver it using your approved channel.');
    } catch {
      setError('Clipboard access is unavailable. Select and copy the invitation link manually.');
    }
  }

  const activePlans = plans.filter((plan) => plan.active);
  const firstResult = totalTenants === 0 ? 0 : tenantOffset + 1;
  const lastResult = totalTenants === 0 ? 0 : tenantOffset + tenants.length;
  const inviteUrl = inviteToken ? `${window.location.origin}/accept-invitation#${inviteToken}` : '';

  return <div className="platform-admin-workspace">
    <section className="panel platform-admin-summary">
      <div className="platform-admin-title">
        <div><span className="eyebrow">PLATFORM WORKSPACE</span><h2>Platform administration</h2><p>Tenant lifecycle, administrator onboarding and subscription catalogue</p></div>
        <span className="tag">SUPER ADMIN</span>
      </div>
      <div className="platform-admin-stats">
        <div><strong>{loading ? '…' : totalTenants}</strong><span>Tenants matching filter</span></div>
        <div><strong>{loading ? '…' : tenants.filter((tenant) => tenant.status === 'ACTIVE').length}</strong><span>Active on this page</span></div>
        <div><strong>{loading ? '…' : tenants.filter((tenant) => tenant.status === 'PENDING').length}</strong><span>Pending on this page</span></div>
        <div><strong>{loading ? '…' : activePlans.length}</strong><span>Active plans</span></div>
      </div>
      {error && <p className="platform-alert platform-alert-error" role="alert">{error}</p>}
      {message && <p className="platform-alert platform-alert-success" role="status">{message}</p>}
    </section>

    <section className="panel platform-admin-section">
      <div className="platform-section-heading">
        <div><h2>Tenant directory</h2><p>Search tenants, inspect access, issue administrator invitations and manage lifecycle.</p></div>
        <div className="platform-toolbar-actions">
          <button type="button" className="platform-button platform-button-secondary" disabled={busy || loading} onClick={() => void load()}>Refresh</button>
          <button type="button" className="platform-button" disabled={busy} onClick={openProvisionDialog}>Add tenant</button>
        </div>
      </div>
      <form className="platform-filters" onSubmit={applyTenantFilters}>
        <label>Search tenants<input value={tenantSearchDraft} maxLength={120} placeholder="Legal or display name" onChange={(event) => setTenantSearchDraft(event.target.value)} /></label>
        <label>Status<select value={tenantStatusDraft} onChange={(event) => setTenantStatusDraft(event.target.value)}><option value="">All statuses</option><option value="PENDING">Pending</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="CLOSED">Closed</option></select></label>
        <button type="submit" className="platform-button" disabled={busy}>Apply filters</button>
        <button type="button" className="platform-button platform-button-secondary" disabled={busy || (!tenantSearchDraft && !tenantStatusDraft && !tenantSearch && !tenantStatus)} onClick={clearTenantFilters}>Clear</button>
      </form>

      <div className="platform-table-wrap">
        <table className="platform-table">
          <thead><tr><th>Tenant</th><th>Type</th><th>Status</th><th>Subscription</th><th className="platform-actions-column">Actions</th></tr></thead>
          <tbody>
            {tenants.map((tenant) => <tr key={tenant.id}>
              <td><strong>{tenant.display_name}</strong><small>{tenant.legal_name}</small></td>
              <td>{humanise(tenant.organisation_type)}</td>
              <td><span className={`platform-status platform-status-${tenant.status.toLowerCase()}`}>{humanise(tenant.status)}</span></td>
              <td>{tenant.plan_name ?? 'Unassigned'}<small>{tenant.subscription_status ? humanise(tenant.subscription_status) : 'No subscription'}</small></td>
              <td><div className="platform-row-actions">
                <button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => void openDetailsDialog(tenant)}>Details</button>
                <button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => openManageDialog(tenant)}>Manage</button>
                {tenant.status !== 'CLOSED' && <button type="button" className="platform-button platform-button-quiet" disabled={busy} onClick={() => openInviteDialog(tenant)}>Invite admin</button>}
              </div></td>
            </tr>)}
            {!loading && tenants.length === 0 && <tr><td className="platform-empty" colSpan={5}>{tenantSearch || tenantStatus ? 'No tenants match the current filters.' : 'No tenants found.'}</td></tr>}
            {loading && tenants.length === 0 && <tr><td className="platform-empty" colSpan={5}>Loading tenants…</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="platform-pagination">
        <span>{loading ? 'Loading…' : `Showing ${firstResult}–${lastResult} of ${totalTenants}`}</span>
        <div><button type="button" className="platform-button platform-button-secondary" disabled={busy || loading || tenantOffset === 0} onClick={() => setTenantOffset((offset) => Math.max(0, offset - PAGE_SIZE))}>Previous</button><button type="button" className="platform-button platform-button-secondary" disabled={busy || loading || lastResult >= totalTenants} onClick={() => setTenantOffset((offset) => offset + PAGE_SIZE)}>Next</button></div>
      </div>
    </section>

    <section className="panel platform-admin-section">
      <div className="platform-section-heading">
        <div><h2>Subscription plans</h2><p>Commercial catalogue only; this phase does not collect payments.</p></div>
        <button type="button" className="platform-button" disabled={busy || loading} onClick={openPlanDialog}>Create plan</button>
      </div>
      <div className="platform-table-wrap">
        <table className="platform-table platform-plan-table">
          <thead><tr><th>Plan</th><th>Price</th><th>Availability</th><th>Limits and entitlements</th><th>Actions</th></tr></thead>
          <tbody>
            {plans.map((plan) => <tr key={plan.id}>
              <td><strong>{plan.name}</strong><small>{plan.plan_code}</small>{plan.description && <small>{plan.description}</small>}</td>
              <td>{formatAmount(plan)}<small>{humanise(plan.billing_interval)}</small></td>
              <td><span className={`platform-status ${plan.active ? 'platform-status-active' : 'platform-status-inactive'}`}>{plan.active ? 'Active' : 'Inactive'}</span></td>
              <td className="platform-json-summary"><small>Limits: {JSON.stringify(plan.limits ?? {})}</small><small>Entitlements: {JSON.stringify(plan.entitlements ?? {})}</small></td>
              <td><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => beginPlanEdit(plan)}>Edit plan</button></td>
            </tr>)}
            {!loading && plans.length === 0 && <tr><td className="platform-empty" colSpan={5}>No subscription plans exist yet. Create one to enable plan assignment.</td></tr>}
            {loading && plans.length === 0 && <tr><td className="platform-empty" colSpan={5}>Loading plans…</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    <PlatformAdminAdvancedControls token={token} tenants={tenants} plans={plans} />

    <p className="platform-safety-note">Safety boundary: tenant activation is not an excise licence approval. Supported limits are enforced by the database across API write paths; supported portal entitlements gate their tenant APIs. Plan entitlements cannot override outlet licence validation. Invoices and external-transfer evidence are manual records only; no payment is initiated and no automatic suspension for non-payment occurs. Support notes are platform-internal; tenant impersonation is unavailable.</p>

    <Modal open={dialog === 'provision'} title="Add tenant" error={error} onClose={() => setDialog(null)}>
      <p className="platform-modal-intro">New tenants start pending. Create the tenant first, then invite its administrator using the tenant directory action.</p>
      <form className="platform-form-grid" onSubmit={(event) => void provision(event)}>
        <label>Legal name<input required minLength={2} maxLength={200} value={tenantForm.legalName} onChange={(event) => setTenantForm((current) => ({ ...current, legalName: event.target.value }))} /></label>
        <label>Display name<input required minLength={2} maxLength={160} value={tenantForm.displayName} onChange={(event) => setTenantForm((current) => ({ ...current, displayName: event.target.value }))} /></label>
        <label>Organisation type<select value={tenantForm.organisationType} onChange={(event) => setTenantForm((current) => ({ ...current, organisationType: event.target.value }))}><option value="RETAILER">Retailer</option><option value="BAR_OPERATOR">Bar operator</option><option value="BRAND">Brand</option><option value="DISTRIBUTOR">Distributor</option></select></label>
        <label>Country code<input required pattern="[A-Za-z]{2}" title="Enter a two-letter country code" maxLength={2} value={tenantForm.countryCode} onChange={(event) => setTenantForm((current) => ({ ...current, countryCode: event.target.value.toUpperCase() }))} /></label>
        <label>Initial plan<select value={tenantForm.planCode} disabled={busy || loading || activePlans.length === 0} onChange={(event) => setTenantForm((current) => ({ ...current, planCode: event.target.value }))}><option value="">No plan yet</option>{activePlans.map((plan) => <option key={plan.id} value={plan.plan_code}>{plan.name} ({plan.plan_code})</option>)}</select>{activePlans.length === 0 && <small>Create or activate a plan before assigning one here.</small>}</label>
        <label className="platform-field-wide">Provisioning reason<input required minLength={8} maxLength={500} value={tenantForm.reason} onChange={(event) => setTenantForm((current) => ({ ...current, reason: event.target.value }))} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="platform-button" disabled={busy || loading}>Provision pending tenant</button></div>
      </form>
    </Modal>

    <Modal open={dialog === 'create-plan'} title="Create subscription plan" error={error} onClose={() => setDialog(null)}>
      <p className="platform-modal-intro">Only the documented limit and entitlement keys are accepted. Limits are enforced on the API write paths; no payment is collected.</p>
      <form className="platform-form-grid" onSubmit={(event) => void createPlan(event)}>
        <label>Plan code<input required pattern="[-A-Z0-9_]{2,40}" title="Use 2–40 uppercase letters, numbers, underscores, or hyphens" value={planForm.planCode} onChange={(event) => setPlanForm((current) => ({ ...current, planCode: event.target.value.toUpperCase() }))} /></label>
        <label>Plan name<input required minLength={2} maxLength={100} value={planForm.name} onChange={(event) => setPlanForm((current) => ({ ...current, name: event.target.value }))} /></label>
        <label className="platform-field-wide">Description<input maxLength={500} value={planForm.description} onChange={(event) => setPlanForm((current) => ({ ...current, description: event.target.value }))} /></label>
        <label>Currency code<input required pattern="[A-Za-z]{3}" title="Enter a three-letter ISO currency code" maxLength={3} value={planForm.currency} onChange={(event) => setPlanForm((current) => ({ ...current, currency: event.target.value.toUpperCase() }))} /></label>
        <label>Amount (minor currency units)<input required type="number" min="0" max="1000000000" step="1" value={planForm.amountMinor} onChange={(event) => setPlanForm((current) => ({ ...current, amountMinor: event.target.value }))} /></label>
        <label>Billing interval<select value={planForm.billingInterval} onChange={(event) => setPlanForm((current) => ({ ...current, billingInterval: event.target.value }))}><option value="MONTHLY">Monthly</option><option value="YEARLY">Yearly</option><option value="ONE_TIME">One-time</option></select></label>
        <label>Limits (JSON)<small>Enforced keys: outlets, members, products, product_variants. Omitted keys are unlimited.</small><textarea required rows={5} value={planForm.limitsJson} onChange={(event) => setPlanForm((current) => ({ ...current, limitsJson: event.target.value }))} /></label>
        <label>Entitlements (JSON)<small>Enforced keys: brand_portal, distributor_portal, trade_portal. Explicit false blocks the tenant API; omitted keys preserve access.</small><textarea required rows={5} value={planForm.entitlementsJson} onChange={(event) => setPlanForm((current) => ({ ...current, entitlementsJson: event.target.value }))} /></label>
        <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={planForm.reason} onChange={(event) => setPlanForm((current) => ({ ...current, reason: event.target.value }))} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="platform-button" disabled={busy}>Create plan</button></div>
      </form>
    </Modal>

    <Modal open={dialog === 'edit-plan'} title={editingPlan ? `Edit ${editingPlan.name}` : 'Edit plan'} error={error} onClose={() => setDialog(null)}>
      {planEditForm && <form className="platform-form-grid" onSubmit={(event) => void updatePlan(event)}>
        <label>Plan name<input required minLength={2} maxLength={100} value={planEditForm.name} onChange={(event) => setPlanEditForm((current) => current && ({ ...current, name: event.target.value }))} /></label>
        <label>Description<input maxLength={500} value={planEditForm.description} onChange={(event) => setPlanEditForm((current) => current && ({ ...current, description: event.target.value }))} /></label>
        <label>Amount (minor units)<input required type="number" min="0" max="1000000000" step="1" value={planEditForm.amountMinor} onChange={(event) => setPlanEditForm((current) => current && ({ ...current, amountMinor: event.target.value }))} /></label>
        <label className="platform-check"><input type="checkbox" checked={planEditForm.active} onChange={(event) => setPlanEditForm((current) => current && ({ ...current, active: event.target.checked }))} /> Available for new assignments</label>
        <label>Limits (JSON)<small>Enforced keys: outlets, members, products, product_variants. Omitted keys are unlimited.</small><textarea required rows={5} value={planEditForm.limitsJson} onChange={(event) => setPlanEditForm((current) => current && ({ ...current, limitsJson: event.target.value }))} /></label>
        <label>Entitlements (JSON)<small>Enforced keys: brand_portal, distributor_portal, trade_portal. Explicit false blocks the tenant API; omitted keys preserve access.</small><textarea required rows={5} value={planEditForm.entitlementsJson} onChange={(event) => setPlanEditForm((current) => current && ({ ...current, entitlementsJson: event.target.value }))} /></label>
        <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={planEditForm.reason} onChange={(event) => setPlanEditForm((current) => current && ({ ...current, reason: event.target.value }))} /></label>
        <small className="platform-field-wide">Plan code, currency and billing interval are fixed after creation.</small>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="platform-button" disabled={busy}>Save plan</button></div>
      </form>}
    </Modal>

    <Modal open={dialog === 'manage-tenant'} title={selectedTenant ? `Manage ${selectedTenant.display_name}` : 'Manage tenant'} error={error} onClose={() => setDialog(null)}>
      {selectedTenant && <>
        <div className="platform-tenant-summary">
          <span className={`platform-status platform-status-${selectedTenant.status.toLowerCase()}`}>{humanise(selectedTenant.status)}</span>
          <span>{humanise(selectedTenant.organisation_type)}</span><span>{selectedTenant.legal_name}</span>
        </div>
        <section className="platform-modal-section">
          <h3>Tenant lifecycle</h3>
          {selectedTenant.status === 'CLOSED' ? <p>This tenant is closed. Closed tenants cannot be reopened.</p> : <>
            <label className="platform-field">Reason for lifecycle change<input required minLength={8} maxLength={500} value={lifecycleReason} onChange={(event) => setLifecycleReason(event.target.value)} /></label>
            <div className="platform-modal-actions platform-left-actions">
              {selectedTenant.status !== 'ACTIVE' && <button type="button" className="platform-button" disabled={busy} onClick={() => void changeStatus('ACTIVE')}>{selectedTenant.status === 'SUSPENDED' ? 'Reactivate tenant' : 'Activate tenant'}</button>}
              {selectedTenant.status === 'ACTIVE' && <button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => void changeStatus('SUSPENDED')}>Suspend tenant</button>}
              <button type="button" className="platform-button platform-button-danger" disabled={busy} onClick={() => void changeStatus('CLOSED')}>Close tenant</button>
            </div>
          </>}
        </section>
        <section className="platform-modal-section">
          <h3>Subscription assignment</h3>
          <p>Current plan: <strong>{selectedTenant.plan_name ?? 'Unassigned'}</strong> · {selectedTenant.subscription_status ? humanise(selectedTenant.subscription_status) : 'No subscription'}</p>
          {activePlans.length === 0 ? <p>Create or activate a plan before assigning it.</p> : <form className="platform-form-grid" onSubmit={(event) => void assignPlan(event)}>
            <label>Active plan<select required value={selectedPlanCode} onChange={(event) => setSelectedPlanCode(event.target.value)}><option value="">Select a plan</option>{activePlans.map((plan) => <option key={plan.id} value={plan.plan_code}>{plan.name} ({plan.plan_code})</option>)}</select></label>
            <label>Assignment reason<input required minLength={8} maxLength={500} value={assignmentReason} onChange={(event) => setAssignmentReason(event.target.value)} /></label>
            <div className="platform-modal-actions"><button className="platform-button" disabled={busy || !selectedPlanCode}>Assign as trial</button></div>
          </form>}
          <small>Replacing an existing trial/active/past-due subscription cancels it. This does not collect payment.</small>
        </section>
      </>}
    </Modal>

    <Modal open={dialog === 'invite-admin'} title={selectedTenant ? `Invite ${tenantAdminRole[selectedTenant.organisation_type] ?? 'tenant administrator'}` : 'Invite tenant administrator'} error={error} onClose={() => setDialog(null)}>
      {selectedTenant && <>
        <p className="platform-modal-intro">Tenant: <strong>{selectedTenant.display_name}</strong>. The invite grants the organisation-type administrator role. No email is sent by this application.</p>
        {inviteToken ? <div className="platform-invite-result">
          <strong>One-time invitation link</strong>
          <p>Copy and deliver this link using your approved channel. The token is shown only once and expires in {inviteForm.expiresInHours} hours.</p>
          <textarea readOnly rows={3} value={inviteUrl} onFocus={(event) => event.currentTarget.select()} aria-label="One-time invitation link" />
          <button type="button" className="platform-button" onClick={() => void copyInvitationLink()}>Copy invitation link</button>
          <small>Existing users must enter their current password on the acceptance page. New users create a password of at least 12 characters.</small>
        </div> : <form className="platform-form-grid" onSubmit={(event) => void createAdminInvitation(event)}>
          <label>Administrator name<input required minLength={2} maxLength={100} value={inviteForm.displayName} onChange={(event) => setInviteForm((current) => ({ ...current, displayName: event.target.value }))} /></label>
          <label>Administrator email<input required type="email" maxLength={254} value={inviteForm.email} onChange={(event) => setInviteForm((current) => ({ ...current, email: event.target.value }))} /></label>
          <label>Expires in hours<input required type="number" min="1" max="168" step="1" value={inviteForm.expiresInHours} onChange={(event) => setInviteForm((current) => ({ ...current, expiresInHours: event.target.value }))} /></label>
          <label className="platform-field-wide">Invitation reason<input required minLength={8} maxLength={500} value={inviteForm.reason} onChange={(event) => setInviteForm((current) => ({ ...current, reason: event.target.value }))} /></label>
          <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setDialog(null)}>Cancel</button><button className="platform-button" disabled={busy}>Create one-time invitation</button></div>
        </form>}
      </>}
    </Modal>

    <Modal open={dialog === 'tenant-details'} title={selectedTenant ? selectedTenant.display_name : 'Tenant details'} error={error} onClose={() => setDialog(null)}>
      {selectedTenant && (detailsLoading ? <p>Loading tenant details…</p> : tenantDetails && <>
        <div className="platform-tenant-summary">
          <span className={`platform-status platform-status-${selectedTenant.status.toLowerCase()}`}>{humanise(selectedTenant.status)}</span>
          <span>{humanise(selectedTenant.organisation_type)}</span><span>{selectedTenant.legal_name}</span><span>{selectedTenant.country_code}</span>
        </div>
        <section className="platform-modal-section">
          <h3>Members ({tenantDetails.members.length})</h3>
          <div className="platform-table-wrap"><table className="platform-table platform-detail-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Account / membership</th></tr></thead><tbody>
            {tenantDetails.members.map((member) => <tr key={member.id}><td>{member.display_name}</td><td>{member.email}</td><td>{humanise(member.role_code)}</td><td>{humanise(member.account_status)} / {humanise(member.membership_status)}</td></tr>)}
            {tenantDetails.members.length === 0 && <tr><td colSpan={4}>No tenant members have joined.</td></tr>}
          </tbody></table></div>
        </section>
        <section className="platform-modal-section">
          <h3>Administrator invitations ({tenantDetails.invitations.length})</h3>
          <div className="platform-table-wrap"><table className="platform-table platform-detail-table"><thead><tr><th>Invitee</th><th>Role</th><th>Status</th><th>Expires</th><th>Action</th></tr></thead><tbody>
            {tenantDetails.invitations.map((invitation) => <tr key={invitation.id}>
              <td>{invitation.display_name}<small>{invitation.email}</small></td><td>{humanise(invitation.role_code)}</td><td>{humanise(invitation.status)}</td><td>{formatDate(invitation.expires_at)}</td>
              <td>{invitation.status === 'PENDING' ? <button type="button" className="platform-button platform-button-danger" disabled={busy} onClick={() => { setRevokingInvitationId(invitation.id); setRevocationReason(''); }}>Revoke</button> : '—'}</td>
            </tr>)}
            {tenantDetails.invitations.length === 0 && <tr><td colSpan={5}>No invitations have been issued.</td></tr>}
          </tbody></table></div>
          {revokingInvitationId && <form className="platform-revoke-form" onSubmit={(event) => { event.preventDefault(); void revokeInvitation(revokingInvitationId); }}>
            <label>Revocation reason<input required minLength={8} maxLength={500} value={revocationReason} onChange={(event) => setRevocationReason(event.target.value)} /></label>
            <button type="submit" className="platform-button platform-button-danger" disabled={busy}>Confirm revocation</button>
            <button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setRevokingInvitationId('')}>Cancel</button>
          </form>}
        </section>
        <section className="platform-modal-section">
          <h3>Recent platform audit events</h3>
          <div className="platform-audit-list">
            {tenantDetails.events.map((event) => <article key={event.id}>
              <div><strong>{humanise(event.event_type)}</strong><time>{formatDate(event.occurred_at)}</time></div>
              {event.reason && <p>{event.reason}</p>}
              <small>{event.entity_type}{event.entity_id ? ` · ${event.entity_id}` : ''}</small>
            </article>)}
            {tenantDetails.events.length === 0 && <p>No platform audit events are recorded for this tenant.</p>}
          </div>
        </section>
      </>)}
    </Modal>
  </div>;
}

function Modal({ open, title, error, onClose, children }: { open: boolean; title: string; error?: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return <dialog ref={dialog} className="platform-dialog" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="platform-dialog-content">
      <header><h2 id={titleId}>{title}</h2><button type="button" className="platform-dialog-close" aria-label="Close dialog" onClick={onClose}>×</button></header>
      {error && <p className="platform-alert platform-alert-error" role="alert">{error}</p>}
      {children}
    </div>
  </dialog>;
}

function parseNumberMap(json: string, label: string): Record<string, number> {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error(`${label} must be valid JSON.`);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object of non-negative integers.`);
  }
  const result: Record<string, number> = {};
  for (const [key, count] of Object.entries(value)) {
    if (!key.trim() || typeof count !== 'number' || !Number.isInteger(count) || count < 0) {
      throw new Error(`${label} values must be non-negative integers with non-empty keys.`);
    }
    if (!['outlets', 'members', 'products', 'product_variants'].includes(key)) {
      throw new Error(`${label} supports only: outlets, members, products, product_variants.`);
    }
    result[key] = count;
  }
  return result;
}

function parseBooleanMap(json: string, label: string): Record<string, boolean> {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error(`${label} must be valid JSON.`);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object of boolean values.`);
  }
  const result: Record<string, boolean> = {};
  for (const [key, enabled] of Object.entries(value)) {
    if (!key.trim() || typeof enabled !== 'boolean') {
      throw new Error(`${label} values must be booleans with non-empty keys.`);
    }
    if (!['brand_portal', 'distributor_portal', 'trade_portal'].includes(key)) {
      throw new Error(`${label} supports only: brand_portal, distributor_portal, trade_portal.`);
    }
    result[key] = enabled;
  }
  return result;
}

function formatAmount(plan: Plan): string {
  const currency = plan.currency.trim().toUpperCase();
  const formatter = new Intl.NumberFormat(undefined, { style: 'currency', currency });
  const minorUnitDigits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(Number(plan.amount_minor) / (10 ** minorUnitDigits));
}

function humanise(value: string): string {
  return value.toLowerCase().split('_').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}
