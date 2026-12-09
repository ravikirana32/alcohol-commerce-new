import { FormEvent, useEffect, useRef, useState } from 'react';
import POSWorkspace from './components/POSWorkspace';
import ShiftWorkspace from './components/ShiftWorkspace';
import RetailSalesWorkspace from './components/RetailSalesWorkspace';
import BarTicketsWorkspace from './components/BarTicketsWorkspace';
import BarServiceWorkspace from './components/BarServiceWorkspace';
import InventoryWorkspace from './components/InventoryWorkspace';
import InventoryReconciliationWorkspace from './components/InventoryReconciliationWorkspace';
import OrganisationWorkspace from './components/OrganisationWorkspace';
import CatalogueWorkspace from './components/CatalogueWorkspace';
import PromotionsWorkspace from './components/PromotionsWorkspace';
import BarMenuWorkspace from './components/BarMenuWorkspace';
import ProcurementWorkspace from './components/ProcurementWorkspace';
import OfflineDeviceWorkspace from './components/OfflineDeviceWorkspace';
import DeviceFleetWorkspace from './components/DeviceFleetWorkspace';
import OfflineReconciliationWorkspace from './components/OfflineReconciliationWorkspace';
import ExciseComplianceWorkspace from './components/ExciseComplianceWorkspace';
import TaxPricingWorkspace from './components/TaxPricingWorkspace';
import FinanceAutomationWorkspace from './components/FinanceAutomationWorkspace';
import TradePortalWorkspace from './components/TradePortalWorkspace';
import BrandPortalWorkspace from './components/BrandPortalWorkspace';
import DistributorPortalWorkspace from './components/DistributorPortalWorkspace';
import PlatformBrandWorkspace from './components/PlatformBrandWorkspace';
import PlatformDistributorWorkspace from './components/PlatformDistributorWorkspace';
import PlatformOrganisationWorkspace from './components/PlatformOrganisationWorkspace';
import PlatformTradeWorkspace from './components/PlatformTradeWorkspace';
import PlatformOverviewWorkspace from './components/PlatformOverviewWorkspace';
import CustomerExperienceWorkspace from './components/CustomerExperienceWorkspace';
import ReportsWorkspace from './components/ReportsWorkspace';
import PlatformAdminWorkspace from './components/PlatformAdminWorkspace';
import SettingsWorkspace from './components/SettingsWorkspace';
import InvitationAcceptancePage from './components/InvitationAcceptancePage';
import { APP_VERSION } from './config/version';
import { PermissionProvider } from './ActionGuard';
import {
  LayoutDashboard, Store, Wine, Package, Building2, Truck, Users,
  BarChart3, ShieldCheck, Settings, CircleHelp, Menu, Search,
  ArrowUpRight, Activity, Boxes, ReceiptText, ClipboardCheck, LogOut,
  LockKeyhole, Mail, AlertCircle
} from 'lucide-react';

const navigation = [
  { label: 'Overview', icon: LayoutDashboard, group: 'Workspace' },
  { label: 'Platform Admin', icon: ShieldCheck, group: 'Platform' },
  { label: 'Retail POS', icon: Store, group: 'Operations' },
  { label: 'Bar POS', icon: Wine, group: 'Operations' },
  { label: 'Shift Management', icon: ClipboardCheck, group: 'Operations' },
  { label: 'Sales & Refunds', icon: ReceiptText, group: 'Operations' },
  { label: 'Bar Tickets & Refunds', icon: Wine, group: 'Operations' },
  { label: 'Bar Menu & Recipes', icon: Wine, group: 'Operations' },
  { label: 'Tables & KOT', icon: ClipboardCheck, group: 'Operations' },
  { label: 'Inventory Control', icon: Boxes, group: 'Operations' },
  { label: 'Organisation & Team', icon: Users, group: 'Administration' },
  { label: 'Products', icon: Package, group: 'Operations' },
  { label: 'Promotions', icon: ReceiptText, group: 'Operations' },
  { label: 'Inventory', icon: Boxes, group: 'Operations' },
  { label: 'Procurement', icon: Truck, group: 'Operations' },
  { label: 'Offline & Devices', icon: Activity, group: 'Operations' },
  { label: 'Offline Reconciliation', icon: ClipboardCheck, group: 'Operations' },
  { label: 'Brands', icon: Building2, group: 'Ecosystem' },
  { label: 'Distributors', icon: Truck, group: 'Ecosystem' },
  { label: 'Trade Partners', icon: Users, group: 'Ecosystem' },
  { label: 'CRM & Loyalty', icon: Users, group: 'Customers' },
  { label: 'Reports', icon: BarChart3, group: 'Insights' },
  { label: 'Compliance', icon: ShieldCheck, group: 'Administration' },
  { label: 'Tax & Pricing', icon: ReceiptText, group: 'Administration' },
  { label: 'Finance & Accounting', icon: BarChart3, group: 'Administration' },
  { label: 'Settings', icon: Settings, group: 'Administration' }
];

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
const DEFAULT_WORKSPACE_KEY = 'acp_default_workspace';
const WORKSPACE_DENSITY_KEY = 'acp_workspace_density';

