import { FormEvent, ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { ActionGuard } from '../ActionGuard';

type RulePack = {
  id: string;
  pack_code: string;
  jurisdiction_code: string;
  status: string;
  version_no: number;
  title: string;
  rule_count: number;
  effective_from: string;
  effective_until?: string | null;
  source_register?: Array<{ reference: string; uri: string }>;
  submitted_by?: string | null;
  reviewed_by?: string | null;
  review_notes?: string | null;
};
type Rule = { rule_key: string; rule_value: Record<string, unknown>; source_reference: string; source_uri?: string | null };
type Outlet = {
  id: string;
  name: string;
  outlet_code: string;
  district?: string | null;
  state_code: string;
  status: string;
  organisation_name?: string;
};
type Licence = {
  id: string;
  outlet_id: string;
  jurisdiction_code?: string;
  organisation_name?: string;
  outlet_code?: string;
  outlet_name?: string;
  licence_type: string;
  licence_number: string;
  status: string;
  valid_from?: string | null;
  valid_until?: string | null;
  permitted_activities: string[];
  evidence_uri?: string | null;
  review_notes?: string | null;
};
type Condition = {
  id: string;
  licence_type: string;
  licence_number: string;
  status: string;
  weekly_hours: Record<string, { open: string; close: string }>;
  submitted_by?: string | null;
  review_notes?: string | null;
};
type DryDayOrder = {
  id: string;
  dry_day_date: string;
  district?: string | null;
  order_reference: string;
  source_uri: string;
  reason: string;
  status: string;
  submitted_by?: string | null;
  review_notes?: string | null;
};
type Decision = {
  id: string;
  channel: string;
  outcome: string;
  reason_codes: string[];
  evaluated_at: string;
  pack_code?: string | null;
  licence_type?: string | null;
  outlet_name?: string;
  organisation_name?: string;
};
type ReviewTarget =
  | { kind: 'rule-pack'; id: string; label: string; decision: 'APPROVE' | 'REJECT'; notes: string }
  | { kind: 'condition'; id: string; label: string; decision: 'VERIFY' | 'REJECT'; notes: string }
  | { kind: 'dry-day'; id: string; label: string; decision: 'APPROVE' | 'REJECT'; notes: string }
  | { kind: 'licence'; id: string; label: string; decision: 'VERIFIED' | 'REJECTED'; notes: string };
type Hours = Record<string, { open: string; close: string }>;
type RulePackForm = {
  jurisdictionCode: string;
  packCode: string;
  versionNo: string;
  title: string;
  effectiveFrom: string;
  effectiveUntil: string;
  sourceReference: string;
  sourceUri: string;
};
type LicenceQueuePage = { data: Licence[]; pagination?: { total: number; offset: number; limit: number } };

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
const days = [
  ['mon', 'Monday'],
  ['tue', 'Tuesday'],
  ['wed', 'Wednesday'],
  ['thu', 'Thursday'],
  ['fri', 'Friday'],
  ['sat', 'Saturday'],
  ['sun', 'Sunday']
] as const;
const pageSize = 25;
const activationPhrase = 'ACTIVATE_APPROVED_LEGAL_PACK';
const emptyRulePackForm = (): RulePackForm => ({
  jurisdictionCode: 'KA',
  packCode: '',
  versionNo: '1',
  title: '',
  effectiveFrom: new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10),
  effectiveUntil: '',
  sourceReference: '',
  sourceUri: ''
});
const errorMessage = (payload: any, fallback: string) => {
  if (typeof payload?.error === 'string') return payload.error;
  return payload?.error?.message ?? payload?.error?.code ?? fallback;
};

