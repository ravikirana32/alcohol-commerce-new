import { useState } from 'react';
import { Activity, Building2, ShieldCheck, SlidersHorizontal, UserRound } from 'lucide-react';
import { APP_VERSION } from '../config/version';

type SettingsUser = {
  userId?: string;
  email: string;
  displayName: string;
  isPlatformAdmin?: boolean;
  organisationId?: string | null;
  roleCode?: string | null;
  permissions?: string[];
};
type WorkspaceOption = { label: string };

export default function SettingsWorkspace({
  user,
  apiStatus,
  defaultWorkspace,
  density,
  workspaces,
  onSave
}: {
  user: SettingsUser;
  apiStatus: string;
  defaultWorkspace: string;
  density: 'comfortable' | 'compact';
  workspaces: WorkspaceOption[];
  onSave: (settings: { defaultWorkspace: string; density: 'comfortable' | 'compact' }) => void;
}) {
  const [selectedWorkspace, setSelectedWorkspace] = useState(defaultWorkspace);
  const [selectedDensity, setSelectedDensity] = useState(density);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const context = user.isPlatformAdmin
    ? 'Platform administrator'
    : user.organisationId
      ? 'Organisation member'
      : 'No active organisation';

  function save() {
    setError('');
    setMessage('');
    try {
      onSave({ defaultWorkspace: selectedWorkspace, density: selectedDensity });
      setMessage('Workspace preferences saved in this browser.');
    } catch {
      setError('Preferences could not be saved in this browser. Your current session settings are still active.');
    }
  }

  return <div className="settings-workspace">
    <header className="settings-heading panel">
      <div><span className="eyebrow">PERSONAL WORKSPACE</span><h2>Settings</h2>
        <p>Manage your browser-specific workspace preferences and review your current account context.</p></div>
      <SlidersHorizontal aria-hidden="true"/>
    </header>

    {message && <div className="settings-message" role="status">{message}</div>}
    {error && <div className="settings-error" role="alert">{error}</div>}

    <section className="settings-grid">
      <article className="panel settings-card">
        <div className="settings-card-heading"><UserRound/><div><h3>Account</h3><p>Identity and current sign-in context</p></div></div>
        <dl className="settings-details">
          <div><dt>Name</dt><dd>{user.displayName || 'Not provided'}</dd></div>
          <div><dt>Email</dt><dd>{user.email}</dd></div>
          <div><dt>Access role</dt><dd>{user.roleCode ?? (user.isPlatformAdmin ? 'PLATFORM_ADMIN' : 'Not assigned')}</dd></div>
          <div><dt>Context</dt><dd>{context}</dd></div>
          {user.organisationId && <div><dt>Organisation ID</dt><dd className="settings-id">{user.organisationId}</dd></div>}
          {user.userId && <div><dt>User ID</dt><dd className="settings-id">{user.userId}</dd></div>}
        </dl>
        <p className="settings-help">Profile and membership changes are managed in the relevant administration workspace. Password and session controls are not exposed as editable settings in this build.</p>
      </article>

      <article className="panel settings-card">
        <div className="settings-card-heading"><SlidersHorizontal/><div><h3>Workspace preferences</h3><p>Saved locally in this browser; they do not change account permissions.</p></div></div>
        <label className="settings-field">Default workspace on sign-in
          <select value={selectedWorkspace} onChange={event => setSelectedWorkspace(event.target.value)}>
            <option value="Overview">Overview</option>
            {workspaces.filter(workspace => workspace.label !== 'Overview' && workspace.label !== 'Settings').map(workspace =>
              <option key={workspace.label} value={workspace.label}>{workspace.label}</option>
            )}
          </select>
        </label>
        <fieldset className="settings-density">
          <legend>Workspace density</legend>
          <label><input type="radio" name="settings-density" value="comfortable" checked={selectedDensity === 'comfortable'} onChange={() => setSelectedDensity('comfortable')}/> Comfortable</label>
          <label><input type="radio" name="settings-density" value="compact" checked={selectedDensity === 'compact'} onChange={() => setSelectedDensity('compact')}/> Compact</label>
        </fieldset>
        <button type="button" className="primary-button settings-save" onClick={save}>Save preferences</button>
      </article>
    </section>

    <section className="panel settings-card">
      <div className="settings-card-heading"><ShieldCheck/><div><h3>Access &amp; security</h3><p>Workspace access is controlled by server-issued permissions and organisation membership.</p></div></div>
      <div className="settings-access-summary">
        <div><strong>{user.permissions?.length ?? 0}</strong><span>Granted permissions</span></div>
        <div><strong>{context}</strong><span>Current security context</span></div>
      </div>
      <details className="settings-permissions">
        <summary>View granted permissions</summary>
        {user.permissions?.length
          ? <ul>{[...user.permissions].sort().map(permission => <li key={permission}>{permission}</li>)}</ul>
          : <p>No permission codes were returned for this account.</p>}
      </details>
      <p className="settings-help">Changing browser preferences does not grant access. Use Sign out in the account menu to end this session.</p>
    </section>

    <section className="settings-status-row">
      <article className="panel"><div className="settings-card-heading"><Activity/><div><h3>Service status</h3><p>API health for this browser session</p></div></div><strong className={`settings-api-status settings-api-${apiStatus.toLowerCase()}`}>{apiStatus}</strong></article>
      <article className="panel"><div className="settings-card-heading"><Building2/><div><h3>Application</h3><p>Current client build</p></div></div><strong>AlcoSphere · {APP_VERSION}</strong></article>
    </section>

    {user.isPlatformAdmin && <p className="settings-admin-note">Platform tenant, subscription, support, and billing administration is in the separate Platform Admin workspace. No additional global configuration API is currently provided.</p>}
  </div>;
}