function readStoredPreference(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

const navigationPermissions: Record<string, string[]> = {
  'Platform Admin': ['platform:manage'],
  'Retail POS': ['retail:billing', 'retail:sell', 'retail:manage'],
  'Bar POS': ['bar:billing', 'bar:sell', 'bar:manage'],
  'Shift Management': ['shift:read', 'shift:manage'],
  'Sales & Refunds': ['retail:read', 'retail:billing', 'retail:refund'],
  'Bar Tickets & Refunds': ['bar:read', 'bar:billing', 'bar:refund'],
  'Bar Menu & Recipes': ['catalogue:read', 'catalogue:manage'],
  'Tables & KOT': ['bar:read', 'bar:sell', 'bar:manage'],
  'Inventory Control': ['inventory:read', 'inventory:manage', 'inventory:adjust'],
  'Organisation & Team': ['organisation:read', 'organisation:manage', 'user:read', 'user:manage'],
  'Products': ['catalogue:read', 'catalogue:manage'],
  'Promotions': ['catalogue:read', 'catalogue:manage'],
  'Inventory': ['inventory:read', 'inventory:manage'],
  'Procurement': ['procurement:read', 'procurement:manage'],
  'Offline & Devices': ['device:read', 'device:manage', 'device:fleet:read', 'device:fleet:manage'],
  'Offline Reconciliation': ['offline:read', 'offline:review', 'offline:manage', 'offline:ledger-read'],
  'Brands': ['brand:read', 'brand:manage'],
  'Distributors': ['distributor:read', 'distributor:manage', 'distribution:manage'],
  'Trade Partners': ['trade:read', 'trade:manage', 'trade:visit'],
  'CRM & Loyalty': ['crm:read', 'crm:manage'],
  'Reports': ['reports:read', 'analytics:read', 'brand:analytics:read'],
  'Compliance': ['excise:read', 'excise:evaluate', 'licence:read', 'licence:manage'],
  'Tax & Pricing': ['tax:read', 'tax:manage-prices', 'tax:manage-products'],
  'Finance & Accounting': ['finance:read', 'finance:view', 'finance:manage', 'finance:period:close'],
};

type AuthUser = { userId?: string; email: string; displayName: string; isPlatformAdmin?: boolean; organisationId?: string | null; roleCode?: string | null; permissions?: string[] };
function canAccess(label: string, user: AuthUser): boolean {
  if (label === 'Overview' || label === 'Settings') return true;
  const required = navigationPermissions[label] ?? [];
  const granted = new Set(user.permissions ?? []);
  return required.some((permission) => granted.has(permission));
}


function App() {
  const [active, setActive] = useState('Overview');
  const [defaultWorkspace, setDefaultWorkspace] = useState(() => {
    const stored = readStoredPreference(DEFAULT_WORKSPACE_KEY, 'Overview');
    return stored === 'Settings' ? 'Overview' : stored;
  });
  const [workspaceDensity, setWorkspaceDensity] = useState<'comfortable' | 'compact'>(() =>
    readStoredPreference(WORKSPACE_DENSITY_KEY, 'comfortable') === 'compact' ? 'compact' : 'comfortable');
  const [apiStatus, setApiStatus] = useState('Checking');
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem('acp_access_token'));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const defaultWorkspaceAppliedFor = useRef<string | null>(null);

  useEffect(() => {
    fetch(`${API}/api/health/live`)
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then(() => setApiStatus('Connected'))
      .catch(() => setApiStatus('Unavailable'));
  }, []);

  useEffect(() => {
    if (window.location.pathname === '/accept-invitation') {
      setAuthChecked(true);
      return;
    }
    if (!token) { setAuthChecked(true); return; }
    setAuthChecked(false);
    fetch(`${API}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error('Session expired');
        const payload = await response.json();
        setUser(payload.data);
      })
      .catch(() => {
        sessionStorage.removeItem('acp_access_token');
        setToken(null);
      })
      .finally(() => setAuthChecked(true));
  }, [token]);

  useEffect(() => {
    if (!user) {
      defaultWorkspaceAppliedFor.current = null;
      return;
    }
    if (!user.userId || defaultWorkspaceAppliedFor.current === user.userId) return;
    defaultWorkspaceAppliedFor.current = user.userId;
    if (defaultWorkspace !== 'Settings' && canAccess(defaultWorkspace, user)) setActive(defaultWorkspace);
    else setDefaultWorkspace('Overview');
  }, [user, defaultWorkspace]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const logout = async () => {
    if (token) {
      try { await fetch(`${API}/api/v1/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }); } catch { /* local logout still proceeds */ }
    }
    sessionStorage.removeItem('acp_access_token');
    setToken(null);
    setUser(null);
  };

  if (window.location.pathname === '/accept-invitation') {
    return <InvitationAcceptancePage initialToken={window.location.hash.slice(1)} />;
  }
  if (!authChecked) return <div className="auth-loading">Loading secure workspace…</div>;
  if (!token || !user) return <Login apiStatus={apiStatus} onLogin={(newToken, profile) => {
    setAuthChecked(false);
    sessionStorage.setItem('acp_access_token', newToken);
    setToken(newToken);
    setUser(profile);
  }}/>;

  const allowedNavigation = navigation.filter((item) => canAccess(item.label, user));
  const groups = [...new Set(allowedNavigation.map((item) => item.group))];
  const activeAllowed = allowedNavigation.some((item) => item.label === active);
  const setActiveAllowed = (label: string) => { if (canAccess(label, user)) setActive(label); };
  const saveWorkspaceSettings = (settings: { defaultWorkspace: string; density: 'comfortable' | 'compact' }) => {
    if (settings.defaultWorkspace === 'Settings' || !canAccess(settings.defaultWorkspace, user)) {
      throw new Error('The selected workspace is not available to this account.');
    }
    window.localStorage.setItem(DEFAULT_WORKSPACE_KEY, settings.defaultWorkspace);
    window.localStorage.setItem(WORKSPACE_DENSITY_KEY, settings.density);
    setDefaultWorkspace(settings.defaultWorkspace);
    setWorkspaceDensity(settings.density);
  };
  const searchResults = allowedNavigation.filter((item) => item.label !== 'Overview'
    && item.label.toLowerCase().includes(searchQuery.trim().toLowerCase())).slice(0, 6);

  return (
    <PermissionProvider permissions={user.permissions ?? []}>
    <div className={`app-shell${workspaceDensity === 'compact' ? ' density-compact' : ''}`}>
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">A</div><div><strong>AlcoSphere</strong><small>Commerce platform</small></div></div>
        <div className="workspace-switch"><span className="workspace-dot"/> {user.organisationId ? 'Organisation workspace' : 'Platform workspace'} <span className="chevron">⌄</span></div>
        <nav>
          {groups.map((group) => (
            <div className="nav-group" key={group}>
              <div className="nav-label">{group}</div>
              {allowedNavigation.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                return <button key={item.label} className={`nav-item ${active === item.label ? 'active' : ''}`} onClick={() => setActiveAllowed(item.label)}>
                  <Icon size={17}/><span>{item.label}</span>
                </button>;
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom"><div className="help-link"><CircleHelp size={17}/> Help & documentation</div><div className="user"><div className="avatar">{(user.displayName ?? 'U').slice(0,2).toUpperCase()}</div><div><strong>{user.displayName}</strong><small>{user.email}</small></div><button className="logout-icon" title="Sign out" onClick={logout}><LogOut size={16}/></button></div></div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="crumb">Platform <span>/</span> {active}</div>
          <div className="top-actions"><div className="search" onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSearchOpen(false);
          }}>
            <Search size={15}/>
            <input ref={searchInputRef} aria-label="Search workspaces" placeholder="Search modules..." value={searchQuery}
              role="combobox" aria-autocomplete="list" aria-expanded={searchOpen && Boolean(searchQuery.trim())}
              onFocus={() => setSearchOpen(true)} onChange={(event) => { setSearchQuery(event.target.value); setSearchOpen(true); }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && searchResults[0]) {
                  setActiveAllowed(searchResults[0].label);
                  setSearchQuery('');
                  setSearchOpen(false);
                }
              }}/>
            <kbd>⌘ K</kbd>
            {searchOpen && searchQuery.trim() && <div className="search-results" role="listbox">
              {searchResults.length ? searchResults.map((item) => <button key={item.label} type="button" role="option" onClick={() => {
                setActiveAllowed(item.label); setSearchQuery(''); setSearchOpen(false);
              }}>{item.label}</button>) : <span>No accessible workspaces found</span>}
            </div>}
          </div><div className="api-pill online"><span/> API {apiStatus}</div></div>
        </header>
        <div className="content">
          <div className="page-heading"><div><div className="eyebrow">{user.organisationId ? 'ORGANISATION WORKSPACE' : 'PLATFORM WORKSPACE'}</div><h1>{active === 'Overview' ? 'Business overview' : active}</h1><p>{active === 'Settings' ? 'Account, workspace preferences, and access context.' : 'Retail operations, peg-based bar management and brand connectivity.'}</p></div><div className="heading-actions"><span className="api-pill online"><span/> Authenticated</span>{canAccess('Products', user) && <button className="primary-button" onClick={() => setActiveAllowed('Products')}>Explore product setup <ArrowUpRight size={16}/></button>}</div></div>
          {!activeAllowed ? (
            <div className="notice" role="alert"><LockKeyhole size={17}/><div><strong>Access restricted</strong><span>Your account does not have permission to open this workspace. Contact your organisation administrator if access is required.</span></div></div>
          ) : active === 'Retail POS' || active === 'Bar POS' ? (
            <POSWorkspace mode={active === 'Retail POS' ? 'RETAIL' : 'BAR'} token={token!}/>
          ) : active === 'Platform Admin' ? (
            <PlatformAdminWorkspace token={token!}/>
          ) : active === 'Shift Management' ? (
            <ShiftWorkspace token={token!}/>
          ) : active === 'Sales & Refunds' ? (
            <RetailSalesWorkspace token={token!}/>
          ) : active === 'Bar Tickets & Refunds' ? (
            <BarTicketsWorkspace token={token!}/>
          ) : active === 'Tables & KOT' ? (
            <BarServiceWorkspace token={token!}/>
          ) : active === 'Inventory Control' ? (
            <>
              <InventoryWorkspace token={token!}/>
              <InventoryReconciliationWorkspace token={token!}/>
            </>
          ) : active === 'Inventory' ? (
            <InventoryWorkspace token={token!}/>
          ) : active === 'Organisation & Team' ? (
            user.isPlatformAdmin
              ? <PlatformOrganisationWorkspace token={token!}/>
              : <OrganisationWorkspace token={token!}/>
          ) : active === 'Procurement' ? (
            <ProcurementWorkspace token={token!}/>
          ) : active === 'Offline & Devices' ? (
            <><OfflineDeviceWorkspace/><DeviceFleetWorkspace token={token!} isPlatformAdmin={user.isPlatformAdmin}/></>
          ) : active === 'Offline Reconciliation' ? (
            <OfflineReconciliationWorkspace token={token!} isPlatformAdmin={user.isPlatformAdmin} permissions={user.permissions ?? []} currentUserId={user.userId}/>
          ) : active === 'Compliance' ? (
            <ExciseComplianceWorkspace token={token!} isPlatformAdmin={user.isPlatformAdmin} currentUserId={user.userId}/>
          ) : active === 'Tax & Pricing' ? (
            <TaxPricingWorkspace token={token!} isPlatformAdmin={user.isPlatformAdmin} currentUserId={user.userId} permissions={user.permissions ?? []}/>
          ) : active === 'Finance & Accounting' ? (
            <FinanceAutomationWorkspace token={token!}/>
          ) : active === 'Settings' ? (
            <SettingsWorkspace user={user} apiStatus={apiStatus} defaultWorkspace={defaultWorkspace}
              density={workspaceDensity} workspaces={allowedNavigation}
              onSave={saveWorkspaceSettings}/>
          ) : active === 'Reports' ? (
            <ReportsWorkspace token={token!}/>
          ) : active === 'Brands' ? (
            user.isPlatformAdmin
              ? <PlatformBrandWorkspace token={token!}/>
              : <BrandPortalWorkspace token={token!}/>
          ) : active === 'Distributors' ? (
            user.isPlatformAdmin
              ? <PlatformDistributorWorkspace token={token!}/>
              : <DistributorPortalWorkspace token={token!}/>
          ) : active === 'Trade Partners' ? (
            user.isPlatformAdmin
              ? <PlatformTradeWorkspace token={token!}/>
              : <TradePortalWorkspace token={token!} organisationId={user.organisationId ?? ''}
                  roleCode={user.roleCode ?? ''} permissions={user.permissions ?? []}/>
          ) : active === 'CRM & Loyalty' ? (
            <CustomerExperienceWorkspace token={token!}/>
          ) : active === 'Products' ? (
            <CatalogueWorkspace token={token!}/>
          ) : active === 'Promotions' ? (
            <PromotionsWorkspace token={token!}/>
          ) : active === 'Bar Menu & Recipes' ? (
            <BarMenuWorkspace token={token!}/>
          ) : active === 'Overview' ? (
            user.isPlatformAdmin
              ? <PlatformOverviewWorkspace token={token!} onNavigate={setActiveAllowed}/>
              : <>
              <div className="notice"><Activity size={17}/><div><strong>Development workspace</strong><span>Open the available operational and administration workspaces below. Regulated actions remain subject to their own approval and licence checks.</span></div></div>
              <section className="panel modules"><div className="panel-head"><div><h2>Available workspaces</h2><p>Select a workspace to open its current workflows.</p></div></div><div className="module-grid">
                {[
                  { target: 'Platform Admin', icon: <ShieldCheck/>, title: 'Platform administration', text: 'Tenant lifecycle and subscription plans' },
                  { target: 'Retail POS', icon: <Store/>, title: 'Retail operations', text: 'Sales, receipts and shift workflows' },
                  { target: 'Bar POS', icon: <Wine/>, title: 'Bar operations', text: 'Tabs, service and bar sales' },
                  { target: 'Inventory', icon: <Boxes/>, title: 'Inventory', text: 'Stock balances and movement workflows' },
                  { target: 'Brands', icon: <Building2/>, title: 'Brand portal', text: 'Brand profiles and campaign oversight' },
                  { target: 'Distributors', icon: <Truck/>, title: 'Distributor portal', text: 'Distributor profiles and verification' },
                  { target: 'Trade Partners', icon: <Users/>, title: 'Trade partners', text: 'Trade relationships and orders' },
                  { target: 'Reports', icon: <BarChart3/>, title: 'Reports', text: 'Operational and governance reporting' }
                ].filter(item => canAccess(item.target, user)).map(item => (
                  <WorkspaceCard key={item.target} icon={item.icon} title={item.title} text={item.text} onClick={() => setActiveAllowed(item.target)}/>
                ))}
              </div></section>
            </>
          ) : (
            <div className="notice" role="alert"><AlertCircle size={17}/><div><strong>Workspace unavailable</strong><span>This navigation item does not have a workspace configured for this account.</span></div></div>
          )}
          <footer>AlcoSphere Foundation · v{APP_VERSION} · Local development only</footer>
        </div>
      </main>
    </div>
    </PermissionProvider>
  );
}

