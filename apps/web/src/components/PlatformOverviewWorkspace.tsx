import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Building2, ClipboardCheck, Truck, Users } from 'lucide-react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type Summary = {
  tenants: { total: number; active: number; pending: number };
  brands: { pending_profiles: number; submitted_campaigns: number };
  distributors: { pending_profiles: number };
  trade: { pending_relationships: number; submitted_orders: number };
};

export default function PlatformOverviewWorkspace({ token, onNavigate }: { token: string; onNavigate: (label: string) => void }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API}/api/v1/platform/overview`, { headers: { Authorization: `Bearer ${token}` } });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? body?.error?.code ?? `Request failed (${response.status})`);
      if (!isSummary(body?.data)) throw new Error('The platform overview returned an invalid response');
      setSummary(body.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load platform overview');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void refresh(); }, [refresh]);

  const tenantNote = summary
    ? `${summary.tenants.active} active · ${summary.tenants.pending} pending`
    : 'Live tenant status';
  const brandNote = summary
    ? `${summary.brands.pending_profiles} profiles · ${summary.brands.submitted_campaigns} campaigns awaiting review`
    : 'Live verification and campaign queue';
  const distributorNote = summary
    ? `${summary.distributors.pending_profiles} profiles awaiting review`
    : 'Live verification queue';
  const tradeNote = summary
    ? `${summary.trade.pending_relationships} relationships · ${summary.trade.submitted_orders} orders awaiting action`
    : 'Live relationship and order queues';

  return <div className="workspace-stack">
    <div className="notice"><strong>Platform overview</strong><span>Live tenant and ecosystem queues. Open a workspace to inspect records and perform its separately audited actions.</span></div>
    {error && <div className="notice" role="alert"><strong>Overview unavailable</strong><span>{error}</span></div>}
    <section className="panel">
      <div className="panel-head"><div><h2>Platform health and review queues</h2><p>{loading ? 'Refreshing live counts…' : 'Counts update from current platform records.'}</p></div><button className="device-secondary" disabled={loading} onClick={() => void refresh()}>Refresh</button></div>
      <div className="stats">
        <SummaryCard icon={<Building2/>} label="Organisations" value={summary?.tenants.total} note={tenantNote} loading={loading}/>
        <SummaryCard icon={<Building2/>} label="Brand reviews" value={summary ? summary.brands.pending_profiles + summary.brands.submitted_campaigns : undefined} note={brandNote} loading={loading}/>
        <SummaryCard icon={<Truck/>} label="Distributor reviews" value={summary?.distributors.pending_profiles} note={distributorNote} loading={loading}/>
        <SummaryCard icon={<Users/>} label="Trade actions" value={summary ? summary.trade.pending_relationships + summary.trade.submitted_orders : undefined} note={tradeNote} loading={loading}/>
      </div>
    </section>
    <section className="panel modules">
      <div className="panel-head"><div><h2>Action workspaces</h2><p>Choose a queue to inspect the records and complete available workflows.</p></div></div>
      <div className="module-grid">
        <ActionCard icon={<ClipboardCheck/>} title="Organisations & team" text="Tenant status, membership and outlet access" count={summary?.tenants.pending} countLabel="pending tenants" onClick={() => onNavigate('Organisation & Team')}/>
        <ActionCard icon={<Building2/>} title="Brand oversight" text="Profile verification and campaign review" count={summary ? summary.brands.pending_profiles + summary.brands.submitted_campaigns : undefined} countLabel="items to review" onClick={() => onNavigate('Brands')}/>
        <ActionCard icon={<Truck/>} title="Distributor oversight" text="Distributor verification before assignment" count={summary?.distributors.pending_profiles} countLabel="profiles pending" onClick={() => onNavigate('Distributors')}/>
        <ActionCard icon={<Users/>} title="Trade partners" text="Partner profiles and relationship status" count={summary ? summary.trade.pending_relationships + summary.trade.submitted_orders : undefined} countLabel="open actions" onClick={() => onNavigate('Trade Partners')}/>
        <ActionCard icon={<Building2/>} title="Platform administration" text="Tenant lifecycle and subscription plans" onClick={() => onNavigate('Platform Admin')}/>
      </div>
    </section>
  </div>;
}

function isSummary(value: unknown): value is Summary {
  if (typeof value !== 'object' || value === null) return false;
  const summary = value as Record<string, unknown>;
  return hasCounts(summary.tenants, ['total', 'active', 'pending'])
    && hasCounts(summary.brands, ['pending_profiles', 'submitted_campaigns'])
    && hasCounts(summary.distributors, ['pending_profiles'])
    && hasCounts(summary.trade, ['pending_relationships', 'submitted_orders']);
}

function hasCounts(value: unknown, keys: string[]): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const counts = value as Record<string, unknown>;
  return keys.every((key) => typeof counts[key] === 'number' && Number.isFinite(counts[key]));
}

function SummaryCard({ icon, label, value, note, loading }: { icon: ReactNode; label: string; value?: number; note: string; loading: boolean }) {
  return <div className="stat-card"><div className="stat-top"><span className="stat-icon">{icon}</span><span className="stat-label">{label}</span></div><strong>{loading ? '…' : value ?? '—'}</strong><small>{note}</small></div>;
}

function ActionCard({ icon, title, text, count, countLabel, onClick }: { icon: ReactNode; title: string; text: string; count?: number; countLabel?: string; onClick: () => void }) {
  return <button type="button" className="module-card" style={{ appearance: 'none', background: 'white', color: 'inherit', font: 'inherit', textAlign: 'left', width: '100%', cursor: 'pointer' }} onClick={onClick}>
    <span className="module-icon">{icon}</span><strong>{title}</strong><p>{text}</p>
    <span className="tag">{count === undefined ? 'Open workspace' : `${count} ${countLabel}`}</span>
  </button>;
}
