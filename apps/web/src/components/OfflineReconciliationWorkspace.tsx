import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import OfflineRecoveryWorkspace from './OfflineRecoveryWorkspace';
import OfflineSyncHealthWorkspace from './OfflineSyncHealthWorkspace';
import { ActionGuard } from '../ActionGuard';

type ReviewEvent = {
  id: string;
  batch_id: string;
  outlet_id: string;
  device_id: string;
  event_id: string;
  sequence_no: number;
  event_type: string;
  payload: Record<string, unknown>;
  status: string;
  received_at: string;
  submitted_by: string;
  review_reason?: string | null;
  validation_id?: string | null;
  validation_outcome?: string | null;
  validation_checks?: unknown;
  validation_notes?: string | null;
  validator_user_id?: string | null;
};
type PostingIntent = {
  id: string;
  event_id: string;
  event_type: string;
  status: string;
  created_at: string;
  outcome: string;
  checks: Array<{ key: string; passed: boolean; detail: string }>;
  notes: string;
  created_by: string;
  submitted_by: string;
  reviewed_by?: string | null;
  validator_user_id: string;
};
type Organisation = { id: string; name: string; organisation_type: string; status: string };
type CheckHistory = { id: string; posting_intent_id: string; outcome: string; checks: unknown; notes: string; created_at: string; checked_by: string };
type ApprovalHistory = { id: string; posting_intent_id: string; outcome: string; reason: string; created_at: string; approved_by: string; status: string };
type ExecutionHistory = { id: string; posting_intent_id: string; outcome: string; reason_code?: string | null; sale_id?: string | null; bar_ticket_id?: string | null; executed_at: string };
type PostConfirmation = { intentId: string; eventType: string };

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
const permission = {
  intents: 'offline:posting-intents:read',
  checks: 'offline:authoritative-read',
  approvals: 'offline:posting-approval-read',
  executions: 'offline:ledger-read',
};

function scopedUrl(path: string, organisationId?: string) {
  return organisationId ? `${API}/api/v1${path}${path.includes('?') ? '&' : '?'}organisationId=${encodeURIComponent(organisationId)}` : `${API}/api/v1${path}`;
}

function payloadError(body: any, fallback: string) {
  return body?.error?.message ?? body?.error?.code ?? fallback;
}

