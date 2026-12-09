import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { canPerformAction, type ActionKey } from '../actionPermissions';

type RulePack = {
  id: string;
  pack_code: string;
  jurisdiction_code: string;
  status: string;
  version_no: number;
  title: string;
  effective_from: string;
  effective_until?: string | null;
  submitted_by?: string | null;
  reviewed_by?: string | null;
  review_notes?: string | null;
  component_count: number;
};
type RuleComponent = {
  id: string;
  component_code: string;
  calculation_basis: string;
  rate: string | number;
  slab_min?: string | number | null;
  slab_max?: string | number | null;
  source_reference: string;
  source_uri: string;
};
type Profile = {
  id: string;
  product_id: string;
  jurisdiction_code: string;
  product_class: string;
  abv: string | number;
  status: string;
  created_by: string;
  review_notes?: string | null;
};
type Price = {
  id: string;
  outlet_id: string;
  product_id: string;
  profile_id: string;
  channel: string;
  measure_type: string;
  unit_price: string | number;
  status: string;
  created_by: string;
  review_notes?: string | null;
  effective_from: string;
  effective_until?: string | null;
};
type Row = Record<string, any>;
type Modal = 'pack' | 'component' | 'profile' | 'price' | 'review' | 'quote' | 'invoice' | null;

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
const activationPhrase = 'ACTIVATE_APPROVED_TAX_PACK';
const errorMessage = (payload: any, fallback: string) =>
  payload?.error?.message ?? payload?.error?.code ?? fallback;
const dateTimeLocal = (date = new Date()) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const emptyPack = () => ({
  jurisdictionCode: 'KA', packCode: '', versionNo: '1', title: '',
  effectiveFrom: new Date().toISOString().slice(0, 10), effectiveUntil: '',
  sourceReference: '', sourceUri: ''
});
const emptyComponent = () => ({
  componentCode: 'STATE_EXCISE', calculationBasis: 'PERCENT_EXCLUSIVE', rate: '',
  slabMin: '', slabMax: '', sourceReference: '', sourceUri: ''
});

