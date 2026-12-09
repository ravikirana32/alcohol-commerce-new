import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActionGuard } from '../ActionGuard';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type Device = {
  id: string;
  organisation_id?: string;
  organisation_name?: string;
  device_name: string;
  platform: string;
  status: string;
  key_fingerprint: string;
  assigned_outlet_id: string | null;
  outlet_name: string | null;
  last_attested_at: string | null;
  last_seen_at: string | null;
  last_command_at: string | null;
  health_status: string | null;
  queue_depth: number | null;
};
type Organisation = { id: string; display_name: string; status: string };
type Outlet = { id: string; name: string; status: string };
type Command = {
  id: string;
  command_type: string;
  status: string;
  reason: string;
  created_at: string;
  expires_at: string;
  acknowledged_at: string | null;
  result_code: string | null;
  result_detail: string | null;
};
type Binding = {
  id: string;
  outlet_name: string;
  binding_status: string;
  bound_at: string;
  released_at: string | null;
  bound_by_name: string;
  released_by_name: string | null;
};
type AuditEvent = {
  id: string;
  event_type: string;
  event_data: Record<string, unknown>;
  created_at: string;
  actor_name: string | null;
};
type Challenge = { challengeId: string; nonce: string; expiresAt: string; algorithm: string };
type Dialog = 'enroll' | 'attest' | 'bind' | 'unbind' | 'command' | 'revoke' | null;
const errorMessage = (payload: any, fallback: string) =>
  payload?.error?.message ?? payload?.error?.code ?? fallback;

