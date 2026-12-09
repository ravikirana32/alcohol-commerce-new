import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
const RELATIONSHIP_PAGE_SIZE = 25;

type Partner = {
  organisation_id: string;
  display_name: string;
  legal_name: string;
  organisation_type: 'BRAND' | 'DISTRIBUTOR';
  organisation_status: string;
  partner_type: string | null;
  public_name: string | null;
  profile_status: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  gstin: string | null;
  updated_at: string | null;
  latest_review_decision: 'APPROVED' | 'REJECTED' | null;
  latest_review_reference: string | null;
  latest_review_note: string | null;
  latest_reviewed_at: string | null;
  latest_reviewer_name: string | null;
};
type Relationship = {
  id: string;
  status: string;
  requested_at: string;
  requested_by_name: string | null;
  decided_at: string | null;
  decided_by_name: string | null;
  supplier_name: string;
  supplier_type: string;
  buyer_name: string;
  buyer_type: string;
};
type Overview = {
  partners: Partner[];
  relationships: Relationship[];
  relationshipPagination: { limit: number; offset: number; returned: number; total: number };
};
type ReviewTarget = { partner: Partner; decision: 'APPROVED' | 'REJECTED' };

function statusClass(status: string | null | undefined) {
  return (status || 'NOT_SUBMITTED').toLowerCase().replaceAll('_', '-');
}

