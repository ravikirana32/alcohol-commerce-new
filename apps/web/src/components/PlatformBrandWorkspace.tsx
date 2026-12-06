import { useCallback, useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type BrandProfile = {
  organisation_id: string;
  display_name: string;
  legal_name: string;
  organisation_status: string;
  brand_name: string | null;
  verification_status: string | null;
  website: string | null;
  contact_email: string | null;
};
type Campaign = {
  id: string;
  brand_name: string;
  name: string;
  objective: string;
  status: string;
  target_outlets: number;
  claims: number;
};

export default function PlatformBrandWorkspace({ token }: { token: string }) {
  const [profiles, setProfiles] = useState<BrandProfile[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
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
      const [brandProfiles, brandCampaigns] = await Promise.all([
        request('/platform/brand-portal/profiles'),
        request('/platform/brand-portal/campaigns')
      ]);
      setProfiles(brandProfiles);
      setCampaigns(brandCampaigns);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load platform brand data');
    }
  }, [request]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function reviewProfile(profile: BrandProfile, decision: 'VERIFIED' | 'REJECTED') {
    const reviewReference = window.prompt(`Review reference for ${profile.display_name}:`)?.trim();
    if (!reviewReference) return;
    if (reviewReference.length < 4) { setError('Review reference must contain at least 4 characters.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      await request(`/platform/brand-portal/profiles/${profile.organisation_id}/review`, {
        method: 'POST', body: JSON.stringify({ decision, reviewReference })
      });
      setMessage(`${profile.display_name} profile marked ${decision}.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to review brand profile');
    } finally { setBusy(false); }
  }

  async function reviewCampaign(campaign: Campaign, decision: 'APPROVED' | 'REJECTED') {
    const reviewReference = window.prompt(`Review reference for ${campaign.name}:`)?.trim();
    if (!reviewReference) return;
    if (reviewReference.length < 4) { setError('Review reference must contain at least 4 characters.'); return; }
    const legalApprovalReference = decision === 'APPROVED'
      ? window.prompt('Legal/compliance approval reference:')?.trim()
      : undefined;
    if (decision === 'APPROVED' && (!legalApprovalReference || legalApprovalReference.length < 4)) {
      setError('Approval requires a legal/compliance reference of at least 4 characters.');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      await request(`/platform/brand-portal/campaigns/${campaign.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewReference, legalApprovalReference })
      });
      setMessage(`${campaign.name} campaign marked ${decision}.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to review brand campaign');
    } finally { setBusy(false); }
  }

  return <div className="workspace-stack">
    <div className="notice"><strong>Platform brand oversight</strong><span>Review submitted brand profiles and campaigns. Campaign approval requires a separate legal/compliance reference.</span></div>
    {error && <p className="device-warning" role="alert">{error}</p>}
    {message && <p className="success-message" role="status">{message}</p>}
    <section className="panel">
      <div className="panel-head"><div><h2>Brand directory</h2><p>Cross-tenant view for platform review; profile edits remain with each brand.</p></div><button className="device-secondary" disabled={busy} onClick={() => void refresh()}>Refresh</button></div>
      <div className="table-wrap"><table><thead><tr><th>Brand</th><th>Organisation</th><th>Profile</th><th>Contact</th><th>Review</th></tr></thead><tbody>
        {profiles.map(profile => <tr key={profile.organisation_id}>
          <td><strong>{profile.brand_name || profile.display_name}</strong><small>{profile.legal_name}</small></td>
          <td>{profile.organisation_status}</td>
          <td>{profile.verification_status || 'NOT SUBMITTED'}</td>
          <td>{profile.contact_email || profile.website || '—'}</td>
          <td>{profile.verification_status === 'PENDING'
            ? <><button className="text-button" disabled={busy} onClick={() => void reviewProfile(profile, 'VERIFIED')}>Verify</button>{' '}
              <button className="text-button" disabled={busy} onClick={() => void reviewProfile(profile, 'REJECTED')}>Reject</button></>
            : '—'}</td>
        </tr>)}
        {!profiles.length && <tr><td colSpan={5}>No brand organisations found.</td></tr>}
      </tbody></table></div>
    </section>
    <section className="panel">
      <div className="panel-head"><div><h2>Campaign review queue</h2><p>Only submitted campaigns can be reviewed. Drafts must first be submitted by the owning brand.</p></div><span className="tag">{campaigns.filter(c => c.status === 'SUBMITTED').length} awaiting review</span></div>
      <div className="table-wrap"><table><thead><tr><th>Brand</th><th>Campaign</th><th>Status</th><th>Targets / claims</th><th>Review</th></tr></thead><tbody>
        {campaigns.map(campaign => <tr key={campaign.id}>
          <td>{campaign.brand_name}</td><td><strong>{campaign.name}</strong><small>{campaign.objective}</small></td>
          <td>{campaign.status}</td><td>{campaign.target_outlets} / {campaign.claims}</td>
          <td>{campaign.status === 'SUBMITTED'
            ? <><button className="text-button" disabled={busy} onClick={() => void reviewCampaign(campaign, 'APPROVED')}>Approve</button>{' '}
              <button className="text-button" disabled={busy} onClick={() => void reviewCampaign(campaign, 'REJECTED')}>Reject</button></>
            : '—'}</td>
        </tr>)}
        {!campaigns.length && <tr><td colSpan={5}>No brand campaigns found.</td></tr>}
      </tbody></table></div>
    </section>
  </div>;
}