function Login({ apiStatus, onLogin }: { apiStatus: string; onLogin: (token: string, user: any) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const response = await fetch(`${API}/api/v1/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? 'Sign-in failed');
      onLogin(payload.data.accessToken, payload.data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally { setBusy(false); }
  }

  return <div className="login-page">
    <div className="login-brand"><div className="brand-mark">A</div><div><strong>AlcoSphere</strong><small>Alcohol commerce platform</small></div></div>
    <div className="login-card">
      <div className="login-icon"><LockKeyhole size={21}/></div>
      <div className="eyebrow">SECURE WORKSPACE</div>
      <h1>Welcome back</h1><p>Sign in to manage retail, bar and brand operations.</p>
      <form onSubmit={submit}>
        <label htmlFor="login-email">Email address</label><div className="login-input"><Mail size={16}/><input id="login-email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com"/></div>
        <label htmlFor="login-password">Password</label><div className="login-input"><LockKeyhole size={16}/><input id="login-password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password"/></div>
        {error && <div className="login-error"><AlertCircle size={15}/>{error}</div>}
        <button className="login-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <div className="login-foot">API status: {apiStatus}. Initial administrator must be provisioned using the one-time bootstrap endpoint.</div>
    </div>
    <div className="login-legal">Development environment · No live transactions enabled</div>
  </div>;
}

function WorkspaceCard({icon,title,text,onClick}:{icon:React.ReactNode;title:string;text:string;onClick:()=>void}) {
  return <button type="button" className="module-card" style={{appearance:'none',background:'white',color:'inherit',font:'inherit',textAlign:'left',width:'100%',cursor:'pointer'}} onClick={onClick}><span className="module-icon">{icon}</span><strong>{title}</strong><p>{text}</p><span className="tag">Open workspace</span></button>;
}
export default App;