export default function OfflineReconciliationWorkspace({
  token,
  isPlatformAdmin = false,
  permissions = [],
  currentUserId,
}: {
  token: string;
  isPlatformAdmin?: boolean;
  permissions?: string[];
  currentUserId?: string;
}) {
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [selectedOrganisation, setSelectedOrganisation] = useState('');
  const [organisationError, setOrganisationError] = useState('');
  const [events, setEvents] = useState<ReviewEvent[]>([]);
  const [eventOffset, setEventOffset] = useState(0);
  const [eventHasMore, setEventHasMore] = useState(false);
  const [intents, setIntents] = useState<PostingIntent[]>([]);
  const [intentOffset, setIntentOffset] = useState(0);
  const [intentHasMore, setIntentHasMore] = useState(false);
  const [checks, setChecks] = useState<CheckHistory[]>([]);
  const [approvals, setApprovals] = useState<ApprovalHistory[]>([]);
  const [executions, setExecutions] = useState<ExecutionHistory[]>([]);
  const [validationNotes, setValidationNotes] = useState<Record<string, string>>({});
  const [authoritativeNotes, setAuthoritativeNotes] = useState<Record<string, string>>({});
  const [approvalReasons, setApprovalReasons] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('REVIEW_REQUIRED');
  const [batchId, setBatchId] = useState('');
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [loadingIntents, setLoadingIntents] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [intentError, setIntentError] = useState('');
  const [confirmPost, setConfirmPost] = useState<PostConfirmation | null>(null);
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const queueRequestVersion = useRef(0);
  const postingRequestVersion = useRef(0);
  const queueQueryKeyRef = useRef('');
  const postingQueryKeyRef = useRef('');

  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }), [token]);
  const organisationId = isPlatformAdmin ? selectedOrganisation || undefined : undefined;
  const scopeReady = !isPlatformAdmin || !!organisationId;
  const canRead = useCallback((code: string) => permissions.includes(code), [permissions]);
  const queueQueryKey = JSON.stringify([status, batchId, eventOffset, organisationId]);
  const postingQueryKey = JSON.stringify([intentOffset, organisationId, permissions]);
  queueQueryKeyRef.current = queueQueryKey;
  postingQueryKeyRef.current = postingQueryKey;

  useEffect(() => {
    const dialog = confirmDialog.current;
    if (!dialog) return;
    if (confirmPost && !dialog.open) dialog.showModal();
    else if (!confirmPost && dialog.open) dialog.close();
  }, [confirmPost]);

  useEffect(() => {
    if (!isPlatformAdmin) return;
    let active = true;
    setOrganisationError('');
    void (async () => {
      try {
        const response = await fetch(`${API}/api/v1/offline/organisations`, { headers: { Authorization: `Bearer ${token}` } });
        const body = await response.json();
        if (!response.ok) throw new Error(payloadError(body, 'Unable to load tenant organisations'));
        if (active) setOrganisations(body.data ?? []);
      } catch (e) {
        if (active) setOrganisationError(e instanceof Error ? e.message : 'Unable to load tenant organisations');
      }
    })();
    return () => { active = false; };
  }, [isPlatformAdmin, token]);

  const refresh = useCallback(async () => {
    const queryKey = queueQueryKey;
    if (queryKey !== queueQueryKeyRef.current) return;
    const requestVersion = ++queueRequestVersion.current;
    if (!scopeReady) {
      setEvents([]);
      setEventHasMore(false);
      setLoadingEvents(false);
      return;
    }
    setLoadingEvents(true);
    setError('');
    try {
      const params = new URLSearchParams({ status, limit: '50', offset: String(eventOffset) });
      if (batchId.trim()) params.set('batchId', batchId.trim());
      const response = await fetch(scopedUrl(`/offline/reconciliation/events?${params}`, organisationId), { headers });
      const body = await response.json();
      if (!response.ok) throw new Error(payloadError(body, 'Unable to load review queue'));
      if (requestVersion === queueRequestVersion.current && queryKey === queueQueryKeyRef.current) {
        setEvents(body.data ?? []);
        setEventHasMore(Boolean(body.pagination?.hasMore));
      }
    } catch (e) {
      if (requestVersion === queueRequestVersion.current && queryKey === queueQueryKeyRef.current) setError(e instanceof Error ? e.message : 'Unable to load review queue');
    } finally {
      if (requestVersion === queueRequestVersion.current && queryKey === queueQueryKeyRef.current) setLoadingEvents(false);
    }
  }, [queueQueryKey, headers, organisationId, scopeReady]);

  const loadIntents = useCallback(async () => {
    const queryKey = postingQueryKey;
    if (queryKey !== postingQueryKeyRef.current) return;
    const requestVersion = ++postingRequestVersion.current;
    if (!scopeReady) {
      setIntents([]);
      setIntentHasMore(false);
      setChecks([]);
      setApprovals([]);
      setExecutions([]);
      setLoadingIntents(false);
      return;
    }
    const resources = [
      { key: 'intents', path: `/offline/posting-intents?limit=50&offset=${intentOffset}`, allowed: canRead(permission.intents) },
      { key: 'checks', path: '/offline/authoritative-checks', allowed: canRead(permission.checks) },
      { key: 'approvals', path: '/offline/posting-approvals', allowed: canRead(permission.approvals) },
      { key: 'executions', path: '/offline/posting-executions', allowed: canRead(permission.executions) },
    ].filter(resource => resource.allowed);
    setLoadingIntents(true);
    setIntentError('');
    try {
      const results = await Promise.all(resources.map(async resource => {
        const response = await fetch(scopedUrl(resource.path, organisationId), { headers });
        const body = await response.json();
        if (!response.ok) throw new Error(payloadError(body, `Unable to load ${resource.key}`));
        return [resource.key, body] as const;
      }));
      const data = Object.fromEntries(results);
      if (requestVersion === postingRequestVersion.current && queryKey === postingQueryKeyRef.current) {
        setIntents(data.intents?.data ?? []);
        setIntentHasMore(Boolean(data.intents?.pagination?.hasMore));
        setChecks(data.checks?.data ?? []);
        setApprovals(data.approvals?.data ?? []);
        setExecutions(data.executions?.data ?? []);
      }
    } catch (e) {
      if (requestVersion === postingRequestVersion.current && queryKey === postingQueryKeyRef.current) setIntentError(e instanceof Error ? e.message : 'Unable to load posting workflow evidence');
    } finally {
      if (requestVersion === postingRequestVersion.current && queryKey === postingQueryKeyRef.current) setLoadingIntents(false);
    }
  }, [headers, organisationId, scopeReady, intentOffset, canRead, postingQueryKey]);

  useEffect(() => {
    void refresh();
    void loadIntents();
  }, [refresh, loadIntents]);

  async function validate(eventId: string) {
    const notes = (validationNotes[eventId] ?? '').trim();
    if (notes.length < 8) { setError('Enter validation notes (minimum 8 characters).'); return; }
    setBusy(eventId); setError(''); setMessage('');
    try {
      const response = await fetch(scopedUrl(`/offline/reconciliation/events/${eventId}/validate`, organisationId), { method: 'POST', headers, body: JSON.stringify({ notes }) });
      const body = await response.json();
      if (!response.ok) throw new Error(payloadError(body, 'Validation failed'));
      setMessage(`Validation ${body.data.outcome}. Status: ${body.data.status}. Ledger posting was not executed.`);
      await Promise.all([refresh(), loadIntents()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Validation failed');
    } finally {
      setBusy('');
    }
  }

  async function authoritativeCheck(intentId: string) {
    const notes = (authoritativeNotes[intentId] ?? '').trim();
    if (notes.length < 8) { setIntentError('Enter authoritative check notes (minimum 8 characters).'); return; }
    setBusy(intentId); setIntentError(''); setMessage('');
    try {
      const response = await fetch(scopedUrl(`/offline/posting-intents/${intentId}/authoritative-check`, organisationId), { method: 'POST', headers, body: JSON.stringify({ notes }) });
      const body = await response.json();
      if (!response.ok) throw new Error(payloadError(body, 'Authoritative check failed'));
      setMessage(`Authoritative checks ${body.data.outcome}. Status: ${body.data.status}. No ledger was posted.`);
      await loadIntents();
    } catch (e) {
      setIntentError(e instanceof Error ? e.message : 'Authoritative check failed');
    } finally {
      setBusy('');
    }
  }

  async function approvePosting(intentId: string, decision: 'APPROVE' | 'REJECT') {
    const approvalReason = (approvalReasons[intentId] ?? '').trim();
    if (approvalReason.length < 8) { setIntentError('Enter a posting approval reason of at least 8 characters.'); return; }
    setBusy(intentId); setIntentError(''); setMessage('');
    try {
      const response = await fetch(scopedUrl(`/offline/posting-intents/${intentId}/approval`, organisationId), { method: 'POST', headers, body: JSON.stringify({ decision, reason: approvalReason }) });
      const body = await response.json();
      if (!response.ok) throw new Error(payloadError(body, 'Posting approval failed'));
      setMessage(`Posting decision ${decision}. Intent status: ${body.data.status}. No ledger posting was executed.`);
      await loadIntents();
    } catch (e) {
      setIntentError(e instanceof Error ? e.message : 'Posting approval failed');
    } finally {
      setBusy('');
    }
  }

  async function postIntent(intentId: string) {
    setBusy(intentId); setIntentError(''); setMessage('');
    try {
      const response = await fetch(scopedUrl(`/offline/posting-intents/${intentId}/post`, organisationId), { method: 'POST', headers, body: JSON.stringify({}) });
      const body = await response.json();
      if (!response.ok) throw new Error(payloadError(body, 'Posting failed'));
      const eventType = confirmPost?.eventType;
      setMessage(eventType === 'BAR_CHECKOUT'
        ? `Bar ticket ${body.data.ticket_number ?? 'recorded'} posted. Peg volume and bottle/packaged stock committed. Tender settlement remains pending; journals are deferred to P536.`
        : `Retail sale posted. Receipt ${body.data.receipt_number ?? body.data.receiptNumber ?? 'recorded'}. Stock and sale records committed. Accounting journal remains deferred to P536.`);
      setConfirmPost(null);
      await loadIntents();
    } catch (e) {
      setIntentError(e instanceof Error ? e.message : 'Posting failed');
      setConfirmPost(null);
    } finally {
      setBusy('');
    }
  }

  async function decide(eventId: string, decision: 'APPROVE' | 'REJECT') {
    const decisionReason = (reason[eventId] ?? '').trim();
    if (decisionReason.length < 8) { setError('Enter a reason of at least 8 characters for every decision.'); return; }
    setBusy(eventId); setError(''); setMessage('');
    try {
      const response = await fetch(scopedUrl(`/offline/reconciliation/events/${eventId}/decision`, organisationId), { method: 'POST', headers, body: JSON.stringify({ decision, reason: decisionReason }) });
      const body = await response.json();
      if (!response.ok) throw new Error(payloadError(body, 'Decision failed'));
      setMessage(`${decision === 'APPROVE' ? 'Approved for review completion' : 'Rejected'} — financial posting remains disabled.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Decision failed');
    } finally {
      setBusy('');
    }
  }

  const checksForIntent = (intentId: string) => checks.find(item => item.posting_intent_id === intentId);
  const approvalForIntent = (intentId: string) => approvals.find(item => item.posting_intent_id === intentId);
  const executionForIntent = (intentId: string) => executions.find(item => item.posting_intent_id === intentId);
  const selectOrganisation = (id: string) => {
    queueRequestVersion.current += 1;
    postingRequestVersion.current += 1;
    setSelectedOrganisation(id);
    setEventOffset(0);
    setIntentOffset(0);
    setEvents([]);
    setIntents([]);
    setChecks([]);
    setApprovals([]);
    setExecutions([]);
    setError('');
    setIntentError('');
    setMessage('');
    setConfirmPost(null);
  };

  return (
    <section className="device-workspace offline-reconciliation">
      <div className="device-heading">
        <div>
          <span className="eyebrow">P530 · TRANSACTIONAL POSTING CONTROLS</span>
          <h2>Offline reconciliation</h2>
          <p>Review device events, validate evidence, run current business checks, then obtain a separate approval before any ledger posting.</p>
        </div>
        <span className="device-tag">Review does not post</span>
      </div>

      {isPlatformAdmin && (
        <div className="review-toolbar offline-tenant-scope">
          <label htmlFor="offline-tenant">Tenant organisation</label>
          <select id="offline-tenant" value={selectedOrganisation} onChange={event => selectOrganisation(event.target.value)}>
            <option value="">Select an organisation</option>
            {organisations.map(organisation => <option key={organisation.id} value={organisation.id}>{organisation.name} · {organisation.organisation_type} · {organisation.status}</option>)}
          </select>
          {organisationError && <span className="device-error">{organisationError}</span>}
        </div>
      )}

      {isPlatformAdmin && !scopeReady && <p className="review-empty">Select a tenant organisation to load its reconciliation, posting, sync and recovery records. Platform-level data is not queried without an explicit tenant scope.</p>}
      {message && <div className="device-message" role="status">{message}</div>}
      {error && <div className="device-error" role="alert">{error}</div>}

      {scopeReady && (
        <>
          <div className="review-toolbar">
            <label htmlFor="review-status">Queue status</label>
            <select id="review-status" value={status} onChange={event => { queueRequestVersion.current += 1; setStatus(event.target.value); setEventOffset(0); }}>
              <option value="REVIEW_REQUIRED">Awaiting review</option>
              <option value="CONFLICT">Conflicts</option>
              <option value="VALIDATION_FAILED">Validation failed</option>
              <option value="READY_FOR_POST">Ready for posting</option>
              <option value="APPROVED_NO_POST">Approved — not posted</option>
              <option value="POSTED">Posted</option>
              <option value="REJECTED">Rejected</option>
            </select>
            <label htmlFor="review-batch">Batch ID</label>
            <input id="review-batch" value={batchId} onChange={event => { queueRequestVersion.current += 1; setBatchId(event.target.value); setEventOffset(0); }} placeholder="Optional batch UUID" />
            <button onClick={() => void refresh()} disabled={loadingEvents}>{loadingEvents ? 'Loading…' : 'Refresh queue'}</button>
            <span className="offline-page-indicator">Page {eventOffset / 50 + 1}</span>
            <button className="device-secondary" disabled={eventOffset === 0 || loadingEvents} onClick={() => setEventOffset(offset => Math.max(0, offset - 50))}>Previous</button>
            <button className="device-secondary" disabled={!eventHasMore || loadingEvents} onClick={() => setEventOffset(offset => offset + 50)}>Next</button>
          </div>

          <div className="review-list">
            {events.length === 0
              ? <p className="review-empty">{loadingEvents ? 'Loading reconciliation events…' : 'No events match this queue and batch filter.'}</p>
              : events.map(event => (
                <article className="review-event" key={event.id}>
                  <div className="review-event-head">
                    <div>
                      <strong>{event.event_type}</strong>
                      <small>Event {event.event_id} · Sequence {event.sequence_no}</small>
                      <small>Batch {event.batch_id} · Outlet {event.outlet_id} · Device {event.device_id}</small>
                    </div>
                    <span className="device-tag">{event.status}</span>
                  </div>
                  <details>
                    <summary>View submitted payload</summary>
                    <pre>{JSON.stringify(event.payload, null, 2)}</pre>
                  </details>
                  <small>Received {new Date(event.received_at).toLocaleString()} · Submitted by {event.submitted_by}</small>
                  {event.review_reason && <small>Review reason: {event.review_reason}</small>}
                  {event.validation_id && <details open={event.validation_outcome === 'FAIL'}><summary>Structural validation evidence · {event.validation_outcome}</summary><small>Validated by {event.validator_user_id}</small><p>{event.validation_notes}</p><pre>{JSON.stringify(event.validation_checks, null, 2)}</pre></details>}
                  {event.validation_id && <p className="device-warning">Validation evidence is immutable. If the event failed or needs correction, submit a corrected source event rather than retrying this validation.</p>}
                  {event.status === 'VALIDATION_FAILED' && !event.validation_id && <p className="device-warning">This event failed structural validation. Submit a corrected source event; this event cannot be revalidated.</p>}
                  {event.status === 'APPROVED_NO_POST' && !event.validation_id && (
                    <>
                      <label htmlFor={`validation-${event.id}`}>Structural validation notes</label>
                      <textarea id={`validation-${event.id}`} value={validationNotes[event.id] ?? ''} onChange={change => setValidationNotes(value => ({ ...value, [event.id]: change.target.value }))} placeholder="Document payload, product, price, stock and payment evidence checks" />
                      <div className="review-actions"><ActionGuard action="offline.validate"><button disabled={busy === event.id} onClick={() => void validate(event.id)}>Validate event</button></ActionGuard></div>
                    </>
                  )}
                  {event.status === 'REVIEW_REQUIRED' && (event.submitted_by === currentUserId
                    ? <p className="device-warning">Maker-checker control: the submitter cannot review their own batch.</p>
                    : <>
                        <label htmlFor={`reason-${event.id}`}>Review decision reason</label>
                        <textarea id={`reason-${event.id}`} value={reason[event.id] ?? ''} onChange={change => setReason(value => ({ ...value, [event.id]: change.target.value }))} placeholder="Explain the review decision (minimum 8 characters)" />
                        <div className="review-actions">
                          <ActionGuard action="offline.review"><button disabled={busy === event.id} onClick={() => void decide(event.id, 'APPROVE')}>Approve for validation</button></ActionGuard>
                          <ActionGuard action="offline.review"><button className="device-secondary" disabled={busy === event.id} onClick={() => void decide(event.id, 'REJECT')}>Reject event</button></ActionGuard>
                        </div>
                      </>)}
                </article>
              ))}
          </div>

          <section className="review-list offline-posting-workflow">
            <div className="review-event-head">
              <div><h3>Posting governance & evidence</h3><small>Structural validation → authoritative checks → independent approval → explicit ledger posting</small></div>
            <div className="offline-intent-toolbar">
              <span className="offline-page-indicator">Page {intentOffset / 50 + 1}</span>
              <button className="device-secondary" disabled={intentOffset === 0 || loadingIntents} onClick={() => setIntentOffset(offset => Math.max(0, offset - 50))}>Previous intents</button>
              <button className="device-secondary" disabled={!intentHasMore || loadingIntents} onClick={() => setIntentOffset(offset => offset + 50)}>Next intents</button>
              <button onClick={() => void loadIntents()} disabled={loadingIntents}>{loadingIntents ? 'Loading…' : 'Refresh posting evidence'}</button>
            </div>
            </div>
            {intentError && <div className="device-error" role="alert">{intentError}</div>}
            {!canRead(permission.intents)
              ? <p className="review-empty">Your role can review events but cannot read posting intents.</p>
              : intents.length === 0
                ? <p className="review-empty">{loadingIntents ? 'Loading posting evidence…' : 'No validated posting intents found.'}</p>
                : intents.map(intent => {
                  const check = checksForIntent(intent.id);
                  const approval = approvalForIntent(intent.id);
                  const execution = executionForIntent(intent.id);
                  const cannotApprove = Boolean(currentUserId && [intent.created_by, intent.submitted_by, intent.reviewed_by, intent.validator_user_id, check?.checked_by].includes(currentUserId));
                  return (
                    <article className="review-event" key={intent.id}>
                      <div className="review-event-head">
                        <div><strong>{intent.event_type}</strong><small>Event {intent.event_id} · Structural validation {intent.outcome}</small><small>Intent {intent.id} · Created {new Date(intent.created_at).toLocaleString()}</small></div>
                        <span className="device-tag">{intent.status}</span>
                      </div>
                      <details><summary>Structural validation evidence</summary><p>{intent.notes}</p><pre>{JSON.stringify(intent.checks, null, 2)}</pre></details>
                      {check && <details open={check.outcome !== 'PASS'}><summary>Authoritative checks · {check.outcome}</summary><small>Checked {new Date(check.created_at).toLocaleString()} by {check.checked_by}</small><p>{check.notes}</p><pre>{JSON.stringify(check.checks, null, 2)}</pre></details>}
                      {approval && <div className="device-message">Posting approval: {approval.outcome} · {approval.reason} · {new Date(approval.created_at).toLocaleString()} by {approval.approved_by}</div>}
                      {execution && <div className={execution.outcome === 'POSTED' ? 'device-message' : 'device-error'}>Execution {execution.outcome}{execution.reason_code ? ` · ${execution.reason_code}` : ''}{execution.sale_id ? ` · Sale ${execution.sale_id}` : ''}{execution.bar_ticket_id ? ` · Bar ticket ${execution.bar_ticket_id}` : ''} · {new Date(execution.executed_at).toLocaleString()}</div>}
                      {intent.status === 'READY_FOR_POST' && !check && canRead(permission.checks) && (
                        <>
                          <label htmlFor={`authoritative-${intent.id}`}>Live business-check notes</label>
                          <textarea id={`authoritative-${intent.id}`} value={authoritativeNotes[intent.id] ?? ''} onChange={change => setAuthoritativeNotes(value => ({ ...value, [intent.id]: change.target.value }))} placeholder="Record current organisation, outlet, licence, price, inventory and payment evidence review" />
                          <div className="review-actions"><ActionGuard action="offline.authoritative"><button disabled={busy === intent.id} onClick={() => void authoritativeCheck(intent.id)}>Run authoritative checks</button></ActionGuard></div>
                        </>
                      )}
                      {intent.status === 'READY_FOR_POST' && check?.outcome === 'PASS' && !approval && canRead(permission.approvals) && (
                        <>
                          {cannotApprove
                            ? <p className="device-warning">Maker-checker control: the submitter, reviewer, validator, authoritative checker and intent creator cannot approve this posting.</p>
                            : <>
                                <label htmlFor={`posting-approval-${intent.id}`}>Independent posting approval reason</label>
                                <textarea id={`posting-approval-${intent.id}`} value={approvalReasons[intent.id] ?? ''} onChange={change => setApprovalReasons(value => ({ ...value, [intent.id]: change.target.value }))} placeholder="Only an independent approver may authorize this intent (minimum 8 characters)" />
                                <div className="review-actions">
                                  <ActionGuard action="offline.posting.approve"><button disabled={busy === intent.id} onClick={() => void approvePosting(intent.id, 'APPROVE')}>Approve posting intent</button></ActionGuard>
                                  <ActionGuard action="offline.posting.approve"><button className="device-secondary" disabled={busy === intent.id} onClick={() => void approvePosting(intent.id, 'REJECT')}>Reject posting intent</button></ActionGuard>
                                </div>
                              </>}
                        </>
                      )}
                      {intent.status === 'HELD' && <p className="device-warning">This intent is held by a failed validation, authoritative check, approval or posting control. Its evidence is immutable; correct the source and submit a new event.</p>}
                      {intent.status === 'AUTHORIZED_TO_POST' && !execution && (
                        <div className="review-actions">
                          {intent.event_type === 'RETAIL_SALE' || intent.event_type === 'BAR_CHECKOUT'
                            ? <ActionGuard action="offline.ledger.post"><button disabled={busy === intent.id} onClick={() => setConfirmPost({ intentId: intent.id, eventType: intent.event_type })}>Post approved {intent.event_type === 'RETAIL_SALE' ? 'retail sale' : 'bar checkout'}</button></ActionGuard>
                            : <span className="device-tag">Unsupported posting type</span>}
                        </div>
                      )}
                    </article>
                  );
                })}
          </section>

          <p className="device-warning">Posting remains staged: P527 structural validation, P528 server-authoritative checks and P529 independent approval are separate controls. P530/P531 posting is transactional and idempotent. Offline tender settlement remains pending; accounting journals and COGS are deferred to P536. Conflicts and blocked postings require separate investigation.</p>
          <OfflineSyncHealthWorkspace token={token} organisationId={organisationId} />
          {canRead('offline:recovery-read')
            ? <OfflineRecoveryWorkspace token={token} organisationId={organisationId} />
            : <p className="review-empty">Your role can view reconciliation but does not have permission to read recovery cases.</p>}
        </>
      )}

      <dialog ref={confirmDialog} className="platform-dialog offline-post-confirm" aria-labelledby="offline-post-confirm-title" onCancel={event => { event.preventDefault(); setConfirmPost(null); }}>
        <h3 id="offline-post-confirm-title">Confirm irreversible ledger posting</h3>
        <p>{confirmPost?.eventType === 'BAR_CHECKOUT'
          ? 'This will create the bar ticket and atomically consume approved peg measures and bottle/packaged stock. Payment settlement remains pending.'
          : 'This will create the retail sale and decrement approved inventory. The operation cannot be undone from this screen.'}</p>
        <div className="platform-modal-actions">
          <button type="button" className="platform-button platform-button-secondary" disabled={!!busy} onClick={() => setConfirmPost(null)}>Cancel</button>
          <button type="button" className="platform-button" disabled={!!busy || !confirmPost} onClick={() => confirmPost && void postIntent(confirmPost.intentId)}>{busy ? 'Posting…' : 'Confirm posting'}</button>
        </div>
      </dialog>
    </section>
  );
}