export default function DeviceFleetWorkspace({
  token,
  isPlatformAdmin = false
}: {
  token: string;
  isPlatformAdmin?: boolean;
}) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [selectedOrganisationId, setSelectedOrganisationId] = useState('');
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [commands, setCommands] = useState<Command[]>([]);
  const [bindings, setBindings] = useState<Binding[]>([]);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [enrollment, setEnrollment] = useState({ deviceName: '', platform: 'BROWSER', publicKeyPem: '' });
  const [attestation, setAttestation] = useState({ signature: '', algorithm: 'RSA-SHA256' });
  const [outletId, setOutletId] = useState('');
  const [reason, setReason] = useState('');
  const [commandType, setCommandType] = useState('FORCE_SYNC');
  const [expiresInMinutes, setExpiresInMinutes] = useState('60');
  const detailsRequest = useRef(0);
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const selectedDevice = devices.find(device => device.id === selectedDeviceId) ?? null;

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
    setLoading(true);
    setError('');
    try {
      const path = isPlatformAdmin ? '/api/v1/devices/platform/fleet' : '/api/v1/devices/fleet';
      const [response, organisationResponse] = await Promise.all([
        request(path),
        isPlatformAdmin ? request('/api/v1/devices/platform/organisations') : Promise.resolve({ data: [] })
      ]);
      const nextDevices = (response.data ?? []) as Device[];
      const nextOrganisations = (organisationResponse.data ?? []) as Organisation[];
      setDevices(nextDevices);
      setOrganisations(nextOrganisations);
      setSelectedDeviceId(current => {
        const selected = nextDevices.find(device => device.id === current) ?? nextDevices[0];
        return selected?.id ?? '';
      });
      if (isPlatformAdmin) {
        setSelectedOrganisationId(current => nextOrganisations.some(item => item.id === current)
          ? current : (nextOrganisations[0]?.id ?? ''));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load device fleet');
    } finally {
      setLoading(false);
    }
  }, [request, isPlatformAdmin]);

  const loadDetails = useCallback(async () => {
    const requestId = ++detailsRequest.current;
    if (!selectedDeviceId) {
      setCommands([]);
      setBindings([]);
      setAudit([]);
      setDetailError('');
      return;
    }
    const selected = devices.find(device => device.id === selectedDeviceId);
    if (isPlatformAdmin && !selected?.organisation_id) {
      setCommands([]);
      setBindings([]);
      setAudit([]);
      setDetailError(selected ? 'Tenant identity is missing for this device.' : '');
      return;
    }
    setDetailError('');
    try {
      const base = isPlatformAdmin
        ? `/api/v1/devices/platform/organisations/${selected!.organisation_id}/devices/${selectedDeviceId}`
        : `/api/v1/devices/${selectedDeviceId}`;
      const [commandResponse, bindingResponse, auditResponse] = await Promise.all([
        request(`${base}/commands`),
        request(`${base}/bindings`),
        request(`${base}/audit`)
      ]);
      if (requestId !== detailsRequest.current) return;
      setCommands(commandResponse.data ?? []);
      setBindings(bindingResponse.data ?? []);
      setAudit(auditResponse.data ?? []);
    } catch (caught) {
      if (requestId !== detailsRequest.current) return;
      setDetailError(caught instanceof Error ? caught.message : 'Unable to load device history');
      setCommands([]);
      setBindings([]);
      setAudit([]);
    }
  }, [request, selectedDeviceId, isPlatformAdmin, devices]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    void loadDetails();
    return () => { detailsRequest.current += 1; };
  }, [loadDetails]);
  const runAction = async (action: string, path: string, init: RequestInit, success: string) => {
    setBusy(action);
    setError('');
    setMessage('');
    try {
      const response = await request(path, init);
      setDialog(null);
      setMessage(success);
      setReason('');
      await refresh();
      await loadDetails();
      return response;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `${action} failed`);
      return null;
    } finally {
      setBusy('');
    }
  };

  const selectDevice = (device: Device) => {
    setSelectedDeviceId(device.id);
    if (isPlatformAdmin && device.organisation_id) setSelectedOrganisationId(device.organisation_id);
  };
  const devicePath = (device: Device, action: string) => {
    const base = isPlatformAdmin
      ? `/api/v1/devices/platform/organisations/${device.organisation_id ?? ''}/devices/${device.id}`
      : `/api/v1/devices/${device.id}`;
    return `${base}/${action}`;
  };
  const loadOutlets = async (device: Device) => {
    setOutlets([]);
    setError('');
    try {
      const path = isPlatformAdmin
        ? `/api/v1/devices/platform/organisations/${device.organisation_id ?? ''}/outlets`
        : '/api/v1/devices/outlets';
      const response = await request(path);
      setOutlets((response.data ?? []) as Outlet[]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load outlets');
    }
  };

  const submitEnrollment = async (event: FormEvent) => {
    event.preventDefault();
    const path = isPlatformAdmin
      ? `/api/v1/devices/platform/organisations/${selectedOrganisationId}`
      : '/api/v1/devices';
    const result = await runAction('enroll', path, {
      method: 'POST', body: JSON.stringify(enrollment)
    }, 'Device registration request completed.');
    if (result?.data?.id) {
      setMessage(result.data.status === 'TRUSTED'
        ? 'This key is already registered and trusted. The existing trust status was retained.'
        : 'Device key registered as pending. Complete challenge-response attestation before trust or outlet assignment.');
      setSelectedDeviceId(result.data.id);
      setEnrollment({ deviceName: '', platform: 'BROWSER', publicKeyPem: '' });
    }
  };

  const beginAttestation = async (device: Device) => {
    selectDevice(device);
    setBusy('challenge');
    setError('');
    setMessage('');
    try {
      const response = await request(devicePath(device, 'challenge'), { method: 'POST', body: '{}' });
      setChallenge(response.data);
      setAttestation({ signature: '', algorithm: response.data.algorithm?.includes('ECDSA') ? 'ECDSA-SHA256' : 'RSA-SHA256' });
      setDialog('attest');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not issue device challenge');
    } finally {
      setBusy('');
    }
  };

  const submitAttestation = async (event: FormEvent) => {
    event.preventDefault();
    if (!challenge || !selectedDevice) return;
    const result = await runAction('attest', devicePath(selectedDevice, 'attest'), {
      method: 'POST',
      body: JSON.stringify({
        challengeId: challenge.challengeId,
        nonce: challenge.nonce,
        signature: attestation.signature.trim(),
        algorithm: attestation.algorithm
      })
    }, 'Device proof verified. The device is now trusted.');
    if (result) setChallenge(null);
  };

  const submitBinding = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedDevice) return;
    void runAction('bind', devicePath(selectedDevice, 'bind-outlet'), {
      method: 'POST', body: JSON.stringify({ outletId: outletId.trim(), reason: reason.trim() })
    }, 'Trusted device bound to the outlet.');
  };

  const submitUnbinding = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedDevice) return;
    void runAction('unbind', devicePath(selectedDevice, 'bind-outlet'), {
      method: 'DELETE', body: JSON.stringify({ reason: reason.trim() })
    }, 'Outlet binding released.');
  };

  const submitCommand = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedDevice) return;
    void runAction('command', devicePath(selectedDevice, 'commands'), {
      method: 'POST',
      body: JSON.stringify({ commandType, reason: reason.trim(), expiresInMinutes: Number(expiresInMinutes) })
    }, 'Command queued. Queueing is not device delivery or execution.');
  };

  const revokeDevice = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedDevice) return;
    void runAction('revoke', devicePath(selectedDevice, 'revoke'), {
      method: 'POST', body: JSON.stringify({ reason: reason.trim() })
    }, 'Device revoked. Active binding and pending commands were released/cancelled.');
  };

  const filteredDevices = devices.filter(device => {
    const matchesText = !search || [device.device_name, device.id, device.outlet_name, device.organisation_name]
      .some(value => value?.toLowerCase().includes(search.toLowerCase()));
    return matchesText && (!statusFilter || device.status === statusFilter);
  });
  const trustedCount = devices.filter(device => device.status === 'TRUSTED').length;
  const unhealthyCount = devices.filter(device => ['UNHEALTHY', 'DEGRADED'].includes(device.health_status ?? '')).length;

  return <section className="device-fleet-workspace">
    <header className="device-fleet-heading">
      <div><span className="eyebrow">P538 · P580 · P641 DEVICE SECURITY</span>
        <h2>{isPlatformAdmin ? 'Platform device fleet oversight' : 'POS device fleet'}</h2>
        <p>{isPlatformAdmin
          ? 'Review fleet health across tenants, then manage a device only within an explicitly selected and validated tenant scope.'
          : 'Enroll keys, verify device possession, bind trusted devices, queue limited commands, and inspect health and audit history.'}</p>
      </div>
      <div className="device-fleet-heading-actions">
        <ActionGuard action="devices.manage">
          <button type="button" className="device-primary" onClick={() => {
            setError(''); setEnrollment({ deviceName: '', platform: 'BROWSER', publicKeyPem: '' }); setDialog('enroll');
          }} disabled={isPlatformAdmin && !selectedOrganisationId}>Register device</button>
        </ActionGuard>
        <button type="button" className="device-secondary" disabled={loading || Boolean(busy)} onClick={() => void refresh()}>
          {loading ? 'Refreshing…' : 'Refresh fleet'}
        </button>
      </div>
    </header>

    {isPlatformAdmin && <div className="device-fleet-platform-note">Platform actions require an explicit tenant scope and are recorded against that tenant’s device audit trail. Commands remain unconfirmed until a native device integration reports back.</div>}
    {message && <div className="device-message" role="status">{message}</div>}
    {error && <div className="device-error" role="alert">{error}</div>}

    <div className="device-metrics">
      <div><small>Registered devices</small><strong>{loading ? '…' : devices.length}</strong></div>
      <div><small>Trusted</small><strong>{loading ? '…' : trustedCount}</strong></div>
      <div><small>Revoked</small><strong>{loading ? '…' : devices.filter(device => device.status === 'REVOKED').length}</strong></div>
      <div><small>Unhealthy / degraded</small><strong>{loading ? '…' : unhealthyCount}</strong></div>
    </div>

    <section className="device-fleet-panel">
      <div className="device-fleet-section-head"><div><h3>Device inventory</h3><p>Trusted status requires the device to sign a short-lived server challenge.</p></div></div>
      <div className="device-fleet-filters">
        <label>Search devices<input value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, device UUID, organisation or outlet"/></label>
        <label>Status<select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">All statuses</option><option value="PENDING">Pending</option><option value="TRUSTED">Trusted</option><option value="REVOKED">Revoked</option></select></label>
      </div>
      {loading ? <p className="review-empty">Loading device inventory…</p> : filteredDevices.length === 0
        ? <p className="review-empty">{devices.length ? 'No devices match these filters.' : 'No devices are registered in this scope.'}</p>
        : <div className="device-fleet-table-wrap"><table className="device-fleet-table">
          <thead><tr>{isPlatformAdmin && <th>Organisation</th>}<th>Device</th><th>Status</th><th>Outlet</th><th>Health / queue</th><th>Attested / last seen</th><th>Actions</th></tr></thead>
          <tbody>{filteredDevices.map(device => <tr key={device.id} className={selectedDeviceId === device.id ? 'selected' : ''}>
            {isPlatformAdmin && <td>{device.organisation_name ?? '—'}</td>}
            <td><button type="button" className="device-name-button" onClick={() => selectDevice(device)}>{device.device_name}</button><small>{device.platform} · {device.id}</small><small>Key fingerprint · {device.key_fingerprint.slice(0, 20)}…</small></td>
            <td><StatusBadge status={device.status}/></td>
            <td>{device.outlet_name ?? 'Not assigned'}<small>{device.assigned_outlet_id ?? ''}</small></td>
            <td><StatusBadge status={device.health_status ?? 'NO REPORT'}/><small>Queue depth: {device.queue_depth ?? '—'}</small></td>
            <td>Attested: {formatDate(device.last_attested_at)}<small>Seen: {formatDate(device.last_seen_at)}</small></td>
            <td><div className="device-row-actions">
              {device.status === 'PENDING' && <ActionGuard action="devices.manage"><button className="device-secondary" disabled={Boolean(busy)} onClick={() => void beginAttestation(device)}>{busy === 'challenge' && selectedDeviceId === device.id ? 'Preparing…' : 'Verify key'}</button></ActionGuard>}
              <button className="device-secondary" onClick={() => selectDevice(device)}>Details</button>
            </div></td>
          </tr>)}</tbody>
        </table></div>}
    </section>

    {selectedDevice && <section className="device-fleet-panel">
      <div className="device-fleet-section-head">
        <div><h3>{selectedDevice.device_name} · Device details</h3><p>{selectedDevice.id} · {selectedDevice.platform} · {selectedDevice.status}</p></div>
        {selectedDevice.status === 'TRUSTED' && <div className="device-row-actions">
          <ActionGuard action="devices.manage"><button className="device-secondary" onClick={() => { setOutletId(''); setReason(''); setError(''); void loadOutlets(selectedDevice); setDialog('bind'); }}>Bind to outlet</button></ActionGuard>
          {selectedDevice.assigned_outlet_id && <ActionGuard action="devices.manage"><button className="device-secondary" onClick={() => { setReason(''); setError(''); setDialog('unbind'); }}>Unbind</button></ActionGuard>}
          <ActionGuard action="devices.manage"><button className="device-secondary" onClick={() => { setReason(''); setError(''); setDialog('command'); }}>Queue command</button></ActionGuard>
          <ActionGuard action="devices.manage"><button className="device-danger" onClick={() => { setReason(''); setError(''); setDialog('revoke'); }}>Revoke</button></ActionGuard>
        </div>}
      </div>
      {detailError && <div className="device-error" role="alert">{detailError}</div>}
      <div className="device-fleet-detail-grid">
          <DetailList title="Remote command history" empty="No commands have been queued." items={commands.map(command => ({
            title: `${command.command_type} · ${command.status}`,
            detail: `${command.reason} · expires ${formatDate(command.expires_at)}`,
            meta: command.acknowledged_at
              ? `Admin acknowledgement ${formatDate(command.acknowledged_at)} · ${command.result_code ?? ''}${command.result_detail ? ` · ${command.result_detail}` : ''}`
              : `Queued ${formatDate(command.created_at)}`
          }))}/>
          <DetailList title="Outlet binding history" empty="No outlet bindings have been recorded." items={bindings.map(binding => ({
            title: `${binding.outlet_name} · ${binding.binding_status}`,
            detail: `Bound by ${binding.bound_by_name} · ${formatDate(binding.bound_at)}`,
            meta: binding.released_at ? `Released by ${binding.released_by_name ?? '—'} · ${formatDate(binding.released_at)}` : 'Current binding'
          }))}/>
          <DetailList title="Append-only device audit" empty="No device audit events recorded." items={audit.map(event => ({
            title: `${event.event_type} · ${event.actor_name ?? 'system'}`,
            detail: JSON.stringify(event.event_data ?? {}),
            meta: formatDate(event.created_at)
          }))}/>
      </div>
      <p className="device-fleet-note">A command status marked ACKNOWLEDGED is an administrator-recorded acknowledgement, not cryptographic proof that a device executed the command. Do not treat queued commands as delivered.</p>
    </section>}

    <p className="device-warning">Device enrollment and command delivery are not device-native integrations. The device must keep its private key in platform secure storage and sign the challenge; the server receives the public key and one-time signature, never the private key. No remote wipe, payment, sale, inventory, financial posting, or alcohol transaction is available here. Offline financial posting and payment capture remain disabled.</p>

    <WorkflowDialog open={Boolean(dialog)} title={dialogTitle(dialog)} error={error} onClose={() => {
      if (busy) return;
      setDialog(null); setError('');
    }}>
      {dialog === 'enroll' && <form className="device-fleet-form" onSubmit={event => void submitEnrollment(event)}>
        <p>Register the device’s public key only. Generate and retain the private key on the trusted device; do not paste or upload a private key.</p>
        {isPlatformAdmin && <label>Tenant organisation<select required value={selectedOrganisationId} onChange={event => setSelectedOrganisationId(event.target.value)}><option value="">Select tenant organisation</option>{organisations.map(organisation => <option key={organisation.id} value={organisation.id}>{organisation.display_name} · {organisation.status}</option>)}</select></label>}
        <label>Device name<input required minLength={2} maxLength={120} value={enrollment.deviceName} onChange={event => setEnrollment(current => ({ ...current, deviceName: event.target.value }))}/></label>
        <label>Platform<select value={enrollment.platform} onChange={event => setEnrollment(current => ({ ...current, platform: event.target.value }))}>{['IOS','ANDROID','WINDOWS','MACOS','LINUX','BROWSER'].map(value => <option key={value}>{value}</option>)}</select></label>
        <label>SPKI PEM public key<textarea required minLength={80} maxLength={12000} value={enrollment.publicKeyPem} onChange={event => setEnrollment(current => ({ ...current, publicKeyPem: event.target.value }))} placeholder="-----BEGIN PUBLIC KEY-----"/></label>
        <DialogActions busy={Boolean(busy)} label={busy === 'enroll' ? 'Registering…' : 'Register pending device'} onCancel={() => setDialog(null)}/>
      </form>}
      {dialog === 'attest' && challenge && selectedDevice && <form className="device-fleet-form" onSubmit={event => void submitAttestation(event)}>
        <p>Have the registered device sign the exact nonce using its private key, then submit the base64 signature before the challenge expires.</p>
        <div className="device-challenge"><span>Nonce</span><code>{challenge.nonce}</code><span>Challenge ID · expires {formatDate(challenge.expiresAt)}</span><code>{challenge.challengeId}</code></div>
        <label>Signature algorithm<select value={attestation.algorithm} onChange={event => setAttestation(current => ({ ...current, algorithm: event.target.value }))}><option>RSA-SHA256</option><option>ECDSA-SHA256</option></select></label>
        <label>Device signature (base64)<textarea required minLength={20} maxLength={2000} value={attestation.signature} onChange={event => setAttestation(current => ({ ...current, signature: event.target.value }))}/></label>
        <DialogActions busy={Boolean(busy)} label={busy === 'attest' ? 'Verifying…' : 'Verify device signature'} onCancel={() => { setDialog(null); setChallenge(null); }}/>
      </form>}
      {dialog === 'bind' && <form className="device-fleet-form" onSubmit={submitBinding}>
        <p>Only a trusted device and an outlet belonging to this organisation can be bound.</p>
        <label>Outlet<select required value={outletId} onChange={event => setOutletId(event.target.value)}><option value="">Select outlet</option>{outlets.map(outlet => <option key={outlet.id} value={outlet.id}>{outlet.name} · {outlet.status}</option>)}</select></label>
        <ReasonField value={reason} onChange={setReason} label="Binding reason"/>
        <DialogActions busy={Boolean(busy)} label={busy === 'bind' ? 'Binding…' : 'Bind device'} onCancel={() => setDialog(null)}/>
      </form>}
      {dialog === 'unbind' && <form className="device-fleet-form" onSubmit={submitUnbinding}>
        <p>This releases the current outlet assignment; it does not revoke the device key.</p>
        <ReasonField value={reason} onChange={setReason} label="Unbinding reason"/>
        <DialogActions busy={Boolean(busy)} label={busy === 'unbind' ? 'Releasing…' : 'Release binding'} onCancel={() => setDialog(null)}/>
      </form>}
      {dialog === 'command' && <form className="device-fleet-form" onSubmit={submitCommand}>
        <p>Only allow-listed operational commands are available. Queueing does not establish delivery or execution.</p>
        <label>Command<select value={commandType} onChange={event => setCommandType(event.target.value)}><option value="FORCE_SYNC">Force sync</option><option value="CONFIG_REFRESH">Configuration refresh</option><option value="LOCK_SESSION">Lock session</option></select></label>
        <label>Expires in minutes<input type="number" min="1" max="1440" step="1" required value={expiresInMinutes} onChange={event => setExpiresInMinutes(event.target.value)}/></label>
        <ReasonField value={reason} onChange={setReason} label="Command reason"/>
        <DialogActions busy={Boolean(busy)} label={busy === 'command' ? 'Queueing…' : 'Queue command'} onCancel={() => setDialog(null)}/>
      </form>}
      {dialog === 'revoke' && <form className="device-fleet-form" onSubmit={revokeDevice}>
        <p>Revocation is permanent for this key. It cancels pending commands and releases any active outlet binding.</p>
        <ReasonField value={reason} onChange={setReason} label="Revocation reason"/>
        <DialogActions busy={Boolean(busy)} label={busy === 'revoke' ? 'Revoking…' : 'Revoke device'} onCancel={() => setDialog(null)}/>
      </form>}
    </WorkflowDialog>
  </section>;
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`device-fleet-status device-fleet-${status.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`}>{status.replaceAll('_', ' ')}</span>;
}
function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : '—';
}
function DetailList({ title, empty, items }: { title: string; empty: string; items: Array<{ title: string; detail: string; meta: string }> }) {
  return <section className="device-fleet-detail">
    <h4>{title}</h4>
    {!items.length ? <p className="review-empty">{empty}</p> : <ul>{items.map((item, index) =>
      <li key={`${item.title}-${index}`}><strong>{item.title}</strong><span>{item.detail}</span><small>{item.meta}</small></li>
    )}</ul>}
  </section>;
}
function ReasonField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <label>{label}<textarea required minLength={8} maxLength={500} value={value} onChange={event => onChange(event.target.value)} placeholder="At least 8 characters"/></label>;
}
function DialogActions({ busy, label, onCancel }: { busy: boolean; label: string; onCancel: () => void }) {
  return <div className="device-fleet-dialog-actions">
    <button type="button" className="device-secondary" disabled={busy} onClick={onCancel}>Cancel</button>
    <button type="submit" className="device-primary" disabled={busy}>{label}</button>
  </div>;
}
function WorkflowDialog({
  open,
  title,
  error,
  onClose,
  children
}: {
  open: boolean;
  title: string;
  error: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open, ref]);
  return <dialog ref={ref} className="device-fleet-dialog" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
    if (event.target === ref.current) onClose();
  }}>
    <header><div><span className="eyebrow">DEVICE WORKFLOW</span><h3>{title}</h3></div><button type="button" aria-label="Close dialog" onClick={onClose}>×</button></header>
    {error && <div className="device-error" role="alert">{error}</div>}
    {children}
  </dialog>;
}
function dialogTitle(dialog: Dialog) {
  if (dialog === 'enroll') return 'Register a device public key';
  if (dialog === 'attest') return 'Verify device possession';
  if (dialog === 'bind') return 'Bind trusted device to outlet';
  if (dialog === 'unbind') return 'Release outlet binding';
  if (dialog === 'command') return 'Queue a remote command';
  if (dialog === 'revoke') return 'Revoke device trust';
  return '';
}