export default function ExciseComplianceWorkspace({
  token,
  isPlatformAdmin = false,
  currentUserId
}: {
  token: string;
  isPlatformAdmin?: boolean;
  currentUserId?: string;
}) {
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const [packs, setPacks] = useState<RulePack[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState('');
  const [licences, setLicences] = useState<Licence[]>([]);
  const [licenceId, setLicenceId] = useState('');
  const [hours, setHours] = useState<Hours>({});
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [dryOrders, setDryOrders] = useState<DryDayOrder[]>([]);
  const [rulesByPack, setRulesByPack] = useState<Record<string, Rule[]>>({});
  const [expandedPackId, setExpandedPackId] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [outletDetailsLoading, setOutletDetailsLoading] = useState(false);
  const [queueLoading, setQueueLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [outletDetailsError, setOutletDetailsError] = useState('');
  const [queueError, setQueueError] = useState('');
  const [message, setMessage] = useState('');
  const [createPackOpen, setCreatePackOpen] = useState(false);
  const [ruleEditPack, setRuleEditPack] = useState<RulePack | null>(null);
  const [ruleEdit, setRuleEdit] = useState({ ruleKey: '', ruleValue: '{}', sourceReference: '', sourceUri: '' });
  const [rulePackForm, setRulePackForm] = useState<RulePackForm>(emptyRulePackForm);
  const [dryDayOpen, setDryDayOpen] = useState(false);
  const [dryDayForm, setDryDayForm] = useState({ date: '', district: '', reference: '', sourceUri: '', reason: '' });
  const [hoursOpen, setHoursOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const [activation, setActivation] = useState<{ pack: RulePack; confirmation: string } | null>(null);
  const [licenceQueue, setLicenceQueue] = useState<Licence[]>([]);
  const [licenceQueueStatus, setLicenceQueueStatus] = useState('SUBMITTED');
  const [licenceQueueOffset, setLicenceQueueOffset] = useState(0);
  const [licenceQueueTotal, setLicenceQueueTotal] = useState(0);
  const outletRequestVersion = useRef(0);

  const request = useCallback(async (path: string, init?: RequestInit) => {
    const response = await fetch(`${API}${path}`, {
      ...init,
      headers: { ...headers, ...((init?.headers ?? {}) as Record<string, string>) }
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(errorMessage(payload, `Request failed (${response.status})`));
    return payload;
  }, [token]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setLoadError('');
    try {
      const outletsPath = isPlatformAdmin ? '/api/v1/excise/platform/outlets' : '/api/v1/outlets';
      const decisionsPath = isPlatformAdmin ? '/api/v1/excise/platform/decisions' : '/api/v1/excise/decisions';
      const [packResponse, outletResponse, decisionResponse, dryDayResponse] = await Promise.all([
        request('/api/v1/excise/rule-packs'),
        request(outletsPath),
        request(decisionsPath),
        request('/api/v1/excise/dry-day-orders')
      ]);
      const nextOutlets = (outletResponse.data ?? []) as Outlet[];
      setPacks(packResponse.data ?? []);
      setOutlets(nextOutlets);
      setDecisions(decisionResponse.data ?? []);
      setDryOrders(dryDayResponse.data ?? []);
      setOutletId(current => nextOutlets.some(outlet => outlet.id === current) ? current : (nextOutlets[0]?.id ?? ''));
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'Unable to load compliance workspace');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [request, isPlatformAdmin]);

  const refreshSelectedOutlet = useCallback(async () => {
    const requestVersion = ++outletRequestVersion.current;
    if (!outletId) {
      setLicences([]);
      setConditions([]);
      setLicenceId('');
      setOutletDetailsError('');
      setOutletDetailsLoading(false);
      return;
    }
    setOutletDetailsLoading(true);
    setOutletDetailsError('');
    const licencesPath = isPlatformAdmin
      ? `/api/v1/excise/platform/outlets/${outletId}/licences`
      : `/api/v1/outlets/${outletId}/licences`;
    try {
      const [licenceResponse, conditionResponse] = await Promise.all([
        request(licencesPath),
        request(`/api/v1/outlets/${outletId}/excise/conditions`)
      ]);
      if (requestVersion !== outletRequestVersion.current) return;
      const nextLicences = (licenceResponse.data ?? []) as Licence[];
      setLicences(nextLicences);
      setConditions(conditionResponse.data ?? []);
      setLicenceId(current => nextLicences.some(licence => licence.id === current && licence.status === 'VERIFIED')
        ? current
        : (nextLicences.find(licence => licence.status === 'VERIFIED')?.id ?? ''));
    } catch (caught) {
      if (requestVersion !== outletRequestVersion.current) return;
      setLicences([]);
      setConditions([]);
      setLicenceId('');
      setOutletDetailsError(caught instanceof Error ? caught.message : 'Unable to load outlet licences and conditions');
    } finally {
      if (requestVersion === outletRequestVersion.current) setOutletDetailsLoading(false);
    }
  }, [outletId, request, isPlatformAdmin]);

  const loadLicenceQueue = useCallback(async () => {
    if (!isPlatformAdmin) return;
    setQueueLoading(true);
    setQueueError('');
    try {
      const response = await request(`/api/v1/excise/platform/licences?status=${encodeURIComponent(licenceQueueStatus)}&limit=${pageSize}&offset=${licenceQueueOffset}`) as LicenceQueuePage;
      setLicenceQueue(response.data ?? []);
      setLicenceQueueTotal(response.pagination?.total ?? 0);
    } catch (caught) {
      setQueueError(caught instanceof Error ? caught.message : 'Unable to load the licence review queue');
    } finally {
      setQueueLoading(false);
    }
  }, [request, isPlatformAdmin, licenceQueueStatus, licenceQueueOffset]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    void refreshSelectedOutlet();
    return () => { outletRequestVersion.current += 1; };
  }, [refreshSelectedOutlet]);
  useEffect(() => { void loadLicenceQueue(); }, [loadLicenceQueue]);

  async function loadRules(pack: RulePack) {
    setError('');
    setExpandedPackId(current => current === pack.id ? '' : pack.id);
    if (expandedPackId === pack.id) return;
    try {
      const response = await request(`/api/v1/excise/rule-packs/${pack.id}/rules`);
      setRulesByPack(current => ({ ...current, [pack.id]: response.data ?? [] }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load rule details');
    }
  }

  async function createRulePack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy('create-pack');
    setError('');
    try {
      const form = rulePackForm;
      await request('/api/v1/excise/rule-packs', {
        method: 'POST',
        body: JSON.stringify({
          jurisdictionCode: form.jurisdictionCode.trim().toUpperCase(),
          packCode: form.packCode.trim().toUpperCase(),
          versionNo: Number(form.versionNo),
          title: form.title.trim(),
          effectiveFrom: form.effectiveFrom,
          effectiveUntil: form.effectiveUntil || undefined,
          sourceRegister: [{ reference: form.sourceReference.trim(), uri: form.sourceUri.trim() }]
        })
      });
      setCreatePackOpen(false);
      setRulePackForm(emptyRulePackForm());
      setMessage('Draft rule pack created. Add source-backed rules before submitting it for independent review.');
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create the draft rule pack');
    } finally {
      setBusy('');
    }
  }

  async function saveRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ruleEditPack) return;
    setBusy('save-rule');
    setError('');
    try {
      const ruleValue: unknown = JSON.parse(ruleEdit.ruleValue);
      if (!ruleValue || Array.isArray(ruleValue) || typeof ruleValue !== 'object') {
        throw new Error('Rule value must be a JSON object.');
      }
      const packId = ruleEditPack.id;
      await request(`/api/v1/excise/rule-packs/${packId}/rules`, {
        method: 'POST',
        body: JSON.stringify({
          ruleKey: ruleEdit.ruleKey.trim().toUpperCase(),
          ruleValue,
          sourceReference: ruleEdit.sourceReference.trim(),
          sourceUri: ruleEdit.sourceUri.trim() || undefined
        })
      });
      const response = await request(`/api/v1/excise/rule-packs/${packId}/rules`);
      setRulesByPack(current => ({ ...current, [packId]: response.data ?? [] }));
      setPacks(current => current.map(pack => pack.id === packId ? { ...pack, rule_count: response.data?.length ?? pack.rule_count } : pack));
      setRuleEditPack(null);
      setRuleEdit({ ruleKey: '', ruleValue: '{}', sourceReference: '', sourceUri: '' });
      setMessage(`Rule ${ruleEdit.ruleKey.trim().toUpperCase()} saved to the draft pack.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save the draft rule');
    } finally {
      setBusy('');
    }
  }

  async function submitRulePack(pack: RulePack) {
    setBusy(pack.id);
    setError('');
    setMessage('');
    try {
      await request(`/api/v1/excise/rule-packs/${pack.id}/submit`, { method: 'POST', body: JSON.stringify({}) });
      setMessage(`Rule pack ${pack.pack_code} was submitted for independent review.`);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to submit the rule pack');
    } finally {
      setBusy('');
    }
  }

  function openReview(target: Omit<ReviewTarget, 'notes'>) {
    setError('');
    setReviewTarget({ ...target, notes: '' } as ReviewTarget);
  }

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewTarget || reviewTarget.notes.trim().length < 8) return;
    const target = reviewTarget;
    setBusy(target.id);
    setError('');
    try {
      const routes: Record<ReviewTarget['kind'], string> = {
        'rule-pack': `/api/v1/excise/rule-packs/${target.id}/review`,
        condition: `/api/v1/excise/licence-conditions/${target.id}/review`,
        'dry-day': `/api/v1/excise/dry-day-orders/${target.id}/review`,
        licence: `/api/v1/licences/${target.id}/review`
      };
      await request(routes[target.kind], {
        method: 'POST',
        body: JSON.stringify({ decision: target.decision, notes: target.notes.trim() })
      });
      setReviewTarget(null);
      setMessage(`${target.label}: ${target.decision.toLowerCase()} recorded with review notes.`);
      await Promise.all([refresh(), refreshSelectedOutlet(), loadLicenceQueue()]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to record the review decision');
    } finally {
      setBusy('');
    }
  }

  async function activateRulePack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activation || activation.confirmation !== activationPhrase) return;
    setBusy(activation.pack.id);
    setError('');
    try {
      await request(`/api/v1/excise/rule-packs/${activation.pack.id}/activate`, {
        method: 'POST',
        body: JSON.stringify({ confirmation: activation.confirmation })
      });
      setMessage(`Rule pack ${activation.pack.pack_code} was activated.`);
      setActivation(null);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to activate the rule pack');
    } finally {
      setBusy('');
    }
  }

  async function submitHours(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!outletId || !licenceId) return;
    const entries = Object.entries(hours).filter(([, value]) => value.open || value.close);
    if (!entries.length) {
      setError('Enter the hours shown on the verified licence for at least one day.');
      return;
    }
    if (entries.some(([, value]) => !value.open || !value.close || value.open === value.close)) {
      setError('Each configured day needs different opening and closing times. Leave both times blank for a closed day.');
      return;
    }
    setBusy('hours');
    setError('');
    try {
      await request(`/api/v1/outlets/${outletId}/licences/${licenceId}/excise-conditions`, {
        method: 'POST',
        body: JSON.stringify({ weeklyHours: Object.fromEntries(entries) })
      });
      setHours({});
      setHoursOpen(false);
      setMessage('Licence hours submitted for independent verification. They are inactive until approved.');
      await refreshSelectedOutlet();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to submit licence hours');
    } finally {
      setBusy('');
    }
  }

  async function submitDryDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy('dry-day');
    setError('');
    try {
      await request('/api/v1/excise/dry-day-orders', {
        method: 'POST',
        body: JSON.stringify({
          jurisdictionCode: 'KA',
          dryDayDate: dryDayForm.date,
          district: dryDayForm.district.trim() || undefined,
          orderReference: dryDayForm.reference.trim(),
          sourceUri: dryDayForm.sourceUri.trim(),
          reason: dryDayForm.reason.trim()
        })
      });
      setDryDayOpen(false);
      setDryDayForm({ date: '', district: '', reference: '', sourceUri: '', reason: '' });
      setMessage('Dry-day order submitted for independent review. It is inactive until approved.');
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to register the dry-day order');
    } finally {
      setBusy('');
    }
  }

  const selectedOutlet = outlets.find(outlet => outlet.id === outletId);
  const verifiedLicences = licences.filter(licence => licence.status === 'VERIFIED');
  const licencePageEnd = Math.min(licenceQueueOffset + pageSize, licenceQueueTotal);
  const changeOutlet = (nextOutletId: string) => {
    outletRequestVersion.current += 1;
    setOutletId(nextOutletId);
    setLicences([]);
    setConditions([]);
    setLicenceId('');
    setOutletDetailsError('');
    setOutletDetailsLoading(Boolean(nextOutletId));
  };

  if (loading) {
    return <section className="compliance-workspace" aria-busy="true"><p className="compliance-loading">Loading compliance records…</p></section>;
  }

  return <section className="compliance-workspace">
    <header className="compliance-heading">
      <div>
        <span className="eyebrow">P533 · JURISDICTIONAL REGULATORY CONTROLS</span>
        <h2>Excise compliance</h2>
        <p>Source-backed rule packs, licence evidence and hours, official dry-day orders, and immutable sale decisions.</p>
      </div>
      <div className="compliance-heading-actions">
        <span className="compliance-status-pill">Fail closed</span>
        <button type="button" className="platform-button platform-button-secondary" disabled={refreshing} onClick={() => void refresh()}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
    </header>

    {message && <div className="compliance-alert compliance-alert-success" role="status">{message}</div>}
    {loadError && <div className="compliance-alert compliance-alert-error" role="alert">{loadError}</div>}
    {error && <div className="compliance-alert compliance-alert-error" role="alert">{error}</div>}

    <section className="compliance-card">
      <div className="compliance-section-heading">
        <div><h3>Jurisdiction rule packs</h3><p>Draft → independent review → approval → activation by a third administrator.</p></div>
        <ActionGuard action="compliance.rules.manage">
          <button type="button" className="platform-button" onClick={() => { setError(''); setRulePackForm(emptyRulePackForm()); setCreatePackOpen(true); }}>Create rule pack</button>
        </ActionGuard>
      </div>
      <p className="compliance-notice">The seeded Karnataka pack is a draft. Checkout remains blocked until source-backed rules are reviewed and activated by distinct platform administrators. Activation changes live sale enforcement.</p>
      {packs.length === 0
        ? <p className="compliance-empty">No rule packs are available.</p>
        : <div className="compliance-list">{packs.map(pack => <article className="compliance-record" key={pack.id}>
          <div className="compliance-record-heading">
            <div><strong>{pack.pack_code} · {pack.jurisdiction_code} · v{pack.version_no}</strong><span>{pack.title}</span></div>
            <span className={`compliance-badge compliance-badge-${pack.status.toLowerCase()}`}>{pack.status.replaceAll('_', ' ')}</span>
          </div>
          <div className="compliance-meta">
            <span>{pack.rule_count} rules</span>
            <span>Effective {pack.effective_from}{pack.effective_until ? ` to ${pack.effective_until}` : ' onward'}</span>
            {pack.submitted_by && <span>Submitted by {pack.submitted_by === currentUserId ? 'you' : pack.submitted_by}</span>}
            {pack.reviewed_by && <span>Reviewed by {pack.reviewed_by === currentUserId ? 'you' : pack.reviewed_by}</span>}
          </div>
          {pack.source_register?.map((source, index) => <a className="compliance-source" key={`${source.uri}-${index}`} href={source.uri} target="_blank" rel="noreferrer">{source.reference} ↗</a>)}
          <div className="compliance-actions">
            <button type="button" className="platform-button platform-button-secondary" onClick={() => void loadRules(pack)}>
              {expandedPackId === pack.id ? 'Hide rules and sources' : 'View rules and sources'}
            </button>
            {['DRAFT', 'REJECTED'].includes(pack.status) && <ActionGuard action="compliance.rules.manage">
              <button type="button" className="platform-button platform-button-secondary" onClick={() => {
                setRuleEditPack(pack);
                setRuleEdit({ ruleKey: '', ruleValue: '{}', sourceReference: '', sourceUri: '' });
              }}>Add or update draft rule</button>
            </ActionGuard>}
            {['DRAFT', 'REJECTED'].includes(pack.status) && <ActionGuard action="compliance.rules.manage">
              <button type="button" className="platform-button" disabled={busy === pack.id || pack.rule_count < 1} title={pack.rule_count < 1 ? 'Add at least one source-backed rule before submission.' : undefined} onClick={() => void submitRulePack(pack)}>Submit for legal review</button>
            </ActionGuard>}
            {pack.status === 'PENDING_REVIEW' && <ActionGuard action="compliance.review">
              <button type="button" className="platform-button" disabled={busy === pack.id || pack.submitted_by === currentUserId} title={pack.submitted_by === currentUserId ? 'A different administrator must review this pack.' : undefined}
                onClick={() => openReview({ kind: 'rule-pack', id: pack.id, label: `Rule pack ${pack.pack_code}`, decision: 'APPROVE' })}>Approve review</button>
              <button type="button" className="platform-button platform-button-danger" disabled={busy === pack.id || pack.submitted_by === currentUserId}
                onClick={() => openReview({ kind: 'rule-pack', id: pack.id, label: `Rule pack ${pack.pack_code}`, decision: 'REJECT' })}>Reject</button>
            </ActionGuard>}
            {pack.status === 'APPROVED' && <ActionGuard action="compliance.activate">
              <button type="button" className="platform-button" disabled={busy === pack.id || pack.submitted_by === currentUserId || pack.reviewed_by === currentUserId}
                title={pack.submitted_by === currentUserId || pack.reviewed_by === currentUserId ? 'A third distinct administrator must activate this pack.' : undefined}
                onClick={() => setActivation({ pack, confirmation: '' })}>Activate rule pack</button>
            </ActionGuard>}
          </div>
          {pack.review_notes && <p className="compliance-review-note"><strong>Latest review:</strong> {pack.review_notes}</p>}
          {expandedPackId === pack.id && <div className="compliance-rule-list">
            {rulesByPack[pack.id]?.length
              ? rulesByPack[pack.id].map(rule => <div className="compliance-rule" key={rule.rule_key}>
                <strong>{rule.rule_key}</strong><pre>{JSON.stringify(rule.rule_value, null, 2)}</pre>
                <span>{rule.source_reference}{rule.source_uri && <> · <a href={rule.source_uri} target="_blank" rel="noreferrer">Source ↗</a></>}</span>
              </div>)
              : <p className="compliance-empty">No rules have been added to this pack yet.</p>}
          </div>}
        </article>)}</div>}
    </section>

    {isPlatformAdmin && <section className="compliance-card">
      <div className="compliance-section-heading">
        <div><h3>Outlet licence review</h3><p>Verify or return tenant-submitted licence evidence with a recorded decision note.</p></div>
        <div className="compliance-filter">
          <label htmlFor="licence-status-filter">Status</label>
          <select id="licence-status-filter" value={licenceQueueStatus} onChange={event => { setLicenceQueueStatus(event.target.value); setLicenceQueueOffset(0); }}>
            {['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'EXPIRED', 'SUSPENDED'].map(status => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
          </select>
        </div>
      </div>
      {queueError && <div className="compliance-alert compliance-alert-error" role="alert">{queueError}</div>}
      {queueLoading ? <p className="compliance-loading">Loading licence queue…</p> : licenceQueue.length === 0
        ? <p className="compliance-empty">No licences with this status.</p>
        : <div className="compliance-list">{licenceQueue.map(licence => <article className="compliance-record" key={licence.id}>
          <div className="compliance-record-heading">
            <div><strong>{licence.licence_type} · {licence.licence_number}</strong><span>{licence.organisation_name} · {licence.outlet_code} · {licence.outlet_name}</span></div>
            <span className={`compliance-badge compliance-badge-${licence.status.toLowerCase()}`}>{licence.status.replaceAll('_', ' ')}</span>
          </div>
          <div className="compliance-meta">
            <span>{licence.jurisdiction_code}</span>
            <span>Valid {licence.valid_from ?? 'date not supplied'} – {licence.valid_until ?? 'no expiry supplied'}</span>
            <span>{(licence.permitted_activities ?? []).join(', ') || 'Activities not recorded'}</span>
          </div>
          {licence.evidence_uri && <a className="compliance-source" href={licence.evidence_uri} target="_blank" rel="noreferrer">Open licence evidence ↗</a>}
          {licence.review_notes && <p className="compliance-review-note"><strong>Previous review:</strong> {licence.review_notes}</p>}
          {['SUBMITTED', 'UNDER_REVIEW'].includes(licence.status) && <div className="compliance-actions">
            <ActionGuard action="compliance.review">
              <button type="button" className="platform-button" onClick={() => openReview({ kind: 'licence', id: licence.id, label: `Licence ${licence.licence_number}`, decision: 'VERIFIED' })}>Verify licence</button>
              <button type="button" className="platform-button platform-button-danger" onClick={() => openReview({ kind: 'licence', id: licence.id, label: `Licence ${licence.licence_number}`, decision: 'REJECTED' })}>Reject licence</button>
            </ActionGuard>
          </div>}
        </article>)}</div>}
      <div className="compliance-pagination">
        <span>{licenceQueueTotal ? `${licenceQueueOffset + 1}–${licencePageEnd} of ${licenceQueueTotal}` : '0 licences'}</span>
        <div>
          <button type="button" className="platform-button platform-button-secondary" disabled={queueLoading || licenceQueueOffset === 0} onClick={() => setLicenceQueueOffset(current => Math.max(0, current - pageSize))}>Previous</button>
          <button type="button" className="platform-button platform-button-secondary" disabled={queueLoading || licencePageEnd >= licenceQueueTotal} onClick={() => setLicenceQueueOffset(current => current + pageSize)}>Next</button>
        </div>
      </div>
    </section>}

    <section className="compliance-card">
      <div className="compliance-section-heading">
        <div><h3>Licence-specific operating hours</h3><p>Hours are inactive until independently verified. Blank days remain closed.</p></div>
        <ActionGuard action="compliance.conditions.manage">
          <button type="button" className="platform-button" disabled={!outletId || !verifiedLicences.length || outletDetailsLoading} onClick={() => { setError(''); setHoursOpen(true); }}>Submit licence hours</button>
        </ActionGuard>
      </div>
      <div className="compliance-outlet-selector">
        <label htmlFor="compliance-outlet">Outlet</label>
        <select id="compliance-outlet" value={outletId} onChange={event => changeOutlet(event.target.value)}>
          <option value="">Select an outlet</option>
          {outlets.map(outlet => <option value={outlet.id} key={outlet.id}>
            {isPlatformAdmin && outlet.organisation_name ? `${outlet.organisation_name} · ` : ''}{outlet.name} · {outlet.state_code}
          </option>)}
        </select>
      </div>
      {outletDetailsLoading && <p className="compliance-loading">Loading selected outlet licences and conditions…</p>}
      {outletDetailsError && <div className="compliance-alert compliance-alert-error" role="alert">{outletDetailsError}</div>}
      {!outletDetailsLoading && !outletDetailsError && outletId && !verifiedLicences.length && <p className="compliance-empty">This outlet has no verified licence. Licence-hour conditions cannot be submitted until a licence is verified.</p>}
      {!outletId && <p className="compliance-empty">No outlet is available in this scope.</p>}
      {conditions.length > 0 && <div className="compliance-list">{conditions.map(condition => <article className="compliance-record" key={condition.id}>
        <div className="compliance-record-heading">
          <div><strong>{condition.licence_type} · {condition.licence_number}</strong><span>Submitted by {condition.submitted_by === currentUserId ? 'you' : condition.submitted_by ?? 'unknown user'}</span></div>
          <span className={`compliance-badge compliance-badge-${condition.status.toLowerCase()}`}>{condition.status.replaceAll('_', ' ')}</span>
        </div>
        <pre className="compliance-hours">{JSON.stringify(condition.weekly_hours, null, 2)}</pre>
        {condition.review_notes && <p className="compliance-review-note"><strong>Review note:</strong> {condition.review_notes}</p>}
        {condition.status === 'PENDING_REVIEW' && <div className="compliance-actions">
          <ActionGuard action="compliance.review">
            <button type="button" className="platform-button" disabled={condition.submitted_by === currentUserId} title={condition.submitted_by === currentUserId ? 'A different administrator must review these hours.' : undefined}
              onClick={() => openReview({ kind: 'condition', id: condition.id, label: `Licence hours for ${condition.licence_number}`, decision: 'VERIFY' })}>Verify hours</button>
            <button type="button" className="platform-button platform-button-danger" disabled={condition.submitted_by === currentUserId}
              onClick={() => openReview({ kind: 'condition', id: condition.id, label: `Licence hours for ${condition.licence_number}`, decision: 'REJECT' })}>Reject hours</button>
          </ActionGuard>
        </div>}
      </article>)}</div>}
    </section>

    {isPlatformAdmin && <section className="compliance-card">
      <div className="compliance-section-heading">
        <div><h3>Official dry-day orders</h3><p>Only orders with a verifiable official source may be reviewed and activated.</p></div>
        <ActionGuard action="compliance.drydays.manage">
          <button type="button" className="platform-button" onClick={() => { setError(''); setDryDayOpen(true); }}>Register dry-day order</button>
        </ActionGuard>
      </div>
      {dryOrders.length === 0 ? <p className="compliance-empty">No dry-day orders are recorded.</p> : <div className="compliance-list">{dryOrders.map(order => <article className="compliance-record" key={order.id}>
        <div className="compliance-record-heading">
          <div><strong>{order.dry_day_date} · {order.district ?? 'All districts'}</strong><span>{order.order_reference} · {order.reason}</span></div>
          <span className={`compliance-badge compliance-badge-${order.status.toLowerCase()}`}>{order.status.replaceAll('_', ' ')}</span>
        </div>
        <a className="compliance-source" href={order.source_uri} target="_blank" rel="noreferrer">Open official order ↗</a>
        {order.review_notes && <p className="compliance-review-note"><strong>Review note:</strong> {order.review_notes}</p>}
        {order.status === 'PENDING_REVIEW' && <div className="compliance-actions">
          <ActionGuard action="compliance.review">
            <button type="button" className="platform-button" disabled={order.submitted_by === currentUserId} title={order.submitted_by === currentUserId ? 'A different administrator must review this order.' : undefined}
              onClick={() => openReview({ kind: 'dry-day', id: order.id, label: `Dry-day order ${order.order_reference}`, decision: 'APPROVE' })}>Approve order</button>
            <button type="button" className="platform-button platform-button-danger" disabled={order.submitted_by === currentUserId}
              onClick={() => openReview({ kind: 'dry-day', id: order.id, label: `Dry-day order ${order.order_reference}`, decision: 'REJECT' })}>Reject order</button>
          </ActionGuard>
        </div>}
      </article>)}</div>}
    </section>}

    <section className="compliance-card">
      <div className="compliance-section-heading"><div><h3>Recent compliance decisions</h3><p>{isPlatformAdmin ? 'Latest decisions across tenant outlets.' : 'Latest decisions for your organisation.'}</p></div></div>
      {decisions.length === 0 ? <p className="compliance-empty">No compliance decisions recorded.</p> : <div className="compliance-list">{decisions.map(decision => <article className="compliance-record" key={decision.id}>
        <div className="compliance-record-heading">
          <div><strong>{decision.channel} · {decision.pack_code ?? 'No active rule pack'}</strong><span>{decision.outlet_name ? `${decision.organisation_name ? `${decision.organisation_name} · ` : ''}${decision.outlet_name} · ` : ''}{decision.licence_type ?? 'No verified licence'} · {new Date(decision.evaluated_at).toLocaleString()}</span></div>
          <span className={`compliance-badge compliance-badge-${decision.outcome.toLowerCase()}`}>{decision.outcome}</span>
        </div>
        {decision.reason_codes?.length > 0 && <p className="compliance-review-note">{decision.reason_codes.join(' · ')}</p>}
      </article>)}</div>}
    </section>

    <p className="compliance-legal-note">This engine does not replace advice from qualified excise counsel or the licensing authority. Jurisdiction rules must be verified against current official sources. Unconfigured, expired or unsupported licences, missing customer attestations, out-of-hours sales, and active dry days are denied.</p>

    <WorkflowDialog open={createPackOpen} title="Create jurisdiction rule pack" error={error} onClose={() => setCreatePackOpen(false)}>
      <form className="compliance-form" onSubmit={event => void createRulePack(event)}>
        <p className="compliance-form-help">Creates a DRAFT only. Provide the controlling legal publication; do not activate unverified interpretations.</p>
        <div className="compliance-form-grid">
          <label>Jurisdiction code<input required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" value={rulePackForm.jurisdictionCode} onChange={event => setRulePackForm(current => ({ ...current, jurisdictionCode: event.target.value.toUpperCase() }))}/></label>
          <label>Pack code<input required minLength={4} maxLength={80} pattern="[A-Za-z0-9-]+" placeholder="KA-EXCISE-2026-01" value={rulePackForm.packCode} onChange={event => setRulePackForm(current => ({ ...current, packCode: event.target.value.toUpperCase() }))}/></label>
          <label>Version number<input required type="number" min="1" step="1" value={rulePackForm.versionNo} onChange={event => setRulePackForm(current => ({ ...current, versionNo: event.target.value }))}/></label>
          <label>Effective from<input required type="date" value={rulePackForm.effectiveFrom} onChange={event => setRulePackForm(current => ({ ...current, effectiveFrom: event.target.value }))}/></label>
          <label>Effective until (optional)<input type="date" min={rulePackForm.effectiveFrom} value={rulePackForm.effectiveUntil} onChange={event => setRulePackForm(current => ({ ...current, effectiveUntil: event.target.value }))}/></label>
          <label className="compliance-form-wide">Title<input required minLength={5} maxLength={200} value={rulePackForm.title} onChange={event => setRulePackForm(current => ({ ...current, title: event.target.value }))}/></label>
          <label className="compliance-form-wide">Official source reference<input required minLength={8} maxLength={500} value={rulePackForm.sourceReference} onChange={event => setRulePackForm(current => ({ ...current, sourceReference: event.target.value }))} placeholder="Gazette, rule, order or authority reference"/></label>
          <label className="compliance-form-wide">Official source URL<input required type="url" value={rulePackForm.sourceUri} onChange={event => setRulePackForm(current => ({ ...current, sourceUri: event.target.value }))} placeholder="https://…"/></label>
        </div>
        <div className="compliance-dialog-actions"><button type="button" className="platform-button platform-button-secondary" disabled={Boolean(busy)} onClick={() => setCreatePackOpen(false)}>Cancel</button><button className="platform-button" disabled={Boolean(busy)}>{busy === 'create-pack' ? 'Creating…' : 'Create draft pack'}</button></div>
      </form>
    </WorkflowDialog>

    <WorkflowDialog open={Boolean(ruleEditPack)} title={`Edit rules · ${ruleEditPack?.pack_code ?? ''}`} error={error} onClose={() => setRuleEditPack(null)}>
      <form className="compliance-form" onSubmit={event => void saveRule(event)}>
        <p className="compliance-form-help">Every rule needs an official legal source. Existing keys are updated; rules cannot be changed after submission.</p>
        <label>Rule key<input required pattern="[A-Za-z][A-Za-z0-9_]{2,80}" value={ruleEdit.ruleKey} onChange={event => setRuleEdit(current => ({ ...current, ruleKey: event.target.value.toUpperCase() }))} placeholder="MINIMUM_CUSTOMER_AGE"/></label>
        <label>Rule value (JSON object)<textarea required className="compliance-json-input" value={ruleEdit.ruleValue} onChange={event => setRuleEdit(current => ({ ...current, ruleValue: event.target.value }))}/></label>
        <label>Official source reference<input required minLength={8} maxLength={500} value={ruleEdit.sourceReference} onChange={event => setRuleEdit(current => ({ ...current, sourceReference: event.target.value }))}/></label>
        <label>Official source URL (optional)<input type="url" value={ruleEdit.sourceUri} onChange={event => setRuleEdit(current => ({ ...current, sourceUri: event.target.value }))}/></label>
        <div className="compliance-dialog-actions"><button type="button" className="platform-button platform-button-secondary" disabled={Boolean(busy)} onClick={() => setRuleEditPack(null)}>Cancel</button><button className="platform-button" disabled={Boolean(busy)}>{busy === 'save-rule' ? 'Saving…' : 'Save draft rule'}</button></div>
      </form>
    </WorkflowDialog>

    <WorkflowDialog open={hoursOpen} title={`Submit licence hours${selectedOutlet ? ` · ${selectedOutlet.name}` : ''}`} error={error} onClose={() => setHoursOpen(false)}>
      <form className="compliance-form" onSubmit={event => void submitHours(event)}>
        <p className="compliance-form-help">Enter exactly what the verified licence permits. Each day is optional; blank means closed. Overnight schedules are allowed.</p>
        <label>Verified licence<select required value={licenceId} onChange={event => setLicenceId(event.target.value)}>
          <option value="">Select verified licence</option>
          {verifiedLicences.map(licence => <option key={licence.id} value={licence.id}>{licence.licence_type} · {licence.licence_number}</option>)}
        </select></label>
        <div className="compliance-hours-grid">{days.map(([key, day]) => <div className="compliance-day-row" key={key}>
          <strong>{day}</strong>
          <label>{day} opening time<input type="time" value={hours[key]?.open ?? ''} onChange={event => setHours(current => ({ ...current, [key]: { open: event.target.value, close: current[key]?.close ?? '' } }))}/></label>
          <label>{day} closing time<input type="time" value={hours[key]?.close ?? ''} onChange={event => setHours(current => ({ ...current, [key]: { open: current[key]?.open ?? '', close: event.target.value } }))}/></label>
        </div>)}</div>
        <div className="compliance-dialog-actions"><button type="button" className="platform-button platform-button-secondary" disabled={Boolean(busy)} onClick={() => setHoursOpen(false)}>Cancel</button><button className="platform-button" disabled={Boolean(busy) || !licenceId}>{busy === 'hours' ? 'Submitting…' : 'Submit for independent review'}</button></div>
      </form>
    </WorkflowDialog>

    <WorkflowDialog open={dryDayOpen} title="Register official dry-day order" error={error} onClose={() => setDryDayOpen(false)}>
      <form className="compliance-form" onSubmit={event => void submitDryDay(event)}>
        <p className="compliance-form-help">The order remains inactive until a different platform administrator approves it.</p>
        <div className="compliance-form-grid">
          <label>Date<input required type="date" value={dryDayForm.date} onChange={event => setDryDayForm(current => ({ ...current, date: event.target.value }))}/></label>
          <label>District (optional)<input minLength={2} maxLength={100} value={dryDayForm.district} onChange={event => setDryDayForm(current => ({ ...current, district: event.target.value }))} placeholder="Blank applies to all Karnataka"/></label>
          <label className="compliance-form-wide">Official order reference<input required minLength={3} maxLength={160} value={dryDayForm.reference} onChange={event => setDryDayForm(current => ({ ...current, reference: event.target.value }))}/></label>
          <label className="compliance-form-wide">Official order URL<input required type="url" value={dryDayForm.sourceUri} onChange={event => setDryDayForm(current => ({ ...current, sourceUri: event.target.value }))}/></label>
          <label className="compliance-form-wide">Order scope / reason<textarea required minLength={8} maxLength={1000} value={dryDayForm.reason} onChange={event => setDryDayForm(current => ({ ...current, reason: event.target.value }))}/></label>
        </div>
        <div className="compliance-dialog-actions"><button type="button" className="platform-button platform-button-secondary" disabled={Boolean(busy)} onClick={() => setDryDayOpen(false)}>Cancel</button><button className="platform-button" disabled={Boolean(busy)}>{busy === 'dry-day' ? 'Submitting…' : 'Submit for review'}</button></div>
      </form>
    </WorkflowDialog>

    <WorkflowDialog open={Boolean(reviewTarget)} title="Record compliance review" error={error} onClose={() => setReviewTarget(null)}>
      {reviewTarget && <form className="compliance-form" onSubmit={event => void submitReview(event)}>
        <p className="compliance-form-help"><strong>{reviewTarget.label}</strong><br/>Decision: {reviewTarget.decision.replaceAll('_', ' ')}. Record the official evidence reviewed and the reason for this decision. At least 8 characters are required.</p>
        <label>Review notes<textarea required minLength={8} maxLength={['licence', 'rule-pack'].includes(reviewTarget.kind) ? 2000 : 1000} value={reviewTarget.notes} onChange={event => setReviewTarget({ ...reviewTarget, notes: event.target.value })} placeholder="Identify the official document/source checked and the basis for this decision."/></label>
        <div className="compliance-dialog-actions"><button type="button" className="platform-button platform-button-secondary" disabled={Boolean(busy)} onClick={() => setReviewTarget(null)}>Cancel</button><button className="platform-button" disabled={Boolean(busy) || reviewTarget.notes.trim().length < 8}>{busy === reviewTarget.id ? 'Recording…' : `Record ${reviewTarget.decision.toLowerCase()}`}</button></div>
      </form>}
    </WorkflowDialog>

    <WorkflowDialog open={Boolean(activation)} title="Activate approved legal rule pack" error={error} onClose={() => setActivation(null)}>
      {activation && <form className="compliance-form" onSubmit={event => void activateRulePack(event)}>
        <p className="compliance-danger-note"><strong>{activation.pack.pack_code} · {activation.pack.title}</strong><br/>Activation changes the rules enforced for live alcohol sales in {activation.pack.jurisdiction_code}. The API requires a third administrator, distinct from both submitter and reviewer.</p>
        <label>Type <code>{activationPhrase}</code> to confirm<input required value={activation.confirmation} onChange={event => setActivation({ ...activation, confirmation: event.target.value })} autoComplete="off"/></label>
        <div className="compliance-dialog-actions"><button type="button" className="platform-button platform-button-secondary" disabled={Boolean(busy)} onClick={() => setActivation(null)}>Cancel</button><button className="platform-button" disabled={Boolean(busy) || activation.confirmation !== activationPhrase}>{busy === activation.pack.id ? 'Activating…' : 'Confirm activation'}</button></div>
      </form>}
    </WorkflowDialog>
  </section>;
}

function WorkflowDialog({ open, title, error, onClose, children }: {
  open: boolean;
  title: string;
  error?: string;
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
  return <dialog ref={dialog} className="platform-dialog compliance-dialog" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="platform-dialog-content">
      <header><h2 id={titleId}>{title}</h2><button type="button" className="platform-dialog-close" aria-label="Close dialog" onClick={onClose}>×</button></header>
      {error && <p className="platform-alert platform-alert-error" role="alert">{error}</p>}
      {children}
    </div>
  </dialog>;
}
