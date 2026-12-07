import { FormEvent, useState } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';

export default function InvitationAcceptancePage({ initialToken }: { initialToken: string }) {
  const [invitationToken, setInvitationToken] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(false);

  async function acceptInvitation(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${API}/api/v1/organisation/invitations/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: invitationToken.trim(), password })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? payload?.error?.code ?? `Invitation acceptance failed (${response.status})`);
      }
      setAccepted(true);
      window.history.replaceState(null, '', window.location.pathname);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Invitation acceptance failed.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="invitation-page">
    <section className="invitation-card" aria-labelledby="invitation-heading">
      <div className="login-brand"><div className="brand-mark">A</div><div><strong>AlcoSphere</strong><small>Commerce platform</small></div></div>
      {accepted ? <>
        <h1 id="invitation-heading">Invitation accepted</h1>
        <p>Your tenant administrator membership is active. If the tenant is still pending or suspended, the platform administrator must activate it before you can sign in to that organisation.</p>
        <a className="login-submit invitation-login-link" href="/">Continue to sign in</a>
      </> : <>
        <h1 id="invitation-heading">Accept your invitation</h1>
        <p>Set a password to activate the organisation membership. If you already have an account, enter its current password.</p>
        <form onSubmit={(event) => void acceptInvitation(event)}>
          <label htmlFor="invitation-token">One-time invitation token</label>
          <textarea id="invitation-token" required minLength={32} maxLength={128} value={invitationToken} onChange={(event) => setInvitationToken(event.target.value)} />
          <label htmlFor="invitation-password">Password</label>
          <input id="invitation-password" required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <label htmlFor="invitation-password-confirm">Confirm password</label>
          <input id="invitation-password-confirm" required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          {error && <p className="invitation-error" role="alert">{error}</p>}
          <button className="login-submit" type="submit" disabled={busy}>{busy ? 'Accepting…' : 'Accept invitation'}</button>
        </form>
        <p className="invitation-foot">Invitation tokens are single-use and expire. Contact the platform administrator if the token is expired or revoked.</p>
      </>}
    </section>
  </main>;
}
