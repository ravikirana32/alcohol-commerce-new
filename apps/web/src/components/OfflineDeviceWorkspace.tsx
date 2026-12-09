import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionGuard } from '../ActionGuard';

type QueueItem = {
  id: string;
  createdAt: string;
  kind: string;
  payload: string;
  status: 'PENDING' | 'SYNCED' | 'CONFLICT';
};
const DATABASE = 'acp-device-runtime';
const STORE = 'operations';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be opened'));
    request.onblocked = () => reject(new Error('Local device storage is blocked by another open connection'));
  });
}

async function allItems(): Promise<QueueItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readonly');
    const request = transaction.objectStore(STORE).getAll();
    let rows: QueueItem[] = [];
    request.onsuccess = () => { rows = request.result as QueueItem[]; };
    request.onerror = () => reject(request.error ?? new Error('Local queue could not be read'));
    transaction.oncomplete = () => { db.close(); resolve(rows); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('Local queue read failed')); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error('Local queue read was interrupted')); };
  });
}

async function saveItem(item: QueueItem): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, 'readwrite');
    transaction.objectStore(STORE).put(item);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('Local queue write failed')); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error('Local queue write was interrupted')); };
  });
}

export default function OfflineDeviceWorkspace() {
  const [online, setOnline] = useState(navigator.onLine);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [scan, setScan] = useState('');
  const [lastScan, setLastScan] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [printTimestamp, setPrintTimestamp] = useState('');
  const scanRef = useRef<HTMLInputElement>(null);
  const pending = useMemo(() => items.filter(item => item.status === 'PENDING').length, [items]);

  const refresh = useCallback(async () => {
    setError('');
    try {
      const currentItems = await allItems();
      setItems(currentItems.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Local device storage is unavailable');
    }
  }, []);

  useEffect(() => {
    const onlineHandler = () => setOnline(true);
    const offlineHandler = () => setOnline(false);
    window.addEventListener('online', onlineHandler);
    window.addEventListener('offline', offlineHandler);
    void refresh();
    return () => {
      window.removeEventListener('online', onlineHandler);
      window.removeEventListener('offline', offlineHandler);
    };
  }, [refresh]);

  async function addDiagnostic() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await saveItem({
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        kind: 'DEVICE_DIAGNOSTIC',
        payload: JSON.stringify({ source: 'device workspace', note: 'Non-financial diagnostic event' }),
        status: 'PENDING'
      });
      await refresh();
      setMessage('Diagnostic event saved locally. It has not been sent to or acknowledged by the server.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not persist the local diagnostic event');
    } finally {
      setBusy(false);
    }
  }

  function acceptScan(event: FormEvent) {
    event.preventDefault();
    const value = scan.trim();
    if (!value) return;
    setLastScan(value);
    setScan('');
    setMessage('Scanner input captured in this page only. No product lookup, sale, or server submission was triggered.');
    scanRef.current?.focus();
  }

  function printTestPage() {
    setPrintTimestamp(new Date().toLocaleString());
    window.setTimeout(() => window.print(), 0);
  }

  return <section className="device-workspace">
    <div className="device-heading">
      <div><span className="eyebrow">P524 · LOCAL DEVICE OPERATIONS</span><h2>Offline &amp; device centre</h2>
        <p>Browser-local diagnostics, keyboard-wedge barcode input, and a browser print test. These are separate from server sync and device trust.</p></div>
      <span className={`device-status ${online ? 'is-online' : 'is-offline'}`}>{online ? 'Online' : 'Offline'}</span>
    </div>
    <div className="device-metrics">
      <div><small>Browser network state</small><strong>{online ? 'Online' : 'Offline'}</strong></div>
      <div><small>Local diagnostic queue</small><strong>{items.length}</strong></div>
      <div><small>Pending local events</small><strong>{pending}</strong></div>
      <div><small>Last barcode captured</small><strong>{lastScan || '—'}</strong></div>
    </div>
    {message && <div className="device-message" role="status">{message}</div>}
    {error && <div className="device-error" role="alert">{error}</div>}

    <div className="device-grid">
      <article className="device-card">
        <h3>Browser-local diagnostic queue</h3>
        <p>Diagnostic events are persisted in this browser’s IndexedDB. This queue does not synchronize, authorize transactions, or contain offline sales.</p>
        <ActionGuard action="devices.manage"><button type="button" disabled={busy} onClick={() => void addDiagnostic()}>{busy ? 'Saving…' : 'Add diagnostic event'}</button></ActionGuard>
        <button type="button" className="device-secondary" disabled={busy} onClick={() => void refresh()}>Refresh local queue</button>
        <div className="queue-list">{items.length === 0 ? <small>No local events recorded.</small> : items.slice(-8).reverse().map(item =>
          <div key={item.id}><span><b>{item.kind}</b><small>{new Date(item.createdAt).toLocaleString()}</small></span><em>{item.status}</em></div>
        )}</div>
      </article>

      <article className="device-card">
        <h3>Barcode scanner input</h3>
        <p>Supports keyboard-wedge scanners that type a code and send Enter. Camera/Bluetooth permissions and product lookup are not implemented here.</p>
        <ActionGuard action="devices.manage"><form onSubmit={acceptScan}>
          <label htmlFor="scanner-input">Scan or type barcode</label>
          <input id="scanner-input" ref={scanRef} value={scan} onChange={event => setScan(event.target.value)} placeholder="Focus here, then scan" autoComplete="off"/>
          <button type="submit" disabled={!scan.trim()}>Capture barcode</button>
        </form></ActionGuard>
        {lastScan && <div className="scan-result">Last captured in this page: <strong>{lastScan}</strong></div>}
      </article>

      <article className="device-card">
        <h3>Receipt printer test</h3>
        <p>Opens the browser print dialog with a dedicated test page. This does not discover printers or provide native ESC/POS, Bluetooth, or network printer control.</p>
        <button type="button" onClick={printTestPage}>Print device test page</button>
        <small>Choose a browser-configured printer as the print destination.</small>
      </article>

      <article className="device-card">
        <h3>Cash drawer &amp; device trust</h3>
        <p>Cash drawer kick, hardware pairing, secure key storage, and device-native command polling are platform integrations, not browser functions.</p>
        <span className="device-tag">Native integration not configured</span>
      </article>
    </div>
    <div className="device-printer-test" aria-hidden="true">
      <h2>AlcoSphere · Device print test</h2><p>Printer hand-off test only — no sale or payment.</p>
      <p>Printed at {printTimestamp}</p><p>Verify paper feed and output quality.</p>
    </div>
    <p className="device-warning">Safety: local diagnostics and barcode input are not synchronized or server-verified. Offline financial posting, payment capture, regulated sales, and inventory mutation remain unavailable in this workspace.</p>
  </section>;
}
