import { FormEvent, ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

type Tenant = { id: string; display_name: string; organisation_type: string };
type Member = {
  id: string;
  email: string;
  display_name: string;
  role_code: string;
  membership_status: string;
  account_status: string;
  outlet_ids: string[];
};
type Outlet = { id: string; outlet_code: string; name: string; status: string };
type Subscription = {
  id: string;
  plan_code: string;
  plan_name: string;
  status: string;
  starts_at: string;
  ends_at: string | null;
  trial_ends_at: string | null;
};
type Invoice = {
  id: string;
  invoice_no: string;
  amount_minor: number | string | null;
  currency: string;
  status: string;
  due_at: string | null;
  description: string | null;
  accepted_amount_minor: number | string;
};
type Evidence = {
  id: string;
  organisation_name: string;
  invoice_no: string;
  amount_minor: number | string;
  currency: string;
  external_reference: string;
  evidence_note: string;
  status: string;
};
type SupportCase = {
  id: string;
  organisation_id: string;
  organisation_name: string;
  case_number: string;
  subject: string;
  description: string;
  priority: string;
  status: string;
  note_count: number;
};
type Plan = { plan_code: string; amount_minor: number | string; currency: string };
type MemberEdit = { roleCode: string; status: string; reason: string };
type Note = { id: string; actor_name: string; note: string; created_at: string };
type AuditedAction =
  | { kind: 'invoice'; id: string; status: 'ISSUED' | 'VOID' }
  | { kind: 'evidence'; id: string; decision: 'ACCEPTED' | 'REJECTED' };

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
const tenantRoles: Record<string, string[]> = {
  RETAILER: ['RETAIL_OWNER', 'RETAIL_MANAGER', 'CASHIER', 'OUTLET_MANAGER', 'AUDITOR'],
  BAR_OPERATOR: ['BAR_OWNER', 'BAR_MANAGER', 'BARTENDER', 'OUTLET_MANAGER', 'AUDITOR'],
  BRAND: ['BRAND_ADMIN', 'BRAND_ANALYST', 'AUDITOR'],
  DISTRIBUTOR: ['DISTRIBUTOR_ADMIN', 'SALES_REP', 'AUDITOR']
};
const subscriptionStatuses = ['trial', 'active', 'past_due', 'cancelled', 'expired'];
const caseStatuses = ['OPEN', 'IN_PROGRESS', 'WAITING_ON_TENANT', 'RESOLVED', 'CLOSED'];

export default function PlatformAdminAdvancedControls({
  token,
  tenants,
  plans
}: {
  token: string;
  tenants: Tenant[];
  plans: Plan[];
}) {
  const [tenantId, setTenantId] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [editingMember, setEditingMember] = useState('');
  const [memberEdit, setMemberEdit] = useState<MemberEdit | null>(null);
  const [outletEdit, setOutletEdit] = useState<{ userId: string; outletIds: string[]; reason: string } | null>(null);
  const [subscriptionEdit, setSubscriptionEdit] = useState<{ id: string; status: string; endsAt: string; trialEndsAt: string; reason: string } | null>(null);
  const [invoiceForm, setInvoiceForm] = useState({ subscriptionId: '', amountMinor: '', currency: '', dueAt: '', description: '', reason: '' });
  const [evidenceForm, setEvidenceForm] = useState<{ invoiceId: string; amountMinor: string; externalReference: string; evidenceNote: string; reason: string } | null>(null);
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);
  const [caseForm, setCaseForm] = useState({ organisationId: '', subject: '', description: '', priority: 'NORMAL', reason: '' });
  const [caseResolution, setCaseResolution] = useState<Record<string, { status: string; resolution: string; reason: string }>>({});
  const [editingCaseId, setEditingCaseId] = useState('');
  const [caseDialogOpen, setCaseDialogOpen] = useState(false);
  const [activeCase, setActiveCase] = useState('');
  const [notes, setNotes] = useState<Note[]>([]);
  const [noteForm, setNoteForm] = useState({ note: '', reason: '' });
  const [auditedAction, setAuditedAction] = useState<AuditedAction | null>(null);
  const [auditReason, setAuditReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const selectedTenant = useMemo(() => tenants.find((tenant) => tenant.id === tenantId) ?? null, [tenants, tenantId]);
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

  const loadTenant = useCallback(async () => {
    if (!tenantId) {
      setMembers([]);
      setOutlets([]);
      setSubscriptions([]);
      setInvoices([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [memberResult, outletResult, subscriptionResult, invoiceResult] = await Promise.all([
        request(`/tenants/${tenantId}/members`),
        request(`/tenants/${tenantId}/outlets`),
        request(`/tenants/${tenantId}/subscriptions`),
        request(`/tenants/${tenantId}/invoices`)
      ]);
      setMembers(memberResult.data);
      setOutlets(outletResult.data);
      setSubscriptions(subscriptionResult.data);
      setInvoices(invoiceResult.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load tenant controls');
    } finally {
      setLoading(false);
    }
  }, [request, tenantId]);

  const loadGlobal = useCallback(async () => {
    try {
      const [evidenceResult, caseResult] = await Promise.all([
        request('/payment-evidence?status=PENDING_REVIEW'),
        request('/support-cases')
      ]);
      setEvidence(evidenceResult.data);
      setCases(caseResult.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load platform billing and support queues');
    }
  }, [request]);

  useEffect(() => {
    if (!tenantId && tenants.length) setTenantId(tenants[0].id);
    if (tenantId && !tenants.some((tenant) => tenant.id === tenantId)) setTenantId(tenants[0]?.id ?? '');
    if (!tenants.some((tenant) => tenant.id === caseForm.organisationId)) {
      setCaseForm((current) => ({ ...current, organisationId: tenants[0]?.id ?? '' }));
    }
  }, [caseForm.organisationId, tenantId, tenants]);

  useEffect(() => { void loadTenant(); }, [loadTenant]);
  useEffect(() => { void loadGlobal(); }, [loadGlobal]);

  async function submitMember(event: FormEvent) {
    event.preventDefault();
    if (!selectedTenant || !memberEdit || !editingMember) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/tenants/${tenantId}/members/${editingMember}`, {
        method: 'PATCH',
        body: JSON.stringify(memberEdit)
      });
      setEditingMember('');
      setMemberEdit(null);
      setMessage('Tenant member role/status updated and audited.');
      await loadTenant();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Member update failed');
    } finally {
      setBusy(false);
    }
  }

  async function submitOutletAccess(event: FormEvent) {
    event.preventDefault();
    if (!outletEdit || !tenantId) return;
    setBusy(true);
    setError('');
    try {
      await request(`/tenants/${tenantId}/members/${outletEdit.userId}/outlets`, {
        method: 'PUT',
        body: JSON.stringify({ outletIds: outletEdit.outletIds, reason: outletEdit.reason })
      });
      setOutletEdit(null);
      setMessage('Outlet access replaced within this tenant and audited.');
      await loadTenant();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Outlet access update failed');
    } finally {
      setBusy(false);
    }
  }

  async function submitSubscription(event: FormEvent) {
    event.preventDefault();
    if (!subscriptionEdit || !tenantId) return;
    setBusy(true);
    setError('');
    try {
      await request(`/tenants/${tenantId}/subscriptions/${subscriptionEdit.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: subscriptionEdit.status,
          endsAt: subscriptionEdit.endsAt ? new Date(`${subscriptionEdit.endsAt}T23:59:59.000Z`).toISOString() : null,
          trialEndsAt: subscriptionEdit.trialEndsAt ? new Date(`${subscriptionEdit.trialEndsAt}T23:59:59.000Z`).toISOString() : null,
          reason: subscriptionEdit.reason
        })
      });
      setSubscriptionEdit(null);
      setMessage('Subscription status/end date updated. No payment or automatic tenant suspension occurred.');
      await loadTenant();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Subscription update failed');
    } finally {
      setBusy(false);
    }
  }

  async function createInvoice(event: FormEvent) {
    event.preventDefault();
    if (!tenantId) return;
    setBusy(true);
    setError('');
    try {
      await request(`/tenants/${tenantId}/invoices`, {
        method: 'POST',
        body: JSON.stringify({
          subscriptionId: invoiceForm.subscriptionId,
          amountMinor: Number(invoiceForm.amountMinor),
          currency: invoiceForm.currency || undefined,
          dueAt: invoiceForm.dueAt ? new Date(`${invoiceForm.dueAt}T00:00:00.000Z`).toISOString() : undefined,
          description: invoiceForm.description,
          reason: invoiceForm.reason
        })
      });
      setInvoiceForm({ subscriptionId: '', amountMinor: '', currency: '', dueAt: '', description: '', reason: '' });
      setInvoiceDialogOpen(false);
      setMessage('Draft invoice created. No payment was initiated.');
      await loadTenant();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Invoice creation failed');
    } finally {
      setBusy(false);
    }
  }

  function changeInvoice(invoiceId: string, status: 'ISSUED' | 'VOID') {
    setAuditReason('');
    setAuditedAction({ kind: 'invoice', id: invoiceId, status });
  }

  async function recordEvidence(event: FormEvent) {
    event.preventDefault();
    if (!evidenceForm) return;
    setBusy(true);
    setError('');
    try {
      await request(`/tenants/${tenantId}/invoices/${evidenceForm.invoiceId}/payment-evidence`, {
        method: 'POST',
        body: JSON.stringify({
          amountMinor: Number(evidenceForm.amountMinor),
          externalReference: evidenceForm.externalReference,
          evidenceNote: evidenceForm.evidenceNote,
          reason: evidenceForm.reason
        })
      });
      setEvidenceForm(null);
      setMessage('External transfer evidence submitted for manual review; the app did not initiate a payment.');
      await Promise.all([loadTenant(), loadGlobal()]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Payment evidence recording failed');
    } finally {
      setBusy(false);
    }
  }

  function reviewEvidence(evidenceId: string, decision: 'ACCEPTED' | 'REJECTED') {
    setAuditReason('');
    setAuditedAction({ kind: 'evidence', id: evidenceId, decision });
  }

  async function submitAuditedAction(event: FormEvent) {
    event.preventDefault();
    if (!auditedAction || auditReason.trim().length < 8) return;
    setBusy(true);
    setError('');
    try {
      if (auditedAction.kind === 'invoice') {
        await request(`/tenants/${tenantId}/invoices/${auditedAction.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: auditedAction.status, reason: auditReason.trim() })
        });
        setMessage(`Invoice ${auditedAction.status.toLowerCase()} and audited.`);
      } else {
        await request(`/payment-evidence/${auditedAction.id}/review`, {
          method: 'PATCH',
          body: JSON.stringify({ decision: auditedAction.decision, reason: auditReason.trim() })
        });
        setMessage(auditedAction.decision === 'ACCEPTED'
          ? 'Evidence accepted as an externally completed transfer; the app did not initiate payment.'
          : 'Payment evidence rejected and audited.');
      }
      setAuditedAction(null);
      setAuditReason('');
      await Promise.all([loadTenant(), loadGlobal()]);
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'Audited action failed');
    } finally {
      setBusy(false);
    }
  }

  async function createCase(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await request('/support-cases', {
        method: 'POST',
        body: JSON.stringify({
          organisationId: caseForm.organisationId,
          subject: caseForm.subject,
          description: caseForm.description,
          priority: caseForm.priority,
          reason: caseForm.reason
        })
      });
      setCaseForm({ organisationId: '', subject: '', description: '', priority: 'NORMAL', reason: '' });
      setCaseDialogOpen(false);
      setMessage('Internal platform support case opened; no tenant impersonation or external delivery was performed.');
      await loadGlobal();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Support case creation failed');
    } finally {
      setBusy(false);
    }
  }

  async function updateCase(caseId: string) {
    const edit = caseResolution[caseId];
    if (!edit) return;
    setBusy(true);
    setError('');
    try {
      await request(`/support-cases/${caseId}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...edit, resolution: edit.resolution || undefined })
      });
      setEditingCaseId('');
      setMessage('Support case updated and audited.');
      await loadGlobal();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Support case update failed');
    } finally {
      setBusy(false);
    }
  }

  async function openNotes(caseId: string) {
    setActiveCase(caseId);
    setError('');
    try {
      const result = await request(`/support-cases/${caseId}/notes`);
      setNotes(result.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Support notes could not be loaded');
    }
  }

  async function addNote(event: FormEvent) {
    event.preventDefault();
    if (!activeCase) return;
    setBusy(true);
    setError('');
    try {
      await request(`/support-cases/${activeCase}/notes`, { method: 'POST', body: JSON.stringify(noteForm) });
      setNoteForm({ note: '', reason: '' });
      setMessage('Internal-only support note added and audited.');
      await Promise.all([openNotes(activeCase), loadGlobal()]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Support note could not be added');
    } finally {
      setBusy(false);
    }
  }

  return <section className="platform-admin-advanced">
    <section className="panel platform-admin-section">
      <div className="platform-section-heading">
        <div><h2>Tenant access and subscription lifecycle</h2><p>Audited member permissions, outlet assignments, renewal dates, and plan quota enforcement.</p></div>
        <label>Tenant<select value={tenantId} onChange={(event) => setTenantId(event.target.value)} disabled={!tenants.length}>
          {tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.display_name}</option>)}
          {!tenants.length && <option value="">No tenants on this directory page</option>}
        </select></label>
      </div>
      {error && <p className="platform-alert platform-alert-error" role="alert">{error}</p>}
      {message && <p className="platform-alert platform-alert-success" role="status">{message}</p>}
      {!selectedTenant ? <p>Select a tenant from the directory above to manage its members, subscriptions, and invoices.</p> : <>
        <h3>Tenant members</h3>
        {loading ? <p>Loading tenant access…</p> : <div className="platform-table-wrap"><table className="platform-table platform-detail-table">
          <thead><tr><th>Member</th><th>Role / status</th><th>Outlet access</th><th>Actions</th></tr></thead>
          <tbody>{members.map((member) => <tr key={member.id}>
            <td><strong>{member.display_name}</strong><small>{member.email}</small><small>Account: {member.account_status}</small></td>
            <td>{humanise(member.role_code)}<small>{humanise(member.membership_status)}</small></td>
            <td>{member.outlet_ids.length} assigned outlet(s)</td>
            <td><div className="platform-row-actions">
              <button type="button" className="platform-button platform-button-secondary" onClick={() => {
                setEditingMember(member.id);
                setMemberEdit({ roleCode: member.role_code, status: member.membership_status, reason: '' });
                setOutletEdit(null);
              }} disabled={busy || member.membership_status === 'INVITED'}>Edit membership</button>
              <button type="button" className="platform-button platform-button-secondary" disabled={busy || member.membership_status !== 'ACTIVE'} onClick={() => {
                setEditingMember('');
                setMemberEdit(null);
                setOutletEdit({ userId: member.id, outletIds: member.outlet_ids, reason: '' });
              }}>Edit outlets</button>
            </div></td>
          </tr>)}
          {!members.length && <tr><td colSpan={4}>No joined tenant members.</td></tr>}</tbody>
        </table></div>}

        <h3>Subscription lifecycle</h3>
        <div className="platform-table-wrap"><table className="platform-table platform-detail-table">
          <thead><tr><th>Plan</th><th>Status</th><th>Dates</th><th>Action</th></tr></thead>
          <tbody>{subscriptions.map((subscription) => <tr key={subscription.id}>
            <td>{subscription.plan_name}<small>{subscription.plan_code}</small></td>
            <td>{humanise(subscription.status)}</td>
            <td>Starts {formatDate(subscription.starts_at)}<small>{subscription.ends_at ? `Ends ${formatDate(subscription.ends_at)}` : 'No end date'}</small></td>
            <td>
              <button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setSubscriptionEdit({
                id: subscription.id,
                status: subscription.status,
                endsAt: subscription.ends_at?.slice(0, 10) ?? '',
                trialEndsAt: subscription.trial_ends_at?.slice(0, 10) ?? '',
                reason: ''
              })}>Manage / renew</button>
            </td>
          </tr>)}
          {!subscriptions.length && <tr><td colSpan={4}>No subscription is assigned.</td></tr>}</tbody>
        </table></div>

        <h3>Manual invoices</h3>
        <p>Draft and issue invoices locally. Payment evidence means a transfer completed outside this app; no charge is initiated here.</p>
        <div className="platform-toolbar-actions platform-advanced-actions">
          <button type="button" className="platform-button" disabled={busy || !subscriptions.length} onClick={() => setInvoiceDialogOpen(true)}>Create draft invoice</button>
        </div>
        <div className="platform-table-wrap"><table className="platform-table platform-detail-table">
          <thead><tr><th>Invoice</th><th>Amount</th><th>Status</th><th>Due</th><th>Actions</th></tr></thead>
          <tbody>{invoices.map((invoice) => <tr key={invoice.id}>
            <td><strong>{invoice.invoice_no}</strong><small>{invoice.description}</small></td>
            <td>{formatMoney(invoice.amount_minor, invoice.currency)}<small>Accepted evidence: {formatMoney(invoice.accepted_amount_minor, invoice.currency)}</small></td>
            <td>{humanise(invoice.status)}</td>
            <td>{invoice.due_at ? formatDate(invoice.due_at) : '—'}</td>
            <td><div className="platform-row-actions">
              {invoice.status === 'draft' && <><button type="button" className="platform-button" disabled={busy} onClick={() => changeInvoice(invoice.id, 'ISSUED')}>Issue</button><button type="button" className="platform-button platform-button-danger" disabled={busy} onClick={() => changeInvoice(invoice.id, 'VOID')}>Void</button></>}
              {invoice.status === 'issued' && <button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setEvidenceForm({ invoiceId: invoice.id, amountMinor: '', externalReference: '', evidenceNote: '', reason: '' })}>Record external transfer evidence</button>}
            </div></td>
          </tr>)}
          {!invoices.length && <tr><td colSpan={5}>No invoices recorded.</td></tr>}</tbody>
        </table></div>
      </>}
    </section>

    <section className="panel platform-admin-section">
      <div className="platform-section-heading"><div><h2>Manual billing review</h2><p>Review evidence for transfers completed outside the application. This does not trigger or verify a bank transfer.</p></div></div>
      <div className="platform-table-wrap"><table className="platform-table platform-detail-table">
        <thead><tr><th>Tenant / invoice</th><th>Amount</th><th>External reference</th><th>Evidence note</th><th>Review</th></tr></thead>
        <tbody>{evidence.map((item) => <tr key={item.id}>
          <td>{item.organisation_name}<small>{item.invoice_no}</small></td>
          <td>{formatMoney(item.amount_minor, item.currency)}</td>
          <td>{item.external_reference}</td>
          <td>{item.evidence_note}</td>
          <td><div className="platform-row-actions"><button type="button" className="platform-button" disabled={busy} onClick={() => void reviewEvidence(item.id, 'ACCEPTED')}>Accept</button><button type="button" className="platform-button platform-button-danger" disabled={busy} onClick={() => void reviewEvidence(item.id, 'REJECTED')}>Reject</button></div></td>
        </tr>)}
        {!evidence.length && <tr><td colSpan={5}>No payment evidence is waiting for review.</td></tr>}</tbody>
      </table></div>
    </section>

    <section className="panel platform-admin-section">
      <div className="platform-section-heading"><div><h2>Internal support cases</h2><p>Platform-only notes and status tracking. No tenant impersonation or external message delivery.</p></div></div>
      <div className="platform-toolbar-actions platform-advanced-actions">
        <button type="button" className="platform-button" disabled={busy || !tenants.length} onClick={() => setCaseDialogOpen(true)}>Open internal case</button>
      </div>
      <div className="platform-table-wrap"><table className="platform-table platform-detail-table">
        <thead><tr><th>Case</th><th>Tenant</th><th>Priority / status</th><th>Resolution / notes</th><th>Update</th></tr></thead>
        <tbody>{cases.map((supportCase) => {
          return <tr key={supportCase.id}>
            <td><strong>{supportCase.case_number}</strong><small>{supportCase.subject}</small><small>{supportCase.description}</small></td>
            <td>{supportCase.organisation_name}</td>
            <td>{humanise(supportCase.priority)}<small>{humanise(supportCase.status)}</small></td>
            <td>{supportCase.note_count} internal note(s)</td>
            <td><div className="platform-row-actions">
              <button type="button" className="platform-button platform-button-secondary" onClick={() => {
                const current = caseResolution[supportCase.id] ?? { status: supportCase.status, resolution: '', reason: '' };
                setCaseResolution({ ...caseResolution, [supportCase.id]: { ...current, reason: '' } });
                setEditingCaseId(supportCase.id);
              }}>Manage case</button>
              <button type="button" className="platform-button platform-button-quiet" onClick={() => void openNotes(supportCase.id)}>Internal notes</button>
            </div></td>
          </tr>;
        })}
        {!cases.length && <tr><td colSpan={5}>No platform support cases.</td></tr>}</tbody>
      </table></div>
    </section>

    <WorkflowModal open={Boolean(editingMember && memberEdit)} title="Edit tenant membership" error={error} onClose={() => {
      setEditingMember('');
      setMemberEdit(null);
    }}>
      {memberEdit && <form className="platform-form-grid" onSubmit={(event) => void submitMember(event)}>
        <label>Role<select value={memberEdit.roleCode} onChange={(event) => setMemberEdit({ ...memberEdit, roleCode: event.target.value })}>
          {(tenantRoles[selectedTenant?.organisation_type ?? ''] ?? []).map((role) => <option key={role} value={role}>{humanise(role)}</option>)}
        </select></label>
        <label>Membership status<select value={memberEdit.status} onChange={(event) => setMemberEdit({ ...memberEdit, status: event.target.value })}>
          {['ACTIVE', 'SUSPENDED', 'REVOKED'].map((status) => <option key={status} value={status}>{humanise(status)}</option>)}
        </select></label>
        {memberEdit.status === 'REVOKED' && <p className="platform-modal-intro platform-field-wide">Revoking this membership removes the member's access to this tenant. The final active tenant administrator is protected.</p>}
        <label className="platform-field-wide">Reason<input required minLength={8} maxLength={500} value={memberEdit.reason} onChange={(event) => setMemberEdit({ ...memberEdit, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => { setEditingMember(''); setMemberEdit(null); }}>Cancel</button><button className="platform-button" disabled={busy}>Save member</button></div>
      </form>}
    </WorkflowModal>

    <WorkflowModal open={Boolean(outletEdit)} title="Assign tenant outlets" error={error} onClose={() => setOutletEdit(null)}>
      {outletEdit && <form className="platform-form-grid" onSubmit={(event) => void submitOutletAccess(event)}>
        <fieldset className="platform-field-wide platform-outlet-picker"><legend>Outlet access</legend>
          {outlets.map((outlet) => <label key={outlet.id} className="platform-check">
            <input type="checkbox" checked={outletEdit.outletIds.includes(outlet.id)} onChange={(event) => setOutletEdit({
              ...outletEdit,
              outletIds: event.target.checked
                ? [...outletEdit.outletIds, outlet.id]
                : outletEdit.outletIds.filter((id) => id !== outlet.id)
            })} />{outlet.name} ({outlet.status})
          </label>)}
          {outlets.length === 0 && <p>This tenant has no outlets.</p>}
        </fieldset>
        <label className="platform-field-wide">Reason<input required minLength={8} maxLength={500} value={outletEdit.reason} onChange={(event) => setOutletEdit({ ...outletEdit, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setOutletEdit(null)}>Cancel</button><button className="platform-button" disabled={busy}>Save outlet access</button></div>
      </form>}
    </WorkflowModal>

    <WorkflowModal open={Boolean(subscriptionEdit)} title="Manage subscription lifecycle" error={error} onClose={() => setSubscriptionEdit(null)}>
      {subscriptionEdit && <form className="platform-form-grid" onSubmit={(event) => void submitSubscription(event)}>
        <label>Status<select value={subscriptionEdit.status} onChange={(event) => setSubscriptionEdit({ ...subscriptionEdit, status: event.target.value })}>
          {subscriptionStatuses.map((status) => <option key={status} value={status}>{humanise(status)}</option>)}
        </select></label>
        <label>End date<input type="date" value={subscriptionEdit.endsAt} onChange={(event) => setSubscriptionEdit({ ...subscriptionEdit, endsAt: event.target.value })} /></label>
        <label>Trial end date<input type="date" value={subscriptionEdit.trialEndsAt} onChange={(event) => setSubscriptionEdit({ ...subscriptionEdit, trialEndsAt: event.target.value })} /></label>
        {['cancelled', 'expired'].includes(subscriptionEdit.status) && <p className="platform-modal-intro platform-field-wide">This status change does not suspend the tenant or initiate a payment.</p>}
        <label className="platform-field-wide">Reason<input required minLength={8} maxLength={500} value={subscriptionEdit.reason} onChange={(event) => setSubscriptionEdit({ ...subscriptionEdit, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setSubscriptionEdit(null)}>Cancel</button><button className="platform-button" disabled={busy}>Save lifecycle</button></div>
      </form>}
    </WorkflowModal>

    <WorkflowModal open={invoiceDialogOpen} title="Create draft invoice" error={error} onClose={() => setInvoiceDialogOpen(false)}>
      <form className="platform-form-grid" onSubmit={(event) => void createInvoice(event)}>
        <label>Subscription<select required value={invoiceForm.subscriptionId} onChange={(event) => {
          const subscription = subscriptions.find((item) => item.id === event.target.value);
          const plan = plans.find((item) => item.plan_code === subscription?.plan_code);
          setInvoiceForm({ ...invoiceForm, subscriptionId: event.target.value, amountMinor: plan ? String(plan.amount_minor) : '', currency: plan?.currency ?? '' });
        }}><option value="">Select subscription</option>{subscriptions.map((subscription) => <option key={subscription.id} value={subscription.id}>{subscription.plan_name} · {humanise(subscription.status)}</option>)}</select></label>
        <label>Amount (minor units)<input required type="number" min="1" step="1" value={invoiceForm.amountMinor} onChange={(event) => setInvoiceForm({ ...invoiceForm, amountMinor: event.target.value })} /></label>
        <label>Currency<input required pattern="[A-Za-z]{3}" maxLength={3} value={invoiceForm.currency} onChange={(event) => setInvoiceForm({ ...invoiceForm, currency: event.target.value.toUpperCase() })} /></label>
        <label>Due date<input type="date" value={invoiceForm.dueAt} onChange={(event) => setInvoiceForm({ ...invoiceForm, dueAt: event.target.value })} /></label>
        <label>Description<input required minLength={2} maxLength={500} value={invoiceForm.description} onChange={(event) => setInvoiceForm({ ...invoiceForm, description: event.target.value })} /></label>
        <label>Reason<input required minLength={8} maxLength={500} value={invoiceForm.reason} onChange={(event) => setInvoiceForm({ ...invoiceForm, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setInvoiceDialogOpen(false)}>Cancel</button><button className="platform-button" disabled={busy}>Create draft invoice</button></div>
      </form>
    </WorkflowModal>

    <WorkflowModal open={Boolean(evidenceForm)} title="Record external transfer evidence" error={error} onClose={() => setEvidenceForm(null)}>
      {evidenceForm && <form className="platform-form-grid" onSubmit={(event) => void recordEvidence(event)}>
        <p className="platform-modal-intro platform-field-wide">Record evidence only for a transfer completed outside this app. No payment is initiated here.</p>
        <label>Amount (minor units)<input required type="number" min="1" step="1" value={evidenceForm.amountMinor} onChange={(event) => setEvidenceForm({ ...evidenceForm, amountMinor: event.target.value })} /></label>
        <label>External transfer reference<input required minLength={2} maxLength={120} value={evidenceForm.externalReference} onChange={(event) => setEvidenceForm({ ...evidenceForm, externalReference: event.target.value })} /></label>
        <label className="platform-field-wide">Evidence note<textarea required minLength={10} maxLength={2000} value={evidenceForm.evidenceNote} onChange={(event) => setEvidenceForm({ ...evidenceForm, evidenceNote: event.target.value })} /></label>
        <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={evidenceForm.reason} onChange={(event) => setEvidenceForm({ ...evidenceForm, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setEvidenceForm(null)}>Cancel</button><button className="platform-button" disabled={busy}>Submit for review</button></div>
      </form>}
    </WorkflowModal>

    <WorkflowModal open={Boolean(auditedAction)} title={auditedAction?.kind === 'invoice' ? 'Confirm invoice action' : 'Review payment evidence'} error={error} onClose={() => { setAuditedAction(null); setAuditReason(''); }}>
      {auditedAction && <form className="platform-form-grid" onSubmit={(event) => void submitAuditedAction(event)}>
        <p className="platform-modal-intro platform-field-wide">{auditedAction.kind === 'invoice'
          ? `This will ${auditedAction.status.toLowerCase()} a draft invoice.`
          : `This will ${auditedAction.decision.toLowerCase()} evidence of a transfer completed outside the app.`}</p>
        <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={auditReason} onChange={(event) => setAuditReason(event.target.value)} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => { setAuditedAction(null); setAuditReason(''); }}>Cancel</button><button className="platform-button" disabled={busy}>Confirm</button></div>
      </form>}
    </WorkflowModal>

    <WorkflowModal open={caseDialogOpen} title="Open internal support case" error={error} onClose={() => setCaseDialogOpen(false)}>
      <form className="platform-form-grid" onSubmit={(event) => void createCase(event)}>
        <label>Tenant<select required value={caseForm.organisationId} onChange={(event) => setCaseForm({ ...caseForm, organisationId: event.target.value })}>
          <option value="">Select tenant</option>{tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.display_name}</option>)}
        </select></label>
        <label>Priority<select value={caseForm.priority} onChange={(event) => setCaseForm({ ...caseForm, priority: event.target.value })}>
          {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((priority) => <option key={priority} value={priority}>{humanise(priority)}</option>)}
        </select></label>
        <label>Subject<input required minLength={4} maxLength={160} value={caseForm.subject} onChange={(event) => setCaseForm({ ...caseForm, subject: event.target.value })} /></label>
        <label>Description<textarea required minLength={10} maxLength={4000} value={caseForm.description} onChange={(event) => setCaseForm({ ...caseForm, description: event.target.value })} /></label>
        <label>Audit reason<input required minLength={8} maxLength={500} value={caseForm.reason} onChange={(event) => setCaseForm({ ...caseForm, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setCaseDialogOpen(false)}>Cancel</button><button className="platform-button" disabled={busy}>Open internal case</button></div>
      </form>
    </WorkflowModal>

    <WorkflowModal open={Boolean(editingCaseId)} title="Manage internal support case" error={error} onClose={() => setEditingCaseId('')}>
      {editingCaseId && (() => {
        const edit = caseResolution[editingCaseId] ?? { status: 'OPEN', resolution: '', reason: '' };
        return <form className="platform-form-grid" onSubmit={(event) => { event.preventDefault(); void updateCase(editingCaseId); }}>
          <label>Status<select value={edit.status} onChange={(event) => setCaseResolution({ ...caseResolution, [editingCaseId]: { ...edit, status: event.target.value } })}>
            {caseStatuses.map((status) => <option key={status} value={status}>{humanise(status)}</option>)}
          </select></label>
          {['RESOLVED', 'CLOSED'].includes(edit.status) && <label className="platform-field-wide">Resolution<input required minLength={8} maxLength={2000} value={edit.resolution} onChange={(event) => setCaseResolution({ ...caseResolution, [editingCaseId]: { ...edit, resolution: event.target.value } })} /></label>}
          <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={edit.reason} onChange={(event) => setCaseResolution({ ...caseResolution, [editingCaseId]: { ...edit, reason: event.target.value } })} /></label>
          <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setEditingCaseId('')}>Cancel</button><button className="platform-button" disabled={busy}>Save case</button></div>
        </form>;
      })()}
    </WorkflowModal>

    <WorkflowModal open={Boolean(activeCase)} title="Internal support notes" error={error} onClose={() => setActiveCase('')}>
      <div className="platform-audit-list">{notes.map((note) => <article key={note.id}><div><strong>{note.actor_name}</strong><time>{formatDate(note.created_at)}</time></div><p>{note.note}</p></article>)}
        {!notes.length && <p>No notes yet.</p>}</div>
      <form className="platform-form-grid platform-modal-section" onSubmit={(event) => void addNote(event)}>
        <p className="platform-modal-intro platform-field-wide">Notes are visible only to Platform Admin users.</p>
        <label className="platform-field-wide">Internal note<textarea required minLength={4} maxLength={2000} value={noteForm.note} onChange={(event) => setNoteForm({ ...noteForm, note: event.target.value })} /></label>
        <label className="platform-field-wide">Audit reason<input required minLength={8} maxLength={500} value={noteForm.reason} onChange={(event) => setNoteForm({ ...noteForm, reason: event.target.value })} /></label>
        <div className="platform-modal-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={() => setActiveCase('')}>Close</button><button className="platform-button" disabled={busy}>Add internal note</button></div>
      </form>
    </WorkflowModal>
  </section>;
}

function WorkflowModal({ open, title, error, onClose, children }: { open: boolean; title: string; error: string; onClose: () => void; children: ReactNode }) {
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
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

function formatMoney(value: number | string | null, currency: string): string {
  if (value === null) return '—';
  const normalisedCurrency = currency.trim().toUpperCase();
  const formatter = new Intl.NumberFormat(undefined, { style: 'currency', currency: normalisedCurrency });
  const fractionDigits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(Number(value) / (10 ** fractionDigits));
}