function displayStatus(status: string | null | undefined) {
  return status ? status.replaceAll('_', ' ') : 'NOT SUBMITTED';
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function PlatformTradeWorkspace({ token }: { token: string }) {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [relationshipTotal, setRelationshipTotal] = useState(0);
  const [relationshipOffset, setRelationshipOffset] = useState(0);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerStatusFilter, setPartnerStatusFilter] = useState('ALL');
  const [relationshipSearch, setRelationshipSearch] = useState('');
  const [relationshipStatusFilter, setRelationshipStatusFilter] = useState('ALL');
  const [relationshipSearchDraft, setRelationshipSearchDraft] = useState('');
  const [relationshipStatusDraft, setRelationshipStatusDraft] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const [reviewReference, setReviewReference] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewError, setReviewError] = useState('');
  const reviewDialog = useRef<HTMLDialogElement>(null);
  const requestId = useRef(0);
  const dialogTitleId = useId();

  const request = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    const response = await fetch(`${API}/api/v1${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error?.message ?? body?.error?.code ?? `Request failed (${response.status})`);
    if (!body || !('data' in body)) throw new Error('The server returned an invalid response.');
    return body.data as T;
  }, [token]);

  const refresh = useCallback(async (offset: number) => {
    const currentRequestId = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({
        limit: String(RELATIONSHIP_PAGE_SIZE),
        offset: String(offset),
        relationshipStatus: relationshipStatusFilter,
        relationshipQuery: relationshipSearch
      });
      const result = await request<Overview>(`/platform/trade/overview?${query}`);
      if (!Array.isArray(result.partners) || !Array.isArray(result.relationships)
        || !Number.isInteger(result.relationshipPagination?.total)
        || !Number.isInteger(result.relationshipPagination?.offset)) {
        throw new Error('The trade oversight response is invalid.');
      }
      if (currentRequestId !== requestId.current) return;
      if (offset > 0 && offset >= result.relationshipPagination.total) {
        setRelationshipOffset(result.relationshipPagination.total === 0
          ? 0
          : Math.floor((result.relationshipPagination.total - 1) / RELATIONSHIP_PAGE_SIZE) * RELATIONSHIP_PAGE_SIZE);
        return;
      }
      setPartners(result.partners);
      setRelationships(result.relationships);
      setRelationshipTotal(result.relationshipPagination.total);
      if (result.relationshipPagination.offset !== offset) setRelationshipOffset(result.relationshipPagination.offset);
    } catch (reason) {
      if (currentRequestId === requestId.current) setError(errorMessage(reason, 'Unable to load platform trade data.'));
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [relationshipSearch, relationshipStatusFilter, request]);

  useEffect(() => { void refresh(relationshipOffset); }, [refresh, relationshipOffset]);

  useEffect(() => {
    const dialog = reviewDialog.current;
    if (!dialog) return;
    if (reviewTarget && !dialog.open) dialog.showModal();
    else if (!reviewTarget && dialog.open) dialog.close();
  }, [reviewTarget]);

  const visiblePartners = partners.filter(partner => {
    const query = partnerSearch.trim().toLowerCase();
    const matchesSearch = !query || [
      partner.public_name, partner.display_name, partner.legal_name, partner.contact_email, partner.gstin
    ].some(value => value?.toLowerCase().includes(query));
    const matchesStatus = partnerStatusFilter === 'ALL'
      || (partnerStatusFilter === 'NOT_SUBMITTED' ? !partner.profile_status : partner.profile_status === partnerStatusFilter);
    return matchesSearch && matchesStatus;
  });
  const visibleRelationships = relationships;
  const submittedCount = partners.filter(partner => partner.profile_status === 'SUBMITTED').length;
  const approvedCount = partners.filter(partner => partner.profile_status === 'APPROVED').length;
  const activeRelationships = relationships.filter(relationship => relationship.status === 'ACTIVE').length;
  const relationshipFirst = relationshipTotal === 0 ? 0 : relationshipOffset + 1;
  const relationshipLast = relationshipOffset + relationships.length;
  const relationshipPages = Math.max(1, Math.ceil(relationshipTotal / RELATIONSHIP_PAGE_SIZE));

  function openReview(partner: Partner, decision: 'APPROVED' | 'REJECTED') {
    setReviewReference('');
    setReviewNote('');
    setReviewError('');
    setReviewTarget({ partner, decision });
  }

  function closeReview() {
    if (!busy) {
      setReviewTarget(null);
      setReviewError('');
    }
  }

  function applyRelationshipFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRelationshipOffset(0);
    setRelationshipSearch(relationshipSearchDraft.trim());
    setRelationshipStatusFilter(relationshipStatusDraft);
  }

  function clearRelationshipFilters() {
    setRelationshipSearchDraft('');
    setRelationshipStatusDraft('ALL');
    setRelationshipSearch('');
    setRelationshipStatusFilter('ALL');
    setRelationshipOffset(0);
  }

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewTarget) return;
    const reference = reviewReference.trim();
    const note = reviewNote.trim();
    if (reference.length < 4 || reference.length > 120 || note.length < 3 || note.length > 2000) {
      setReviewError('Enter a review reference (4–120 characters) and note (3–2,000 characters).');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    setReviewError('');
    try {
      await request(`/platform/trade/profiles/${reviewTarget.partner.organisation_id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision: reviewTarget.decision, reviewReference: reference, reviewNote: note })
      });
      setMessage(`${reviewTarget.partner.public_name || reviewTarget.partner.display_name} profile ${reviewTarget.decision === 'APPROVED' ? 'verified' : 'rejected'}.`);
      setReviewTarget(null);
      await refresh(relationshipOffset);
    } catch (reason) {
      setReviewError(errorMessage(reason, 'Unable to review trade partner profile.'));
    } finally {
      setBusy(false);
    }
  }

  return <div className="workspace-stack platform-trade-workspace">
    <div className="notice">
      <strong>Platform trade oversight</strong>
      <span>Review submitted brand and distributor profiles. Relationship decisions remain with the supplier and buyer organisations; this workspace is read-only for relationship records.</span>
    </div>
    {error && <p className="device-warning" role="alert">{error}</p>}
    {message && <p className="success-message" role="status">{message}</p>}

    <div className="trade-oversight-stats" aria-label="Trade oversight summary">
      <div><span>Partner organisations</span><strong>{loading ? '—' : partners.length}</strong></div>
      <div><span>Profiles awaiting review</span><strong>{loading ? '—' : submittedCount}</strong></div>
      <div><span>Approved profiles</span><strong>{loading ? '—' : approvedCount}</strong></div>
      <div><span>Trade relationships</span><strong>{loading ? '—' : relationshipTotal}</strong></div>
      <div><span>Active on this page</span><strong>{loading ? '—' : activeRelationships}</strong></div>
    </div>

    <section className="panel trade-oversight-panel">
      <div className="panel-head">
        <div><h2>Trade partner profiles</h2><p>Approvals are recorded with immutable review references and decision notes.</p></div>
        <button type="button" className="device-secondary" disabled={loading || busy} onClick={() => void refresh(relationshipOffset)}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <div className="trade-filter-row">
        <label>Search partners<input aria-label="Search trade partners" value={partnerSearch} onChange={event => setPartnerSearch(event.target.value)} placeholder="Name, organisation, GSTIN or contact" /></label>
        <label>Profile status<select aria-label="Trade partner profile status" value={partnerStatusFilter} onChange={event => setPartnerStatusFilter(event.target.value)}>
          <option value="ALL">All profiles</option><option value="SUBMITTED">Submitted</option><option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option><option value="SUSPENDED">Suspended</option><option value="NOT_SUBMITTED">Not submitted</option>
        </select></label>
        <span className="trade-result-count">{visiblePartners.length} of {partners.length}</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Partner</th><th>Type</th><th>Organisation</th><th>Profile</th><th>Contact &amp; tax ID</th><th>Review action</th></tr></thead>
          <tbody>
            {visiblePartners.map(partner => <tr key={partner.organisation_id}>
              <td><strong>{partner.public_name || partner.display_name}</strong><small>{partner.legal_name}</small></td>
              <td>{partner.organisation_type}</td>
              <td><span className={`trade-status ${statusClass(partner.organisation_status)}`}>{displayStatus(partner.organisation_status)}</span></td>
              <td>
                <span className={`trade-status ${statusClass(partner.profile_status)}`}>{displayStatus(partner.profile_status)}</span>
                {partner.updated_at && <small>Updated {formatDate(partner.updated_at)}</small>}
                {partner.latest_review_decision && <>
                  <small>Last {partner.latest_review_decision.toLowerCase()} · {formatDate(partner.latest_reviewed_at)}</small>
                  {partner.latest_reviewer_name && <small>by {partner.latest_reviewer_name}</small>}
                  {partner.latest_review_reference && <small>Ref: {partner.latest_review_reference}</small>}
                  {partner.latest_review_note && <small className="trade-review-note-preview" title={partner.latest_review_note}>{partner.latest_review_note}</small>}
                </>}
              </td>
              <td>
                {partner.contact_email && <small>{partner.contact_email}</small>}
                {partner.contact_phone && <small>{partner.contact_phone}</small>}
                {partner.gstin && <small>GSTIN {partner.gstin}</small>}
                {!partner.contact_email && !partner.contact_phone && !partner.gstin && '—'}
              </td>
              <td><div className="trade-row-actions">
                {partner.profile_status === 'SUBMITTED' && <>
                  <button type="button" className="text-button" disabled={busy || loading} onClick={() => openReview(partner, 'APPROVED')}>Verify</button>
                  <button type="button" className="text-button trade-reject-button" disabled={busy || loading} onClick={() => openReview(partner, 'REJECTED')}>Reject</button>
                </>}
                {partner.profile_status !== 'SUBMITTED' && '—'}
              </div></td>
            </tr>)}
            {!loading && visiblePartners.length === 0 && <tr><td colSpan={6}>
              {partners.length ? 'No trade partners match the current search and status filter.' : 'No brand or distributor organisations found.'}
            </td></tr>}
            {loading && <tr><td colSpan={6} role="status">Loading trade partner profiles…</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    <section className="panel trade-oversight-panel">
      <div className="panel-head">
        <div><h2>Trade relationships</h2><p>Read-only cross-tenant request and decision history. Manage requests in the participating organisation workspaces.</p></div>
        <span className="tag">{relationshipTotal} relationships</span>
      </div>
      <form className="trade-filter-row" onSubmit={applyRelationshipFilters}>
        <label>Search relationships<input aria-label="Search trade relationships" value={relationshipSearchDraft} maxLength={120} onChange={event => setRelationshipSearchDraft(event.target.value)} placeholder="Supplier or buyer organisation" /></label>
        <label>Relationship status<select aria-label="Trade relationship status" value={relationshipStatusDraft} onChange={event => setRelationshipStatusDraft(event.target.value)}>
          <option value="ALL">All statuses</option><option value="PENDING">Pending</option><option value="ACTIVE">Active</option>
          <option value="REJECTED">Rejected</option><option value="SUSPENDED">Suspended</option>
        </select></label>
        <button type="submit" className="device-secondary" disabled={loading || busy}>Apply filters</button>
        <button type="button" className="device-secondary" disabled={loading || busy || (!relationshipSearchDraft && relationshipStatusDraft === 'ALL' && !relationshipSearch && relationshipStatusFilter === 'ALL')} onClick={clearRelationshipFilters}>Clear</button>
        <span className="trade-result-count">{visibleRelationships.length} on this page</span>
      </form>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Supplier</th><th>Buyer</th><th>Status</th><th>Requested</th><th>Decision recorded</th></tr></thead>
          <tbody>
            {visibleRelationships.map(relationship => <tr key={relationship.id}>
              <td><strong>{relationship.supplier_name}</strong><small>{relationship.supplier_type}</small></td>
              <td><strong>{relationship.buyer_name}</strong><small>{relationship.buyer_type}</small></td>
              <td><span className={`trade-status ${statusClass(relationship.status)}`}>{displayStatus(relationship.status)}</span></td>
              <td>{formatDate(relationship.requested_at)}{relationship.requested_by_name && <small>by {relationship.requested_by_name}</small>}</td>
              <td>{formatDate(relationship.decided_at)}{relationship.decided_by_name && <small>by {relationship.decided_by_name}</small>}</td>
            </tr>)}
            {!loading && visibleRelationships.length === 0 && <tr><td colSpan={5}>
              {relationships.length ? 'No relationships match the current search and status filter.' : 'No trade relationships found.'}
            </td></tr>}
            {loading && <tr><td colSpan={5} role="status">Loading trade relationships…</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="trade-pagination">
        <span>{loading ? 'Loading…' : `Showing ${relationshipFirst}–${relationshipLast} of ${relationshipTotal}`}</span>
        <div>
          <button type="button" className="device-secondary" disabled={loading || busy || relationshipOffset === 0}
            onClick={() => setRelationshipOffset(current => Math.max(0, current - RELATIONSHIP_PAGE_SIZE))}>Previous</button>
          <span>Page {Math.min(Math.floor(relationshipOffset / RELATIONSHIP_PAGE_SIZE) + 1, relationshipPages)} of {relationshipPages}</span>
          <button type="button" className="device-secondary" disabled={loading || busy || relationshipLast >= relationshipTotal}
            onClick={() => setRelationshipOffset(current => current + RELATIONSHIP_PAGE_SIZE)}>Next</button>
        </div>
      </div>
    </section>

    <dialog
      ref={reviewDialog}
      className="platform-dialog trade-review-dialog"
      aria-labelledby={dialogTitleId}
      onCancel={event => { event.preventDefault(); closeReview(); }}
      onClick={event => { if (event.target === event.currentTarget) closeReview(); }}
    >
      <div className="platform-dialog-content">
        <header><div><span className="eyebrow">TRADE PARTNER REVIEW</span>
          <h2 id={dialogTitleId}>{reviewTarget?.decision === 'APPROVED' ? 'Verify' : 'Reject'} partner profile</h2></div>
          <button type="button" className="platform-dialog-close" aria-label="Close dialog" disabled={busy} onClick={closeReview}>×</button></header>
        <p className="platform-modal-intro">Review <strong>{reviewTarget?.partner.public_name || reviewTarget?.partner.display_name}</strong> ({reviewTarget?.partner.organisation_type}). This decision is recorded with your reference and note.</p>
        {reviewError && <p className="trade-review-error" role="alert">{reviewError}</p>}
        <form className="trade-review-form" onSubmit={event => void submitReview(event)}>
          <label>Review reference<input autoFocus required minLength={4} maxLength={120} value={reviewReference} onChange={event => setReviewReference(event.target.value)} placeholder="Ticket, case or evidence reference" /></label>
          <label>Review note<textarea required minLength={3} maxLength={2000} value={reviewNote} onChange={event => setReviewNote(event.target.value)} placeholder="Record the evidence and decision rationale" /></label>
          <div className="platform-modal-actions">
            <button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={closeReview}>Cancel</button>
            <button type="submit" className={`platform-button ${reviewTarget?.decision === 'REJECTED' ? 'platform-button-danger' : ''}`} disabled={busy}>
              {busy ? 'Saving review…' : `Confirm ${reviewTarget?.decision === 'APPROVED' ? 'verification' : 'rejection'}`}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  </div>;
}
