import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type Distributor = {
  organisation_id: string;
  display_name: string;
  legal_name: string;
  organisation_status: string;
  public_name: string | null;
  gstin: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  verification_status: string | null;
  updated_at: string | null;
  active_assignments: number;
};
type Outlet = {
  outlet_id: string;
  outlet_code: string;
  outlet_name: string;
  buyer_organisation_id: string;
  buyer_name: string;
  buyer_type: string;
  state_code: string | null;
  district: string | null;
};
type Assignment = {
  assignment_id: string;
  outlet_id: string;
  outlet_code: string;
  outlet_name: string;
  buyer_name: string;
  buyer_type: string;
  territory_code: string | null;
  assignment_note: string | null;
  assignment_status: string;
  updated_at: string | null;
};
type ReviewTarget = { distributor: Distributor; decision: 'VERIFIED' | 'REJECTED' };
type AssignmentDraft = { outletId: string; territoryCode: string; note: string };
type RevokeTarget = { assignment: Assignment; reason: string };

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function statusClass(status: string | null | undefined) {
  return (status || 'not-submitted').toLowerCase().replaceAll('_', '-');
}

export default function PlatformDistributorWorkspace({ token }: { token: string }) {
  const [distributors, setDistributors] = useState<Distributor[]>([]);
  const [selectedDistributorId, setSelectedDistributorId] = useState('');
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [assignmentDraft, setAssignmentDraft] = useState<AssignmentDraft>({ outletId: '', territoryCode: '', note: '' });
  const [search, setSearch] = useState('');
  const [verificationFilter, setVerificationFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const [reviewReference, setReviewReference] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<RevokeTarget | null>(null);
  const [revokeError, setRevokeError] = useState('');
  const reviewDialog = useRef<HTMLDialogElement>(null);
  const revokeDialog = useRef<HTMLDialogElement>(null);
  const listRequestId = useRef(0);
  const assignmentRequestId = useRef(0);
  const dialogTitleId = useId();
  const revokeTitleId = useId();

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${API}/api/v1${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error?.message ?? body?.error?.code ?? `Request failed (${response.status})`);
    if (!body || !('data' in body)) throw new Error('The server returned an invalid response.');
    return body.data;
  }, [token]);

  const refresh = useCallback(async () => {
    const currentRequestId = ++listRequestId.current;
    setLoading(true);
    setError('');
    try {
      const result = await request('/platform/distributor-portal');
      if (!Array.isArray(result)) throw new Error('The distributor directory response is invalid.');
      if (currentRequestId === listRequestId.current) setDistributors(result);
    } catch (reason) {
      if (currentRequestId === listRequestId.current) setError(errorMessage(reason, 'Unable to load platform distributor data.'));
    } finally {
      if (currentRequestId === listRequestId.current) setLoading(false);
    }
  }, [request]);

  const loadAssignmentData = useCallback(async (organisationId: string) => {
    const currentRequestId = ++assignmentRequestId.current;
    setLoadingAssignments(true);
    try {
      const [assignmentRows, outletRows] = await Promise.all([
        request(`/platform/distributor-portal/${organisationId}/assignments`),
        request('/platform/distributor-portal/outlets')
      ]);
      if (!Array.isArray(assignmentRows) || !Array.isArray(outletRows)) {
        throw new Error('The distributor assignment response is invalid.');
      }
      if (currentRequestId === assignmentRequestId.current) {
        setAssignments(assignmentRows);
        setOutlets(outletRows);
      }
    } catch (reason) {
      if (currentRequestId === assignmentRequestId.current) setError(errorMessage(reason, 'Unable to load distributor assignments.'));
    } finally {
      if (currentRequestId === assignmentRequestId.current) setLoadingAssignments(false);
    }
  }, [request]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const dialog = reviewDialog.current;
    if (!dialog) return;
    if (reviewTarget && !dialog.open) dialog.showModal();
    else if (!reviewTarget && dialog.open) dialog.close();
  }, [reviewTarget]);

  useEffect(() => {
    const dialog = revokeDialog.current;
    if (!dialog) return;
    if (revokeTarget && !dialog.open) dialog.showModal();
    else if (!revokeTarget && dialog.open) dialog.close();
  }, [revokeTarget]);

  const selectedDistributor = distributors.find(item => item.organisation_id === selectedDistributorId) ?? null;
  const pendingProfiles = distributors.filter(item => item.verification_status === 'PENDING').length;
  const verifiedProfiles = distributors.filter(item => item.verification_status === 'VERIFIED').length;
  const activeAssignmentCount = distributors.reduce((sum, item) => sum + Number(item.active_assignments || 0), 0);
  const visibleDistributors = distributors.filter(item => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [
      item.public_name, item.display_name, item.legal_name, item.gstin, item.contact_email
    ].some(value => value?.toLowerCase().includes(query));
    const matchesStatus = verificationFilter === 'ALL'
      || (verificationFilter === 'NOT_SUBMITTED' ? !item.verification_status : item.verification_status === verificationFilter);
    return matchesSearch && matchesStatus;
  });
  const availableOutlets = outlets.filter(outlet => !assignments.some(assignment =>
    assignment.outlet_id === outlet.outlet_id
    && assignment.assignment_status === 'ACTIVE'
    && assignment.outlet_id !== assignmentDraft.outletId));

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewTarget) return;
    const reference = reviewReference.trim();
    const note = reviewNote.trim();
    if (reference.length < 4 || reference.length > 120 || note.length < 3 || note.length > 2000) {
      setReviewError('Enter a review reference (4–120 characters) and review note (3–2,000 characters).');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    setReviewError('');
    try {
      await request(`/platform/distributor-portal/${reviewTarget.distributor.organisation_id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision: reviewTarget.decision, reviewReference: reference, reviewNote: note })
      });
      setMessage(`${reviewTarget.distributor.display_name} profile marked ${reviewTarget.decision}.`);
      setReviewTarget(null);
      await refresh();
    } catch (reason) {
      setReviewError(errorMessage(reason, 'Unable to review distributor profile.'));
    } finally {
      setBusy(false);
    }
  }

  async function saveAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDistributor) return;
    if (selectedDistributor.organisation_status !== 'ACTIVE' || selectedDistributor.verification_status !== 'VERIFIED') {
      setError('Only active, verified distributors can receive outlet assignments.');
      return;
    }
    if (!assignmentDraft.outletId || assignmentDraft.note.trim().length < 3) {
      setError('Choose an active buyer outlet and enter an assignment reason.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/platform/distributor-assignments', {
        method: 'POST',
        body: JSON.stringify({
          distributorOrganisationId: selectedDistributor.organisation_id,
          outletId: assignmentDraft.outletId,
          territoryCode: assignmentDraft.territoryCode.trim() || undefined,
          assignmentNote: assignmentDraft.note.trim()
        })
      });
      setMessage('Outlet assignment saved and recorded in the distributor audit history.');
      setAssignmentDraft({ outletId: '', territoryCode: '', note: '' });
      await Promise.all([refresh(), loadAssignmentData(selectedDistributor.organisation_id)]);
    } catch (reason) {
      setError(errorMessage(reason, 'Unable to save outlet assignment.'));
    } finally {
      setBusy(false);
    }
  }

  async function revokeAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDistributor || !revokeTarget) return;
    const reason = revokeTarget.reason.trim();
    if (reason.length < 3 || reason.length > 500) {
      setRevokeError('Enter a reason between 3 and 500 characters.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    setRevokeError('');
    try {
      await request(`/platform/distributor-portal/${selectedDistributor.organisation_id}/assignments/${revokeTarget.assignment.assignment_id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
      setMessage(`Assignment to ${revokeTarget.assignment.outlet_name} was revoked and audited.`);
      setRevokeTarget(null);
      await Promise.all([refresh(), loadAssignmentData(selectedDistributor.organisation_id)]);
    } catch (reasonValue) {
      setRevokeError(errorMessage(reasonValue, 'Unable to revoke outlet assignment.'));
    } finally {
      setBusy(false);
    }
  }

  function openReview(distributor: Distributor, decision: 'VERIFIED' | 'REJECTED') {
    setReviewReference('');
    setReviewNote('');
    setReviewError('');
    setReviewTarget({ distributor, decision });
  }

  function closeReview() {
    if (!busy) { setReviewTarget(null); setReviewError(''); }
  }

  function closeRevoke() {
    if (!busy) { setRevokeTarget(null); setRevokeError(''); }
  }

  function manageAssignments(distributor: Distributor) {
    setSelectedDistributorId(distributor.organisation_id);
    setAssignments([]);
    setOutlets([]);
    setAssignmentDraft({ outletId: '', territoryCode: '', note: '' });
    setError('');
    void loadAssignmentData(distributor.organisation_id);
  }

  function editAssignment(assignment: Assignment) {
    setAssignmentDraft({
      outletId: assignment.outlet_id,
      territoryCode: assignment.territory_code ?? '',
      note: assignment.assignment_note ?? ''
    });
    document.getElementById('distributor-assignment-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return <div className="workspace-stack platform-distributor-workspace">
    <div className="notice">
      <strong>Platform distributor oversight</strong>
      <span>Review distributor verification and manage audited outlet assignments. Distributor users own their profile and order fulfilment; platform provisioning requires an active verified distributor and an active retailer/bar outlet.</span>
    </div>
    {error && <p className="device-warning" role="alert">{error}</p>}
    {message && <p className="success-message" role="status">{message}</p>}

    <div className="distributor-oversight-stats" aria-label="Distributor oversight summary">
      <div><span>Total distributors</span><strong>{loading ? '—' : distributors.length}</strong></div>
      <div><span>Profiles pending review</span><strong>{loading ? '—' : pendingProfiles}</strong></div>
      <div><span>Verified distributors</span><strong>{loading ? '—' : verifiedProfiles}</strong></div>
      <div><span>Active outlet assignments</span><strong>{loading ? '—' : activeAssignmentCount}</strong></div>
    </div>

    <section className="panel distributor-oversight-panel">
      <div className="panel-head">
        <div><h2>Distributor directory</h2><p>Cross-tenant visibility with auditable verification and outlet assignment controls.</p></div>
        <button className="device-secondary" disabled={loading || busy} onClick={() => void refresh()}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <div className="distributor-filter-row">
        <label>Search distributors<input aria-label="Search distributors" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, organisation, GSTIN or contact" /></label>
        <label>Verification status<select aria-label="Verification status" value={verificationFilter} onChange={event => setVerificationFilter(event.target.value)}>
          <option value="ALL">All profiles</option><option value="PENDING">Pending</option><option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option><option value="NOT_SUBMITTED">Not submitted</option>
        </select></label>
        <span className="distributor-result-count">{visibleDistributors.length} of {distributors.length}</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Distributor</th><th>Organisation</th><th>GSTIN</th><th>Contact</th><th>Verification</th><th>Active outlets</th><th>Actions</th></tr></thead>
          <tbody>
            {visibleDistributors.map(distributor => <tr key={distributor.organisation_id}>
              <td><strong>{distributor.public_name || distributor.display_name}</strong><small>{distributor.legal_name}</small></td>
              <td><span className={`distributor-status ${statusClass(distributor.organisation_status)}`}>{distributor.organisation_status}</span></td>
              <td>{distributor.gstin || '—'}</td>
              <td>{distributor.contact_email && <small>{distributor.contact_email}</small>}{distributor.contact_phone && <small>{distributor.contact_phone}</small>}{!distributor.contact_email && !distributor.contact_phone ? '—' : null}</td>
              <td><span className={`distributor-status ${statusClass(distributor.verification_status)}`}>{distributor.verification_status || 'NOT SUBMITTED'}</span>
                {distributor.updated_at && <small>Updated {new Date(distributor.updated_at).toLocaleDateString()}</small>}
              </td>
              <td>{distributor.active_assignments}</td>
              <td><div className="distributor-row-actions">
                {distributor.verification_status === 'PENDING' && <>
                  <button className="text-button" disabled={busy || loading} onClick={() => openReview(distributor, 'VERIFIED')}>Verify</button>
                  <button className="text-button danger" disabled={busy || loading} onClick={() => openReview(distributor, 'REJECTED')}>Reject</button>
                </>}
                <button className="text-button" disabled={busy || loading} onClick={() => manageAssignments(distributor)}>Manage outlets</button>
              </div></td>
            </tr>)}
            {!loading && visibleDistributors.length === 0 && <tr><td colSpan={7}>
              {distributors.length ? 'No distributors match the current search and verification filter.' : 'No distributor organisations found.'}
            </td></tr>}
            {loading && <tr><td colSpan={7} role="status">Loading distributor organisations…</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    {selectedDistributor && <section className="panel distributor-oversight-panel">
      <div className="panel-head">
        <div><h2>Outlet assignments · {selectedDistributor.public_name || selectedDistributor.display_name}</h2>
          <p>Assignment changes are recorded with the acting Platform Admin and a required reason.</p></div>
        <button className="device-secondary" disabled={busy || loadingAssignments} onClick={() => void loadAssignmentData(selectedDistributor.organisation_id)}>Refresh assignments</button>
      </div>
      {selectedDistributor.organisation_status !== 'ACTIVE' || selectedDistributor.verification_status !== 'VERIFIED'
        ? <p className="distributor-safety-note">Assignments can only be created or reactivated for an active, verified distributor. Existing assignments remain visible below.</p>
        : <form id="distributor-assignment-form" className="distributor-assignment-form" onSubmit={event => void saveAssignment(event)}>
          <h3>{assignments.some(item => item.outlet_id === assignmentDraft.outletId) ? 'Update or reactivate assignment' : 'Assign an outlet'}</h3>
          <label>Active retailer/bar outlet<select required aria-label="Active retailer/bar outlet" value={assignmentDraft.outletId} onChange={event => setAssignmentDraft(value => ({ ...value, outletId: event.target.value }))}>
            <option value="">Select an outlet</option>
            {availableOutlets.map(outlet => <option key={outlet.outlet_id} value={outlet.outlet_id}>{outlet.buyer_name} · {outlet.outlet_name} ({outlet.outlet_code})</option>)}
          </select></label>
          <label>Territory code (optional)<input maxLength={120} value={assignmentDraft.territoryCode} onChange={event => setAssignmentDraft(value => ({ ...value, territoryCode: event.target.value }))} placeholder="e.g. KA-BLR-NORTH" /></label>
          <label className="distributor-assignment-note">Assignment reason / note<textarea required minLength={3} maxLength={500} value={assignmentDraft.note} onChange={event => setAssignmentDraft(value => ({ ...value, note: event.target.value }))} placeholder="Record the business reason for this outlet assignment" /></label>
          <button className="platform-button" disabled={busy || loadingAssignments || !availableOutlets.length}>
            {busy ? 'Saving assignment…' : assignments.some(item => item.outlet_id === assignmentDraft.outletId) ? 'Save assignment' : 'Assign outlet'}
          </button>
          {!outlets.length && !loadingAssignments && <small>No active retailer or bar outlets are available to assign.</small>}
        </form>}
      <div className="table-wrap distributor-assignment-table">
        <table>
          <thead><tr><th>Outlet</th><th>Buyer</th><th>Territory</th><th>Status</th><th>Assignment note</th><th>Action</th></tr></thead>
          <tbody>
            {assignments.map(assignment => <tr key={assignment.assignment_id}>
              <td><strong>{assignment.outlet_name}</strong><small>{assignment.outlet_code}</small></td>
              <td>{assignment.buyer_name}<small>{assignment.buyer_type}</small></td>
              <td>{assignment.territory_code || '—'}</td>
              <td><span className={`distributor-status ${statusClass(assignment.assignment_status)}`}>{assignment.assignment_status}</span></td>
              <td>{assignment.assignment_note || '—'}</td>
              <td><div className="distributor-row-actions">
                {assignment.assignment_status !== 'REVOKED' && <button className="text-button" disabled={busy || loadingAssignments || selectedDistributor.organisation_status !== 'ACTIVE' || selectedDistributor.verification_status !== 'VERIFIED'} onClick={() => editAssignment(assignment)}>Edit</button>}
                {assignment.assignment_status === 'ACTIVE' && <button className="text-button danger" disabled={busy || loadingAssignments} onClick={() => { setRevokeError(''); setRevokeTarget({ assignment, reason: '' }); }}>Revoke</button>}
                {assignment.assignment_status === 'REVOKED' && <span>Reassign using the form above</span>}
              </div></td>
            </tr>)}
            {!loadingAssignments && assignments.length === 0 && <tr><td colSpan={6}>No outlet assignments are recorded for this distributor.</td></tr>}
            {loadingAssignments && <tr><td colSpan={6} role="status">Loading distributor outlet assignments…</td></tr>}
          </tbody>
        </table>
      </div>
    </section>}

    <dialog
      ref={reviewDialog}
      className="platform-dialog distributor-review-dialog"
      aria-labelledby={dialogTitleId}
      onCancel={event => { event.preventDefault(); closeReview(); }}
      onClick={event => { if (event.target === event.currentTarget) closeReview(); }}
    >
      <div className="platform-dialog-content">
        <header><div><span className="eyebrow">AUDITABLE REVIEW</span><h2 id={dialogTitleId}>{reviewTarget?.decision === 'VERIFIED' ? 'Verify' : 'Reject'} distributor profile</h2></div>
          <button type="button" className="platform-dialog-close" aria-label="Close dialog" disabled={busy} onClick={closeReview}>×</button></header>
        <p className="platform-modal-intro">Review <strong>{reviewTarget?.distributor.display_name}</strong> and record a reference and decision note. Profile review evidence is immutable.</p>
        {reviewError && <p className="distributor-review-error" role="alert">{reviewError}</p>}
        <form className="distributor-review-form" onSubmit={event => void submitReview(event)}>
          <label>Review reference<input autoFocus required minLength={4} maxLength={120} value={reviewReference} onChange={event => setReviewReference(event.target.value)} placeholder="Ticket, case or evidence reference" /></label>
          <label>Review note<textarea required minLength={3} maxLength={2000} value={reviewNote} onChange={event => setReviewNote(event.target.value)} placeholder="Summarise the verification evidence and decision" /></label>
          <div className="platform-modal-actions">
            <button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={closeReview}>Cancel</button>
            <button type="submit" className="platform-button" disabled={busy}>{busy ? 'Saving review…' : `Confirm ${reviewTarget?.decision === 'VERIFIED' ? 'verification' : 'rejection'}`}</button>
          </div>
        </form>
      </div>
    </dialog>

    <dialog
      ref={revokeDialog}
      className="platform-dialog distributor-review-dialog"
      aria-labelledby={revokeTitleId}
      onCancel={event => { event.preventDefault(); closeRevoke(); }}
      onClick={event => { if (event.target === event.currentTarget) closeRevoke(); }}
    >
      <div className="platform-dialog-content">
        <header><div><span className="eyebrow">ASSIGNMENT CONTROL</span><h2 id={revokeTitleId}>Revoke outlet assignment</h2></div>
          <button type="button" className="platform-dialog-close" aria-label="Close dialog" disabled={busy} onClick={closeRevoke}>×</button></header>
        <p className="platform-modal-intro">This removes the distributor’s active assignment to <strong>{revokeTarget?.assignment.outlet_name}</strong>. Order access for this outlet will stop.</p>
        {revokeError && <p className="distributor-review-error" role="alert">{revokeError}</p>}
        <form className="distributor-review-form" onSubmit={event => void revokeAssignment(event)}>
          <label>Revocation reason<textarea required minLength={3} maxLength={500} value={revokeTarget?.reason ?? ''} onChange={event => setRevokeTarget(value => value ? { ...value, reason: event.target.value } : value)} placeholder="Record why access is being removed" /></label>
          <div className="platform-modal-actions">
            <button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={closeRevoke}>Cancel</button>
            <button type="submit" className="platform-button platform-button-danger" disabled={busy}>{busy ? 'Revoking…' : 'Confirm revocation'}</button>
          </div>
        </form>
      </div>
    </dialog>
  </div>;
}