export default function TaxPricingWorkspace({
  token,
  isPlatformAdmin = false,
  currentUserId = '',
  permissions = []
}: {
  token: string;
  isPlatformAdmin?: boolean;
  currentUserId?: string;
  permissions?: string[];
}) {
  const allowed = (action: ActionKey) => canPerformAction({ permissions }, action);
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const [packs, setPacks] = useState<RulePack[]>([]);
  const [components, setComponents] = useState<Record<string, RuleComponent[]>>({});
  const [expandedPackId, setExpandedPackId] = useState('');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [prices, setPrices] = useState<Price[]>([]);
  const [attempts, setAttempts] = useState<Row[]>([]);
  const [snapshots, setSnapshots] = useState<Row[]>([]);
  const [invoiceEvidence, setInvoiceEvidence] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState<Modal>(null);
  const [targetPack, setTargetPack] = useState<RulePack | null>(null);
  const [targetProfile, setTargetProfile] = useState<Profile | null>(null);
  const [targetPrice, setTargetPrice] = useState<Price | null>(null);
  const [decision, setDecision] = useState('APPROVE');
  const [reviewNotes, setReviewNotes] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [productId, setProductId] = useState('');
  const [outletId, setOutletId] = useState('');
  const [packForm, setPackForm] = useState(emptyPack);
  const [componentForm, setComponentForm] = useState(emptyComponent);
  const [profileForm, setProfileForm] = useState({
    jurisdictionCode: 'KA', productClass: 'SPIRIT', abv: '40', hsnCode: '',
    exciseClassification: '', gstExemptForAlcohol: true
  });
  const [priceForm, setPriceForm] = useState({
    profileId: '', channel: 'RETAIL', measureType: 'UNIT', unitPrice: '',
    mrp: '', menuCeiling: '', effectiveFrom: dateTimeLocal(), effectiveUntil: ''
  });
  const [quoteForm, setQuoteForm] = useState({
    outletId: '', productId: '', channel: 'RETAIL', measureType: 'UNIT',
    volumeMl: '', quantity: '1'
  });
  const [quoteResult, setQuoteResult] = useState<Row | null>(null);
  const [invoiceForm, setInvoiceForm] = useState({
    outletId: '', sourceType: 'RETAIL_SALE', sourceId: '', invoiceNumber: '',
    issuedAt: dateTimeLocal(), sellerName: '', sellerAddress: '', sellerGstin: '',
    buyerName: '', buyerAddress: '', buyerGstin: '', placeOfSupply: 'KA', snapshotIds: ''
  });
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
    setLoadError('');
    try {
      if (isPlatformAdmin) {
        const [packResponse, attemptResponse] = await Promise.all([
          request('/api/v1/tax/rule-packs'),
          request('/api/v1/tax/platform/attempts')
        ]);
        setPacks(packResponse.data ?? []);
        setAttempts(attemptResponse.data ?? []);
      } else {
        const pending: Promise<any>[] = [];
        if (allowed('tax.read')) {
          pending.push(
            request('/api/v1/tax/rule-packs'),
            request('/api/v1/tax/attempts'),
            request('/api/v1/tax/snapshots')
          );
        }
        if (allowed('tax.invoice-evidence.read')) pending.push(request('/api/v1/tax/invoice-evidence'));
        const results = await Promise.all(pending);
        let index = 0;
        if (allowed('tax.read')) {
          setPacks(results[index++]?.data ?? []);
          setAttempts(results[index++]?.data ?? []);
          setSnapshots(results[index++]?.data ?? []);
        }
        if (allowed('tax.invoice-evidence.read')) setInvoiceEvidence(results[index]?.data ?? []);
      }
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'Unable to load tax workspace');
    } finally {
      setLoading(false);
    }
  }, [request, isPlatformAdmin, permissions]);

  useEffect(() => { void refresh(); }, [refresh]);
  const loadComponents = async (pack: RulePack) => {
    if (expandedPackId === pack.id) {
      setExpandedPackId('');
      return;
    }
    setExpandedPackId(pack.id);
    try {
      const response = await request(`/api/v1/tax/rule-packs/${pack.id}/components`);
      setComponents(current => ({ ...current, [pack.id]: response.data ?? [] }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load tax components');
    }
  };

  const beginReview = (target: { pack?: RulePack; profile?: Profile; price?: Price }, initialDecision: string) => {
    setTargetPack(target.pack ?? null);
    setTargetProfile(target.profile ?? null);
    setTargetPrice(target.price ?? null);
    setDecision(initialDecision);
    setReviewNotes('');
    setError('');
    setModal('review');
  };

  const submit = async (event: FormEvent, action: string, path: string, body: Row, success: string) => {
    event.preventDefault();
    setBusy(action);
    setError('');
    setNotice('');
    try {
      await request(path, { method: 'POST', body: JSON.stringify(body) });
      setModal(null);
      setNotice(success);
      await refresh();
      if (!isPlatformAdmin && productId && (action === 'create-profile' || targetProfile)) {
        const response = await request(`/api/v1/tax/products/${productId}/profiles`);
        setProfiles(response.data ?? []);
      }
      if (!isPlatformAdmin && outletId && (action === 'create-price' || targetPrice)) {
        const response = await request(`/api/v1/tax/outlets/${outletId}/prices`);
        setPrices(response.data ?? []);
      }
      if (targetPack) {
        const response = await request(`/api/v1/tax/rule-packs/${targetPack.id}/components`);
        setComponents(current => ({ ...current, [targetPack.id]: response.data ?? [] }));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Request failed');
    } finally {
      setBusy('');
    }
  };

  const createPack = (event: FormEvent) => submit(event, 'create-pack', '/api/v1/tax/rule-packs', {
    jurisdictionCode: packForm.jurisdictionCode,
    packCode: packForm.packCode,
    versionNo: Number(packForm.versionNo),
    title: packForm.title,
    effectiveFrom: packForm.effectiveFrom,
    ...(packForm.effectiveUntil ? { effectiveUntil: packForm.effectiveUntil } : {}),
    sourceRegister: [{ reference: packForm.sourceReference, uri: packForm.sourceUri }]
  }, 'Draft rule pack created.');

  const saveComponent = (event: FormEvent) => {
    if (!targetPack) return;
    return submit(event, 'save-component', `/api/v1/tax/rule-packs/${targetPack.id}/components`, {
      componentCode: componentForm.componentCode,
      calculationBasis: componentForm.calculationBasis,
      rate: Number(componentForm.rate),
      ...(componentForm.slabMin ? { slabMin: Number(componentForm.slabMin) } : {}),
      ...(componentForm.slabMax ? { slabMax: Number(componentForm.slabMax) } : {}),
      sourceReference: componentForm.sourceReference,
      sourceUri: componentForm.sourceUri
    }, 'Source-backed tax component saved.');
  };

  const createProfile = (event: FormEvent) => submit(event, 'create-profile',
    `/api/v1/tax/products/${productId}/profiles`, {
      ...profileForm, abv: Number(profileForm.abv),
      hsnCode: profileForm.hsnCode || undefined,
      exciseClassification: profileForm.exciseClassification || undefined
    }, 'Product tax profile submitted for independent review.');

  const createPrice = (event: FormEvent) => submit(event, 'create-price',
    `/api/v1/outlets/${outletId}/prices`, {
      productId,
      profileId: priceForm.profileId,
      channel: priceForm.channel,
      measureType: priceForm.measureType,
      unitPrice: Number(priceForm.unitPrice),
      ...(priceForm.mrp ? { mrp: Number(priceForm.mrp) } : {}),
      ...(priceForm.menuCeiling ? { menuCeiling: Number(priceForm.menuCeiling) } : {}),
      effectiveFrom: new Date(priceForm.effectiveFrom).toISOString(),
      ...(priceForm.effectiveUntil ? { effectiveUntil: new Date(priceForm.effectiveUntil).toISOString() } : {})
    }, 'Outlet price submitted for independent review.');

  const review = (event: FormEvent) => {
    const target = targetPack ?? targetProfile ?? targetPrice;
    if (!target) return;
    const path = targetPack
      ? `/api/v1/tax/rule-packs/${target.id}/review`
      : targetProfile
        ? `/api/v1/tax/product-profiles/${target.id}/review`
        : `/api/v1/outlets/${targetPrice!.outlet_id}/prices/${target.id}/review`;
    const body = targetProfile
      ? { decision, notes: reviewNotes }
      : { decision, notes: reviewNotes };
    return submit(event, 'review', path, body, `${decision} decision recorded.`);
  };

  const activatePack = (event: FormEvent) => {
    if (!targetPack) return;
    return submit(event, 'activate-pack', `/api/v1/tax/rule-packs/${targetPack.id}/activate`,
      { confirmation }, 'Tax rule pack activated.');
  };

  const submitQuote = async (event: FormEvent) => {
    event.preventDefault();
    setBusy('quote');
    setError('');
    setQuoteResult(null);
    try {
      const response = await request('/api/v1/tax/quote', {
        method: 'POST',
        body: JSON.stringify({
          outletId: quoteForm.outletId,
          productId: quoteForm.productId,
          channel: quoteForm.channel,
          measureType: quoteForm.measureType,
          ...(quoteForm.volumeMl ? { volumeMl: Number(quoteForm.volumeMl) } : {}),
          quantity: Number(quoteForm.quantity)
        })
      });
      setQuoteResult(response.data);
      setNotice('Tax quote calculated and immutable snapshot recorded.');
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to calculate tax quote');
    } finally {
      setBusy('');
    }
  };

  const submitInvoice = (event: FormEvent) => submit(event, 'invoice', '/api/v1/tax/invoice-evidence', {
    ...invoiceForm,
    issuedAt: new Date(invoiceForm.issuedAt).toISOString(),
    sellerGstin: invoiceForm.sellerGstin || undefined,
    buyerName: invoiceForm.buyerName || undefined,
    buyerAddress: invoiceForm.buyerAddress || undefined,
    buyerGstin: invoiceForm.buyerGstin || undefined,
    snapshotIds: invoiceForm.snapshotIds.split(/[\s,]+/).filter(Boolean)
  }, 'Invoice evidence registered.');

  const submitForReview = async (pack: RulePack) => {
    setBusy(pack.id);
    setError('');
    try {
      await request(`/api/v1/tax/rule-packs/${pack.id}/submit`, { method: 'POST', body: '{}' });
      setNotice('Tax rule pack submitted for independent review.');
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to submit rule pack');
    } finally {
      setBusy('');
    }
  };

  const refreshTenantLists = async () => {
    setBusy('tenant-lists');
    setError('');
    try {
      const results = await Promise.all([
        productId ? request(`/api/v1/tax/products/${productId}/profiles`) : Promise.resolve({ data: [] }),
        outletId ? request(`/api/v1/tax/outlets/${outletId}/prices`) : Promise.resolve({ data: [] })
      ]);
      setProfiles(results[0].data ?? []);
      setPrices(results[1].data ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load product profiles and outlet prices');
    } finally {
      setBusy('');
    }
  };

  const allowedReview = (kind: 'pack' | 'profile' | 'price') =>
    kind === 'pack' ? allowed('tax.review') : kind === 'profile'
      ? allowed('tax.products.review') : allowed('tax.prices.review');

  const platformPacks = isPlatformAdmin && allowed('tax.read');
  const tenantTax = !isPlatformAdmin && allowed('tax.read');

  return <main className="tax-workspace">
    <header className="tax-header">
      <div>
        <p className="tax-eyebrow">{isPlatformAdmin ? 'Platform governance' : 'Organisation workspace'}</p>
        <h2>Tax &amp; Pricing</h2>
        <p>{isPlatformAdmin
          ? 'Manage jurisdiction tax packs globally. Tenant product, price, quote, and invoice records are kept out of this platform view.'
          : 'Submit and review product tax profiles and outlet prices, calculate traceable quotes, and retain invoice evidence.'}</p>
      </div>
      <button type="button" className="platform-button platform-button-secondary" disabled={loading || Boolean(busy)} onClick={() => void refresh()}>
        {loading ? 'Loading…' : 'Refresh'}
      </button>
    </header>
    {loadError && <div className="tax-alert tax-alert-error" role="alert">{loadError}</div>}
    {error && !modal && <div className="tax-alert tax-alert-error" role="alert">{error}</div>}
    {notice && <div className="tax-alert tax-alert-success" role="status">{notice}</div>}
    {loading && <p className="tax-empty">Loading tax workspace…</p>}

    {platformPacks && <section className="tax-card">
      <div className="tax-section-heading">
        <div><h3>Jurisdiction rule packs</h3><p>Only source-backed draft components can be reviewed and activated. Activation requires three distinct administrators.</p></div>
        {allowed('tax.rules.manage') && <button className="platform-button" type="button" onClick={() => {
          setPackForm(emptyPack()); setError(''); setModal('pack');
        }}>Create draft pack</button>}
      </div>
      {!packs.length && !loading ? <p className="tax-empty">No tax rule packs are registered. No statutory rates are assumed.</p> :
        <div className="tax-pack-list">{packs.map(pack => <article className="tax-pack" key={pack.id}>
          <div className="tax-record-heading">
            <div><h4>{pack.pack_code} · v{pack.version_no}</h4><p>{pack.title} · {pack.jurisdiction_code} · Effective {pack.effective_from}{pack.effective_until ? ` to ${pack.effective_until}` : ' onward'}</p></div>
            <StatusBadge status={pack.status}/>
          </div>
          <div className="tax-meta">
            <span>{pack.component_count} source-backed component{pack.component_count === 1 ? '' : 's'}</span>
            {pack.submitted_by && <span>Submitted by {pack.submitted_by === currentUserId ? 'you' : pack.submitted_by}</span>}
            {pack.reviewed_by && <span>Reviewed by {pack.reviewed_by === currentUserId ? 'you' : pack.reviewed_by}</span>}
          </div>
          {pack.review_notes && <p className="tax-note"><strong>Latest decision:</strong> {pack.review_notes}</p>}
          <div className="tax-actions">
            <button type="button" className="platform-button platform-button-secondary" onClick={() => void loadComponents(pack)}>
              {expandedPackId === pack.id ? 'Hide components' : 'View components'}
            </button>
            {allowed('tax.rules.manage') && ['DRAFT', 'REJECTED'].includes(pack.status) &&
              <button type="button" className="platform-button platform-button-secondary" onClick={() => {
                setTargetPack(pack); setComponentForm(emptyComponent()); setError(''); setModal('component');
              }}>Add or update component</button>}
            {allowed('tax.rules.manage') && ['DRAFT', 'REJECTED'].includes(pack.status) &&
              <button type="button" className="platform-button" disabled={!pack.component_count || busy === pack.id}
                title={!pack.component_count ? 'Add at least one sourced component before submission.' : undefined}
                onClick={() => void submitForReview(pack)}>Submit for review</button>}
            {pack.status === 'PENDING_REVIEW' && allowedReview('pack') &&
              <button type="button" className="platform-button" disabled={pack.submitted_by === currentUserId}
                title={pack.submitted_by === currentUserId ? 'A different administrator must review this pack.' : undefined}
                onClick={() => beginReview({ pack }, 'APPROVE')}>Review decision</button>}
            {pack.status === 'APPROVED' && allowed('tax.activate') &&
              <button type="button" className="platform-button" disabled={pack.submitted_by === currentUserId || pack.reviewed_by === currentUserId}
                title={pack.submitted_by === currentUserId || pack.reviewed_by === currentUserId ? 'A third distinct administrator must activate this pack.' : undefined}
                onClick={() => { setTargetPack(pack); setConfirmation(''); setError(''); setModal('review'); setDecision('ACTIVATE'); }}>Activate</button>}
          </div>
          {expandedPackId === pack.id && <div className="tax-table-wrap"><table>
            <thead><tr><th>Component</th><th>Basis</th><th>Rate</th><th>Slab</th><th>Legal source</th></tr></thead>
            <tbody>{(components[pack.id] ?? []).map(component => <tr key={component.id}>
              <td>{component.component_code}</td><td>{component.calculation_basis}</td><td>{component.rate}</td>
              <td>{component.slab_min ?? '—'} to {component.slab_max ?? '—'}</td>
              <td><a href={component.source_uri} target="_blank" rel="noreferrer">{component.source_reference} ↗</a></td>
            </tr>)}</tbody>
          </table>{!components[pack.id]?.length && <p className="tax-empty">No components have been added.</p>}</div>}
        </article>)}</div>}
    </section>}

    {tenantTax && <section className="tax-card">
      <div className="tax-section-heading"><div><h3>Available jurisdiction rule packs</h3><p>Shared legal configuration is read-only for tenant users. Only packs marked ACTIVE can be used to calculate quotes.</p></div></div>
      <DataTable empty="No jurisdiction rule packs are registered." columns={['Jurisdiction', 'Pack', 'Version', 'Status', 'Effective period']} rows={packs.map(pack => [
        pack.jurisdiction_code, pack.pack_code, pack.version_no, <StatusBadge key={pack.id} status={pack.status}/>,
        `${pack.effective_from}${pack.effective_until ? ` to ${pack.effective_until}` : ' onward'}`
      ])}/>
    </section>}

    {tenantTax && <section className="tax-card">
      <div className="tax-section-heading">
        <div><h3>Product tax profiles &amp; outlet price book</h3><p>Use the product and outlet UUIDs available to your organisation. Profile and price reviews require a different submitter.</p></div>
        <div className="tax-actions">
          {allowed('tax.products.manage') && <button type="button" className="platform-button" disabled={!productId} onClick={() => {
            setProfileForm({ jurisdictionCode: 'KA', productClass: 'SPIRIT', abv: '40', hsnCode: '', exciseClassification: '', gstExemptForAlcohol: true });
            setError(''); setModal('profile');
          }}>Submit product profile</button>}
          {allowed('tax.prices.manage') && <button type="button" className="platform-button" disabled={!productId || !outletId} onClick={() => {
            setPriceForm({ profileId: '', channel: 'RETAIL', measureType: 'UNIT', unitPrice: '', mrp: '', menuCeiling: '', effectiveFrom: dateTimeLocal(), effectiveUntil: '' });
            setError(''); setModal('price');
          }}>Submit outlet price</button>}
        </div>
      </div>
      <div className="tax-filter-row">
        <label>Product ID<input value={productId} onChange={event => setProductId(event.target.value)} placeholder="Product UUID"/></label>
        <label>Outlet ID<input value={outletId} onChange={event => setOutletId(event.target.value)} placeholder="Outlet UUID"/></label>
        <button type="button" className="platform-button platform-button-secondary" disabled={!productId || !outletId || Boolean(busy)} onClick={() => void refreshTenantLists()}>
          {busy === 'tenant-lists' ? 'Loading…' : 'Load profiles & prices'}
        </button>
      </div>
      <div className="tax-two-column">
        <div><h4>Product profiles</h4>
          {!profiles.length ? <p className="tax-empty">Enter a product UUID and load its profiles.</p> : <div className="tax-record-list">{profiles.map(profile =>
            <article className="tax-record" key={profile.id}>
              <div className="tax-record-heading"><strong>{profile.product_class} · {profile.jurisdiction_code} · {profile.abv}% ABV</strong><StatusBadge status={profile.status}/></div>
              <small>{profile.id}</small>
              {profile.review_notes && <p className="tax-note">{profile.review_notes}</p>}
              {profile.status === 'PENDING_REVIEW' && allowedReview('profile') && <div className="tax-actions">
                <button className="platform-button" type="button" disabled={profile.created_by === currentUserId} onClick={() => beginReview({ profile }, 'VERIFY')}>Verify</button>
                <button className="platform-button platform-button-danger" type="button" disabled={profile.created_by === currentUserId} onClick={() => beginReview({ profile }, 'REJECT')}>Reject</button>
              </div>}
            </article>)}</div>}
        </div>
        <div><h4>Outlet prices</h4>
          {!prices.length ? <p className="tax-empty">Enter an outlet UUID and load its prices.</p> : <div className="tax-record-list">{prices.map(price =>
            <article className="tax-record" key={price.id}>
              <div className="tax-record-heading"><strong>{price.channel} · {price.measure_type} · {price.unit_price}</strong><StatusBadge status={price.status}/></div>
              <small>{price.product_id} · {price.effective_from}{price.effective_until ? ` to ${price.effective_until}` : ''}</small>
              {price.review_notes && <p className="tax-note">{price.review_notes}</p>}
              {price.status === 'PENDING_REVIEW' && allowedReview('price') && <div className="tax-actions">
                <button className="platform-button" type="button" disabled={price.created_by === currentUserId} onClick={() => beginReview({ price }, 'APPROVE')}>Approve</button>
                <button className="platform-button platform-button-danger" type="button" disabled={price.created_by === currentUserId} onClick={() => beginReview({ price }, 'REJECT')}>Reject</button>
              </div>}
            </article>)}</div>}
        </div>
      </div>
    </section>}

    {tenantTax && <section className="tax-card">
      <div className="tax-section-heading"><div><h3>Tax quote</h3><p>Calculating a quote writes a permanent tax snapshot and an allow/deny attempt record; it is not a read-only preview.</p></div>
        <button type="button" className="platform-button" onClick={() => {
          setQuoteForm(current => ({ ...current, outletId: outletId || current.outletId, productId: productId || current.productId }));
          setQuoteResult(null); setError(''); setModal('quote');
        }}>Calculate quote</button>
      </div>
      {quoteResult && <div className="tax-quote-result">
        <strong>Line total: {quoteResult.currency} {quoteResult.lineTotal}</strong>
        <span>Base {quoteResult.baseAmount} · Tax {quoteResult.taxAmount}</span>
        <small>Snapshot {quoteResult.snapshotId} · hash {quoteResult.snapshotHash}</small>
      </div>}
    </section>}

    {!isPlatformAdmin && allowed('tax.read') && <section className="tax-card">
      <div className="tax-section-heading"><div><h3>Tax calculation evidence</h3><p>Immutable quote snapshots and recent allow/deny attempts in your organisation.</p></div></div>
      <h4>Recent attempts</h4>
      <DataTable empty="No tax calculation attempts." columns={['Created', 'Outcome', 'Reason', 'Outlet']} rows={attempts.map(row => [formatDate(row.created_at), row.outcome, row.reason_code, row.outlet_id ?? '—'])}/>
      <h4>Recent snapshots</h4>
      <DataTable empty="No tax calculation snapshots." columns={['Calculated', 'Snapshot', 'Product', 'Hash']} rows={snapshots.map(row => [formatDate(row.calculated_at), row.id, row.product_id ?? '—', row.snapshot_hash])}/>
    </section>}

    {!isPlatformAdmin && allowed('tax.invoice-evidence.read') && <section className="tax-card">
      <div className="tax-section-heading"><div><h3>Invoice evidence</h3><p>Records signed metadata against a finalized sale and all linked tax snapshots; this does not generate a statutory invoice document.</p></div>
        {allowed('tax.invoice-evidence') && <button className="platform-button" type="button" onClick={() => {
          setInvoiceForm(current => ({ ...current, outletId: outletId || current.outletId, snapshotIds: '' }));
          setError(''); setModal('invoice');
        }}>Register invoice evidence</button>}
      </div>
      <DataTable empty="No invoice evidence registered." columns={['Issued', 'Invoice', 'Source', 'Place of supply', 'Evidence hash']} rows={invoiceEvidence.map(row => [
        formatDate(row.issued_at), row.invoice_number, `${row.source_type} · ${row.source_id}`, row.place_of_supply, row.evidence_hash
      ])}/>
    </section>}

    {isPlatformAdmin && platformPacks && <section className="tax-card">
      <div className="tax-section-heading"><div><h3>Cross-tenant quote attempts</h3><p>Platform-wide read-only operational telemetry; customer and invoice evidence remains tenant-scoped.</p></div></div>
      <DataTable empty="No tenant tax attempts recorded." columns={['Created', 'Organisation', 'Outcome', 'Reason', 'Outlet']} rows={attempts.map(row => [
        formatDate(row.created_at), row.organisation_name, row.outcome, row.reason_code, row.outlet_id ?? '—'
      ])}/>
    </section>}

    <p className="tax-legal-note">Tax settings must be based on current official sources and independently reviewed. This workspace is not legal or accounting advice. Keep unsupported jurisdiction packs in draft; the quote workflow persists immutable evidence.</p>

    <WorkflowDialog open={Boolean(modal)} title={modalTitle(modal, targetPack)} error={error} onClose={() => {
      if (busy) return;
      setModal(null); setError('');
    }}>
      {modal === 'pack' && <form className="tax-form" onSubmit={event => void createPack(event)}>
        <p className="tax-form-help">Creates a DRAFT only. Supply an official legal source; statutory rates are never invented or prefilled.</p>
        <div className="tax-form-grid">
          <label>Jurisdiction code<input required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" value={packForm.jurisdictionCode} onChange={event => setPackForm(current => ({ ...current, jurisdictionCode: event.target.value.toUpperCase() }))}/></label>
          <label>Pack code<input required minLength={4} maxLength={80} pattern="[A-Za-z0-9-]+" value={packForm.packCode} onChange={event => setPackForm(current => ({ ...current, packCode: event.target.value.toUpperCase() }))}/></label>
          <label>Version<input type="number" min="1" step="1" required value={packForm.versionNo} onChange={event => setPackForm(current => ({ ...current, versionNo: event.target.value }))}/></label>
          <label>Effective from<input type="date" required value={packForm.effectiveFrom} onChange={event => setPackForm(current => ({ ...current, effectiveFrom: event.target.value }))}/></label>
          <label>Effective until (optional)<input type="date" min={packForm.effectiveFrom} value={packForm.effectiveUntil} onChange={event => setPackForm(current => ({ ...current, effectiveUntil: event.target.value }))}/></label>
          <label className="tax-form-wide">Title<input required minLength={5} maxLength={200} value={packForm.title} onChange={event => setPackForm(current => ({ ...current, title: event.target.value }))}/></label>
          <label className="tax-form-wide">Official source reference<input required minLength={8} maxLength={500} value={packForm.sourceReference} onChange={event => setPackForm(current => ({ ...current, sourceReference: event.target.value }))}/></label>
          <label className="tax-form-wide">Official source URL<input required type="url" value={packForm.sourceUri} onChange={event => setPackForm(current => ({ ...current, sourceUri: event.target.value }))}/></label>
        </div>
        <DialogActions busy={Boolean(busy)} label={busy === 'create-pack' ? 'Creating…' : 'Create draft pack'} onCancel={() => setModal(null)}/>
      </form>}
      {modal === 'component' && targetPack && <form className="tax-form" onSubmit={event => void saveComponent(event)}>
        <p className="tax-form-help">An existing component with the same code, calculation basis, and slab bounds is updated. Every component requires a legal source.</p>
        <div className="tax-form-grid">
          <label>Component<select value={componentForm.componentCode} onChange={event => setComponentForm(current => ({ ...current, componentCode: event.target.value }))}>
            {['CGST','SGST','IGST','STATE_EXCISE','AED','ACD','STATE_VAT','CESS','OTHER'].map(value => <option key={value}>{value}</option>)}
          </select></label>
          <label>Calculation basis<select value={componentForm.calculationBasis} onChange={event => setComponentForm(current => ({ ...current, calculationBasis: event.target.value }))}>
            {['PERCENT_EXCLUSIVE','PERCENT_INCLUSIVE','PER_LITRE_PURE_ALCOHOL','PER_BULK_LITRE','FIXED_PER_UNIT','PRICE_SLAB'].map(value => <option key={value}>{value}</option>)}
          </select></label>
          <label>Rate<input required type="number" min="0" step="0.000001" value={componentForm.rate} onChange={event => setComponentForm(current => ({ ...current, rate: event.target.value }))}/></label>
          <label>Slab minimum (optional)<input type="number" min="0" step="0.01" value={componentForm.slabMin} onChange={event => setComponentForm(current => ({ ...current, slabMin: event.target.value }))}/></label>
          <label>Slab maximum (optional)<input type="number" min="0.01" step="0.01" value={componentForm.slabMax} onChange={event => setComponentForm(current => ({ ...current, slabMax: event.target.value }))}/></label>
          <label className="tax-form-wide">Official source reference<input required minLength={8} maxLength={500} value={componentForm.sourceReference} onChange={event => setComponentForm(current => ({ ...current, sourceReference: event.target.value }))}/></label>
          <label className="tax-form-wide">Official source URL<input required type="url" value={componentForm.sourceUri} onChange={event => setComponentForm(current => ({ ...current, sourceUri: event.target.value }))}/></label>
        </div>
        <DialogActions busy={Boolean(busy)} label={busy === 'save-component' ? 'Saving…' : 'Save component'} onCancel={() => setModal(null)}/>
      </form>}
      {modal === 'profile' && <form className="tax-form" onSubmit={event => void createProfile(event)}>
        <p className="tax-form-help">Profile submission requires independent verification before it can be used in a price book.</p>
        <div className="tax-form-grid">
          <label>Product ID<input required value={productId} onChange={event => setProductId(event.target.value)}/></label>
          <label>Jurisdiction code<input required minLength={2} maxLength={2} value={profileForm.jurisdictionCode} onChange={event => setProfileForm(current => ({ ...current, jurisdictionCode: event.target.value.toUpperCase() }))}/></label>
          <label>Product class<select value={profileForm.productClass} onChange={event => setProfileForm(current => ({ ...current, productClass: event.target.value }))}>{['SPIRIT','WINE','BEER','NON_ALCOHOLIC','FOOD','OTHER'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>ABV %<input type="number" required min="0" max="100" step="0.01" value={profileForm.abv} onChange={event => setProfileForm(current => ({ ...current, abv: event.target.value }))}/></label>
          <label>HSN code<input maxLength={32} value={profileForm.hsnCode} onChange={event => setProfileForm(current => ({ ...current, hsnCode: event.target.value }))}/></label>
          <label>Excise classification<input maxLength={120} value={profileForm.exciseClassification} onChange={event => setProfileForm(current => ({ ...current, exciseClassification: event.target.value }))}/></label>
          <label className="tax-check"><input type="checkbox" checked={profileForm.gstExemptForAlcohol} onChange={event => setProfileForm(current => ({ ...current, gstExemptForAlcohol: event.target.checked }))}/> GST-exempt alcohol treatment</label>
        </div>
        <DialogActions busy={Boolean(busy)} label={busy === 'create-profile' ? 'Submitting…' : 'Submit profile'} onCancel={() => setModal(null)}/>
      </form>}
      {modal === 'price' && <form className="tax-form" onSubmit={event => void createPrice(event)}>
        <p className="tax-form-help">Requires a verified profile for this product and outlet jurisdiction. A submitted price needs independent approval.</p>
        <div className="tax-form-grid">
          <label>Outlet ID<input required value={outletId} onChange={event => setOutletId(event.target.value)}/></label>
          <label>Product ID<input required value={productId} onChange={event => setProductId(event.target.value)}/></label>
          <label>Verified profile ID<input required value={priceForm.profileId} onChange={event => setPriceForm(current => ({ ...current, profileId: event.target.value }))}/></label>
          <label>Channel<select value={priceForm.channel} onChange={event => setPriceForm(current => ({ ...current, channel: event.target.value, measureType: event.target.value === 'RETAIL' ? 'UNIT' : 'BOTTLE' }))}><option>RETAIL</option><option>BAR</option></select></label>
          <label>Measure<select value={priceForm.measureType} onChange={event => setPriceForm(current => ({ ...current, measureType: event.target.value }))}>
            {(priceForm.channel === 'RETAIL' ? ['UNIT'] : ['PEG','BOTTLE','PACKAGED']).map(value => <option key={value}>{value}</option>)}
          </select></label>
          <label>Unit price<input type="number" required min="0.01" step="0.01" value={priceForm.unitPrice} onChange={event => setPriceForm(current => ({ ...current, unitPrice: event.target.value }))}/></label>
          {priceForm.channel === 'RETAIL' && <label>MRP (required for alcohol)<input type="number" min="0.01" step="0.01" value={priceForm.mrp} onChange={event => setPriceForm(current => ({ ...current, mrp: event.target.value }))}/></label>}
          {priceForm.channel === 'BAR' && <label>Menu ceiling (required)<input type="number" required min="0.01" step="0.01" value={priceForm.menuCeiling} onChange={event => setPriceForm(current => ({ ...current, menuCeiling: event.target.value }))}/></label>}
          <label>Effective from<input type="datetime-local" required value={priceForm.effectiveFrom} onChange={event => setPriceForm(current => ({ ...current, effectiveFrom: event.target.value }))}/></label>
          <label>Effective until (optional)<input type="datetime-local" min={priceForm.effectiveFrom} value={priceForm.effectiveUntil} onChange={event => setPriceForm(current => ({ ...current, effectiveUntil: event.target.value }))}/></label>
        </div>
        <DialogActions busy={Boolean(busy)} label={busy === 'create-price' ? 'Submitting…' : 'Submit price'} onCancel={() => setModal(null)}/>
      </form>}
      {modal === 'review' && decision === 'ACTIVATE' && targetPack && <form className="tax-form" onSubmit={event => void activatePack(event)}>
        <p className="tax-form-help">Activation makes this approved pack authoritative for quotes in its effective period. A submitter and reviewer must be two different administrators, and you must be a third.</p>
        <label>Type <code>{activationPhrase}</code> to confirm<input required value={confirmation} onChange={event => setConfirmation(event.target.value)}/></label>
        <DialogActions busy={Boolean(busy)} label={busy === 'activate-pack' ? 'Activating…' : 'Activate approved pack'} onCancel={() => setModal(null)}/>
      </form>}
      {modal === 'review' && decision !== 'ACTIVATE' && <form className="tax-form" onSubmit={event => void review(event)}>
        <p className="tax-form-help">Record a meaningful reason for every independent review decision. The submitter cannot review their own item.</p>
        <label>Decision<select value={decision} onChange={event => setDecision(event.target.value)}>
          {(targetPack ? ['APPROVE','REJECT'] : targetProfile ? ['VERIFY','REJECT'] : ['APPROVE','REJECT']).map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label>Reviewer notes<textarea required minLength={8} maxLength={2000} value={reviewNotes} onChange={event => setReviewNotes(event.target.value)}/></label>
        <DialogActions busy={Boolean(busy)} label={busy === 'review' ? 'Saving decision…' : `Record ${decision.toLowerCase()} decision`} onCancel={() => setModal(null)}/>
      </form>}
      {modal === 'quote' && <form className="tax-form" onSubmit={event => void submitQuote(event)}>
        <p className="tax-form-help">This creates an immutable calculation snapshot even when the quote succeeds. Only BAR PEG quotes may specify a volume override.</p>
        <div className="tax-form-grid">
          <label>Outlet ID<input required value={quoteForm.outletId} onChange={event => setQuoteForm(current => ({ ...current, outletId: event.target.value }))}/></label>
          <label>Product ID<input required value={quoteForm.productId} onChange={event => setQuoteForm(current => ({ ...current, productId: event.target.value }))}/></label>
          <label>Channel<select value={quoteForm.channel} onChange={event => setQuoteForm(current => ({ ...current, channel: event.target.value, measureType: event.target.value === 'RETAIL' ? 'UNIT' : 'BOTTLE', volumeMl: '' }))}><option>RETAIL</option><option>BAR</option></select></label>
          <label>Measure<select value={quoteForm.measureType} onChange={event => setQuoteForm(current => ({ ...current, measureType: event.target.value, volumeMl: event.target.value === 'PEG' ? current.volumeMl : '' }))}>{(quoteForm.channel === 'RETAIL' ? ['UNIT'] : ['PEG','BOTTLE','PACKAGED']).map(value => <option key={value}>{value}</option>)}</select></label>
          {quoteForm.channel === 'BAR' && quoteForm.measureType === 'PEG' && <label>Peg volume (ml)<input required type="number" min="1" step="1" value={quoteForm.volumeMl} onChange={event => setQuoteForm(current => ({ ...current, volumeMl: event.target.value }))}/></label>}
          <label>Quantity<input required type="number" min="0.001" max="10000" step="0.001" value={quoteForm.quantity} onChange={event => setQuoteForm(current => ({ ...current, quantity: event.target.value }))}/></label>
        </div>
        {quoteResult && <div className="tax-quote-result"><strong>Total {quoteResult.currency} {quoteResult.lineTotal}</strong><span>Tax {quoteResult.taxAmount} · Snapshot {quoteResult.snapshotId}</span></div>}
        <DialogActions busy={Boolean(busy)} label={busy === 'quote' ? 'Calculating…' : 'Calculate & record snapshot'} onCancel={() => setModal(null)}/>
      </form>}
      {modal === 'invoice' && <form className="tax-form" onSubmit={event => void submitInvoice(event)}>
        <p className="tax-form-help">Only finalized retail sales and paid bar tickets with all corresponding tax snapshots are accepted. This registers evidence metadata, not an invoice document.</p>
        <div className="tax-form-grid">
          <label>Outlet ID<input required value={invoiceForm.outletId} onChange={event => setInvoiceForm(current => ({ ...current, outletId: event.target.value }))}/></label>
          <label>Source type<select value={invoiceForm.sourceType} onChange={event => setInvoiceForm(current => ({ ...current, sourceType: event.target.value }))}><option>RETAIL_SALE</option><option>BAR_TICKET</option></select></label>
          <label>Sale / ticket ID<input required value={invoiceForm.sourceId} onChange={event => setInvoiceForm(current => ({ ...current, sourceId: event.target.value }))}/></label>
          <label>Invoice number<input required minLength={3} maxLength={80} value={invoiceForm.invoiceNumber} onChange={event => setInvoiceForm(current => ({ ...current, invoiceNumber: event.target.value }))}/></label>
          <label>Issued at<input required type="datetime-local" value={invoiceForm.issuedAt} onChange={event => setInvoiceForm(current => ({ ...current, issuedAt: event.target.value }))}/></label>
          <label>Place of supply<input required minLength={2} maxLength={5} value={invoiceForm.placeOfSupply} onChange={event => setInvoiceForm(current => ({ ...current, placeOfSupply: event.target.value.toUpperCase() }))}/></label>
          <label>Seller name<input required value={invoiceForm.sellerName} onChange={event => setInvoiceForm(current => ({ ...current, sellerName: event.target.value }))}/></label>
          <label>Seller GSTIN (optional)<input maxLength={20} value={invoiceForm.sellerGstin} onChange={event => setInvoiceForm(current => ({ ...current, sellerGstin: event.target.value }))}/></label>
          <label className="tax-form-wide">Seller address<input required value={invoiceForm.sellerAddress} onChange={event => setInvoiceForm(current => ({ ...current, sellerAddress: event.target.value }))}/></label>
          <label>Buyer name (optional)<input value={invoiceForm.buyerName} onChange={event => setInvoiceForm(current => ({ ...current, buyerName: event.target.value }))}/></label>
          <label>Buyer GSTIN (optional)<input maxLength={20} value={invoiceForm.buyerGstin} onChange={event => setInvoiceForm(current => ({ ...current, buyerGstin: event.target.value }))}/></label>
          <label className="tax-form-wide">Buyer address (optional)<input value={invoiceForm.buyerAddress} onChange={event => setInvoiceForm(current => ({ ...current, buyerAddress: event.target.value }))}/></label>
          <label className="tax-form-wide">Tax snapshot IDs (comma or newline separated)<textarea required value={invoiceForm.snapshotIds} onChange={event => setInvoiceForm(current => ({ ...current, snapshotIds: event.target.value }))}/></label>
        </div>
        <DialogActions busy={Boolean(busy)} label={busy === 'invoice' ? 'Registering…' : 'Register evidence'} onCancel={() => setModal(null)}/>
      </form>}
    </WorkflowDialog>
  </main>;
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`tax-status tax-status-${status.toLowerCase().replaceAll('_', '-')}`}>{status.replaceAll('_', ' ')}</span>;
}
function formatDate(value?: string) {
  return value ? new Date(value).toLocaleString() : '—';
}
function DataTable({ columns, rows, empty }: { columns: string[]; rows: ReactNode[][]; empty: string }) {
  return rows.length ? <div className="tax-table-wrap"><table><thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div>
    : <p className="tax-empty">{empty}</p>;
}
function DialogActions({ busy, label, onCancel }: { busy: boolean; label: string; onCancel: () => void }) {
  return <div className="tax-dialog-actions"><button type="button" className="platform-button platform-button-secondary" disabled={busy} onClick={onCancel}>Cancel</button><button className="platform-button" disabled={busy}>{label}</button></div>;
}
function WorkflowDialog({ open, title, error, onClose, children }: { open: boolean; title: string; error: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return <dialog ref={ref} className="tax-dialog" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
    if (event.target === ref.current) onClose();
  }}>
    <header><div><p className="tax-eyebrow">Tax &amp; Pricing workflow</p><h3>{title}</h3></div><button type="button" aria-label="Close dialog" onClick={onClose}>×</button></header>
    {error && <div className="tax-alert tax-alert-error" role="alert">{error}</div>}
    {children}
  </dialog>;
}
function modalTitle(modal: Modal, pack: RulePack | null) {
  if (modal === 'pack') return 'Create jurisdiction rule pack';
  if (modal === 'component') return `Source-backed component · ${pack?.pack_code ?? ''}`;
  if (modal === 'profile') return 'Submit product tax profile';
  if (modal === 'price') return 'Submit outlet price';
  if (modal === 'quote') return 'Calculate tax quote';
  if (modal === 'invoice') return 'Register invoice evidence';
  if (modal === 'review') return 'Review or activate tax configuration';
  return '';
}
