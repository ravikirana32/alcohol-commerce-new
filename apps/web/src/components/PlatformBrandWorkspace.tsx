import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type BrandProfile = {
  organisation_id: string;
  display_name: string;
  legal_name: string;
  organisation_status: string;
  brand_name: string | null;
  verification_status: string | null;
  description: string | null;
  tagline: string | null;
  website: string | null;
  logo_uri: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  updated_at: string | null;
};
type Campaign = {
  id: string;
  organisation_id: string;
  brand_name: string;
  name: string;
  objective: string;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  target_outlets: number;
  claims: number;
};
type ReviewTarget =
  | { kind: 'profile'; profile: BrandProfile; decision: 'VERIFIED' | 'REJECTED' }
  | { kind: 'campaign'; campaign: Campaign; decision: 'APPROVED' | 'REJECTED' };

function messageFrom(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function statusClass(status: string | null | undefined) {
  return (status || 'not-submitted').toLowerCase().replaceAll('_', '-');
}

export default function PlatformBrandWorkspace({ token }: { token: string }) {
  const [profiles, setProfiles] = useState<BrandProfile[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [profileQuery, setProfileQuery] = useState('');
  const [profileStatus, setProfileStatus] = useState('ALL');
  const [campaignQuery, setCampaignQuery] = useState('');
  const [campaignStatus, setCampaignStatus] = useState('ALL');
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const [reviewReference, setReviewReference] = useState('');
  const [legalApprovalReference, setLegalApprovalReference] = useState('');
  const [reviewError, setReviewError] = useState('');
  const reviewDialog = useRef<HTMLDialogElement>(null);
  const requestId = useRef(0);
  const dialogTitleId = useId();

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
    const currentRequestId = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const [brandProfiles, brandCampaigns] = await Promise.all([
        request('/platform/brand-portal/profiles'),
        request('/platform/brand-portal/campaigns')
      ]);
      if (!Array.isArray(brandProfiles) || !Array.isArray(brandCampaigns)) {
        throw new Error('The server returned invalid brand oversight data.');
      }
      if (currentRequestId !== requestId.current) return;
      setProfiles(brandProfiles);
      setCampaigns(brandCampaigns);
    } catch (reason) {
      if (currentRequestId === requestId.current) setError(messageFrom(reason, 'Unable to load platform brand data.'));
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [request]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const dialog = reviewDialog.current;
    if (!dialog) return;
    if (reviewTarget && !dialog.open) dialog.showModal();
    else if (!reviewTarget && dialog.open) dialog.close();
  }, [reviewTarget]);

  const pendingProfiles = profiles.filter(profile => profile.verification_status === 'PENDING').length;
  const submittedCampaigns = campaigns.filter(campaign => campaign.status === 'SUBMITTED').length;
  const activeCampaigns = campaigns.filter(campaign => campaign.status === 'ACTIVE').length;
  const visibleProfiles = profiles.filter(profile => {
    const query = profileQuery.trim().toLowerCase();
    const matchesQuery = !query || [
      profile.brand_name, profile.display_name, profile.legal_name, profile.contact_email, profile.website
    ].some(value => value?.toLowerCase().includes(query));
    const matchesStatus = profileStatus === 'ALL'
      || (profileStatus === 'NOT_SUBMITTED' ? !profile.verification_status : profile.verification_status === profileStatus);
    return matchesQuery && matchesStatus;
  });
  const visibleCampaigns = campaigns.filter(campaign => {
    const query = campaignQuery.trim().toLowerCase();
    const matchesQuery = !query || [campaign.brand_name, campaign.name, campaign.objective]
      .some(value => value?.toLowerCase().includes(query));
    return matchesQuery && (campaignStatus === 'ALL' || campaign.status === campaignStatus);
  });

  function openReview(target: ReviewTarget) {
    setReviewReference('');
    setLegalApprovalReference('');
    setReviewError('');
    setReviewTarget(target);
  }

  function closeReview() {
    if (busy) return;
    setReviewTarget(null);
    setReviewError('');
  }

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewTarget) return;
    const reference = reviewReference.trim();
    const legalReference = legalApprovalReference.trim();
    if (reference.length < 4 || reference.length > 120) {
      setReviewError('Enter a review reference between 4 and 120 characters.');
      return;
    }
    if (reviewTarget.kind === 'campaign' && reviewTarget.decision === 'APPROVED'
      && (legalReference.length < 4 || legalReference.length > 120)) {
      setReviewError('Campaign approval requires a legal/compliance reference between 4 and 120 characters.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');
    setReviewError('');
    try {
      if (reviewTarget.kind === 'profile') {
        await request(`/platform/brand-portal/profiles/${reviewTarget.profile.organisation_id}/review`, {
          method: 'POST',
          body: JSON.stringify({ decision: reviewTarget.decision, reviewReference: reference })
        });
        setMessage(`${reviewTarget.profile.display_name} profile marked ${reviewTarget.decision}.`);
      } else {
        await request(`/platform/brand-portal/campaigns/${reviewTarget.campaign.id}/review`, {
          method: 'POST',
          body: JSON.stringify({
            decision: reviewTarget.decision,
            reviewReference: reference,
            legalApprovalReference: reviewTarget.decision === 'APPROVED' ? legalReference : undefined
          })
        });
        setMessage(`${reviewTarget.campaign.name} campaign marked ${reviewTarget.decision}.`);
      }
      setReviewTarget(null);
      await refresh();
    } catch (reason) {
      setReviewError(messageFrom(reason, 'Unable to submit brand review.'));
    } finally {
      setBusy(false);
    }
  }

  const reviewName = reviewTarget?.kind === 'profile'
    ? reviewTarget.profile.display_name
    : reviewTarget?.campaign.name;
  const campaignApproval = reviewTarget?.kind === 'campaign' && reviewTarget.decision === 'APPROVED';

  return <div className="workspace-stack platform-brand-workspace">
    <div className="notice">
      <strong>Platform brand oversight</strong>
      <span>Verify or reject pending profiles and approve or reject submitted campaigns. Brand-owned content stays read-only here; manage tenant status and team access in Organisation &amp; Team. Campaign approval requires a separate legal/compliance reference.</span>
    </div>
    {error && <p className="device-warning" role="alert">{error}</p>}
    {message && <p className="success-message" role="status">{message}</p>}

    <div className="brand-oversight-stats" aria-label="Brand oversight summary">
      <div><span>Total brands</span><strong>{loading ? '—' : profiles.length}</strong></div>
      <div><span>Profiles awaiting review</span><strong>{loading ? '—' : pendingProfiles}</strong></div>
      <div><span>Campaigns awaiting review</span><strong>{loading ? '—' : submittedCampaigns}</strong></div>
      <div><span>Active campaigns</span><strong>{loading ? '—' : activeCampaigns}</strong></div>
    </div>

    <section className="panel brand-oversight-panel">
      <div className="panel-head">
        <div><h2>Brand directory</h2><p>Cross-tenant view for platform review; profile edits remain with each brand.</p></div>
        <button className="device-secondary" disabled={loading || busy} onClick={() => void refresh()}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <div className="brand-filter-row">
        <label>Search brands<input aria-label="Search brands" value={profileQuery} onChange={event => setProfileQuery(event.target.value)} placeholder="Brand, organisation or contact" /></label>
        <label>Profile status<select aria-label="Profile status" value={profileStatus} onChange={event => setProfileStatus(event.target.value)}>
          <option value="ALL">All profiles</option><option value="PENDING">Pending</option><option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option><option value="NOT_SUBMITTED">Not submitted</option>
        </select></label>
        <span className="brand-result-count">{visibleProfiles.length} of {profiles.length}</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Brand</th><th>Organisation</th><th>Profile</th><th>Contact</th><th>Review</th></tr></thead>
          <tbody>
            {visibleProfiles.map(profile => <tr key={profile.organisation_id}>
              <td>
                <strong>{profile.brand_name || profile.display_name}</strong>
                <small>{profile.legal_name}</small>
                {profile.description && <small>{profile.description}</small>}
                {profile.tagline && <small>{profile.tagline}</small>}
                {profile.logo_uri && <small>Logo reference: {profile.logo_uri}</small>}
                {profile.website && <small><a href={profile.website} target="_blank" rel="noreferrer">{profile.website}</a></small>}
              </td>
              <td><span className={`brand-status ${statusClass(profile.organisation_status)}`}>{profile.organisation_status}</span></td>
              <td>
                <span className={`brand-status ${statusClass(profile.verification_status)}`}>{profile.verification_status || 'NOT SUBMITTED'}</span>
                {profile.updated_at && <small>Updated {new Date(profile.updated_at).toLocaleDateString()}</small>}
              </td>
              <td>{profile.contact_email && <small>{profile.contact_email}</small>}{profile.contact_phone && <small>{profile.contact_phone}</small>}{!profile.contact_email && !profile.contact_phone ? '—' : null}</td>
              <td>{profile.verification_status === 'PENDING'
                ? <div className="brand-row-actions">
                    <button className="text-button" disabled={busy || loading} onClick={() => openReview({ kind: 'profile', profile, decision: 'VERIFIED' })}>Verify</button>
                    <button className="text-button danger" disabled={busy || loading} onClick={() => openReview({ kind: 'profile', profile, decision: 'REJECTED' })}>Reject</button>
                  </div>
                : '—'}</td>
            </tr>)}
            {!loading && visibleProfiles.length === 0 && <tr><td colSpan={5}>
              {profiles.length ? 'No brands match the current search and status filters.' : 'No brand organisations found.'}
            </td></tr>}
            {loading && <tr><td colSpan={5} role="status">Loading brand organisations…</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    <section className="panel brand-oversight-panel">
      <div className="panel-head">
        <div><h2>Campaign review queue</h2><p>Only submitted campaigns can be reviewed. Drafts must first be submitted by the owning brand.</p></div>
        <span className="tag">{submittedCampaigns} awaiting review</span>
      </div>
      <div className="brand-filter-row">
        <label>Search campaigns<input aria-label="Search campaigns" value={campaignQuery} onChange={event => setCampaignQuery(event.target.value)} placeholder="Campaign, brand or objective" /></label>
        <label>Campaign status<select aria-label="Campaign status" value={campaignStatus} onChange={event => setCampaignStatus(event.target.value)}>
          <option value="ALL">All campaigns</option><option value="SUBMITTED">Submitted</option><option value="APPROVED">Approved</option><option value="ACTIVE">Active</option><option value="PAUSED">Paused</option><option value="COMPLETED">Completed</option><option value="REJECTED">Rejected</option><option value="DRAFT">Draft</option>
        </select></label>
        <span className="brand-result-count">{visibleCampaigns.length} of {campaigns.length}</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Brand</th><th>Campaign</th><th>Status</th><th>Targets / claims</th><th>Review</th></tr></thead>
          <tbody>
            {visibleCampaigns.map(campaign => <tr key={campaign.id}>
              <td>{campaign.brand_name}</td>
              <td>
                <strong>{campaign.name}</strong><small>{campaign.objective}</small>
                {(campaign.starts_at || campaign.ends_at) && <small>{campaign.starts_at ? new Date(campaign.starts_at).toLocaleDateString() : 'No start'} – {campaign.ends_at ? new Date(campaign.ends_at).toLocaleDateString() : 'No end'}</small>}
              </td>
              <td><span className={`brand-status ${statusClass(campaign.status)}`}>{campaign.status}</span></td>
              <td>{campaign.target_outlets} / {campaign.claims}</td>
              <td>{campaign.status === 'SUBMITTED'
                ? <div className="brand-row-actions">
                    <button className="text-button" disabled={busy || loading} onClick={() => openReview({ kind: 'campaign', campaign, decision: 'APPROVED' })}>Approve</button>
                    <button className="text-button danger" disabled={busy || loading} onClick={() => openReview({ kind: 'campaign', campaign, decision: 'REJECTED' })}>Reject</button>
                  </div>
                : '—'}</td>
            </tr>)}
            {!loading && visibleCampaigns.length === 0 && <tr><td colSpan={5}>
              {campaigns.length ? 'No campaigns match the current search and status filters.' : 'No brand campaigns found.'}
            </td></tr>}
            {loading && <tr><td colSpan={5} role="status">Loading campaign review queue…</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="brand-oversight-footnote">Approval records oversight evidence only. Campaign activation remains with the owning brand and requires the recorded legal approval.</p>
    </section>

    <dialog
      ref={reviewDialog}
      className="platform-dialog brand-review-dialog"
      aria-labelledby={dialogTitleId}
      onCancel={event => { event.preventDefault(); closeReview(); }}
      onClick={event => { if (event.target === event.currentTarget) closeReview(); }}
    >
      <div className="platform-dialog-content">
        <header>
          <div><span className="eyebrow">AUDITABLE REVIEW</span><h2 id={dialogTitleId}>{reviewTarget?.decision === 'REJECTED' ? 'Reject' : 'Approve'} {reviewTarget?.kind === 'profile' ? 'brand profile' : 'campaign'}</h2></div>
          <button type="button" className="platform-dialog-close" aria-label="Close dialog" disabled={busy} onClick={closeReview}>×</button>
        </header>
        <p className="platform-modal-intro">Record the review evidence for <strong>{reviewName}</strong>. This action is recorded in the platform audit history.</p>
        {reviewError && <p className="brand-review-error" role="alert">{reviewError}</p>}
        <form className="brand-review-form" onSubmit={event => void submitReview(event)}>
          <label>
            Review reference
            <input autoFocus required minLength={4} maxLength={120} value={reviewReference} onChange={event => setReviewReference(event.target.value)} placeholder="Ticket, case or evidence reference" />
          </label>
          {campaignApproval && <label>
            Legal/compliance approval reference
            <input required minLength={4} maxLength={120} value={legalApprovalReference} onChange={event => setLegalApprovalReference(event.target.value)} placeholder="Separate legal or compliance reference" />
          </label>}
          <p className="brand-review-notice">
            {reviewTarget?.kind === 'campaign'
              ? campaignApproval
                ? 'Campaign approval cannot proceed without a separate legal/compliance reference.'
                : 'Rejection returns a decision to the campaign owner; it does not activate or post any financial benefit.'
              : 'Profile verification records the platform decision; profile content remains managed by the brand.'}
          </p>
          <div className="platform-modal-actions">
            <button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={closeReview}>Cancel</button>
            <button type="submit" className="platform-button" disabled={busy}>
              {busy ? 'Saving review…' : reviewTarget?.decision === 'REJECTED' ? 'Confirm rejection' : 'Confirm approval'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  </div>;
}
