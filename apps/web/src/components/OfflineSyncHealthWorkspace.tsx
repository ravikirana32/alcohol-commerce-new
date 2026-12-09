import { useCallback, useEffect, useRef, useState } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type Cursor = {
  device_id: string;
  outlet_id: string;
  highest_contiguous_sequence: number;
  highest_observed_sequence: number;
  last_batch_id: string | null;
  updated_at: string;
};
type Conflict = {
  id: string;
  batch_id: string;
  device_id: string;
  incoming_event_id: string;
  incoming_sequence: number;
  existing_event_id: string | null;
  existing_sequence: number | null;
  conflict_kind: string;
  resolution_status: string;
  created_at: string;
};
type Batch = {
  id: string;
  outlet_id: string;
  device_id: string;
  event_count: number;
  status: string;
  received_at: string;
  persisted_events: number;
  awaiting_review: number;
  conflicts: number;
};

export default function OfflineSyncHealthWorkspace({ token, organisationId }: { token: string; organisationId?: string }) {
  const [cursors, setCursors] = useState<Cursor[]>([]);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const requestVersion = useRef(0);

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    setCursors([]);
    setConflicts([]);
    setBatches([]);
    try {
      const scope = organisationId ? `?organisationId=${encodeURIComponent(organisationId)}` : '';
      const response = await fetch(`${API}/api/v1/offline/sync-batches${scope}`, { headers: { Authorization: `Bearer ${token}` } });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? 'Unable to load sync health');
      if (version === requestVersion.current) {
        setBatches(body.data ?? []);
        setConflicts(body.conflicts ?? []);
        setCursors(body.cursors ?? []);
      }
    } catch (e) {
      if (version === requestVersion.current) setError(e instanceof Error ? e.message : 'Unable to load sync health');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [token, organisationId]);

  useEffect(() => {
    void load();
    return () => { requestVersion.current += 1; };
  }, [load]);

  return (
    <section className="review-list">
      <div className="review-event-head">
        <div><h3>Offline sync health & recovery</h3><small>Sequence checkpoints, replay conflicts and received batch state</small></div>
        <button onClick={() => void load()} disabled={loading}>{loading ? 'Loading…' : 'Refresh health'}</button>
      </div>
      {error && <div className="device-error" role="alert">{error}</div>}
      <div className="device-metrics">
        <div><small>Enrolled device cursors</small><strong>{cursors.length}</strong></div>
        <div><small>Open conflicts</small><strong>{conflicts.length}</strong></div>
        <div><small>Recent batches</small><strong>{batches.length}</strong></div>
        <div><small>Financial posting</small><strong>Disabled</strong></div>
      </div>

      <h4>Device sequence checkpoints</h4>
      {cursors.length === 0
        ? <p className="review-empty">{loading ? 'Loading checkpoints…' : 'No sync checkpoints have been received.'}</p>
        : cursors.map(cursor => (
          <article className="review-event" key={cursor.device_id}>
            <strong>Device {cursor.device_id}</strong>
            <small>Outlet {cursor.outlet_id}</small>
            <small>Contiguous sequence: {cursor.highest_contiguous_sequence} · Highest observed: {cursor.highest_observed_sequence}</small>
            {cursor.highest_observed_sequence > cursor.highest_contiguous_sequence && <span className="device-tag">Sequence gap requires investigation</span>}
            <small>Updated {new Date(cursor.updated_at).toLocaleString()}</small>
          </article>
        ))}

      <h4>Unresolved replay conflicts</h4>
      {conflicts.length === 0
        ? <p className="review-empty">{loading ? 'Loading conflicts…' : 'No open conflicts.'}</p>
        : conflicts.map(conflict => (
          <article className="review-event" key={conflict.id}>
            <strong>{conflict.conflict_kind}</strong>
            <small>Incoming {conflict.incoming_event_id} · sequence {conflict.incoming_sequence}</small>
            <small>Existing {conflict.existing_event_id ?? '—'} · sequence {conflict.existing_sequence ?? '—'}</small>
            <span className="device-tag">{conflict.resolution_status}</span>
            <small>Conflict {conflict.id} · {new Date(conflict.created_at).toLocaleString()}</small>
          </article>
        ))}

      <h4>Recent sync batches</h4>
      {batches.length === 0
        ? <p className="review-empty">{loading ? 'Loading sync batches…' : 'No sync batches have been received.'}</p>
        : batches.map(batch => (
          <article className="review-event" key={batch.id}>
            <strong>{batch.status}</strong>
            <small>Batch {batch.id}</small>
            <small>{batch.persisted_events}/{batch.event_count} events · awaiting review {batch.awaiting_review} · conflicts {batch.conflicts}</small>
            <small>{new Date(batch.received_at).toLocaleString()}</small>
          </article>
        ))}
      <p className="device-warning">P640 records sync acknowledgements and conflicts for recovery. Conflict resolution is manual. Received offline sales and stock events remain in review; this dashboard does not post sales, inventory, payments or accounting.</p>
    </section>
  );
}
