import { useCallback, useEffect, useState, type FormEvent } from 'react';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type PartnerType = 'BRAND' | 'DISTRIBUTOR';
type PartnerProfile = {
  partner_type: PartnerType;
  public_name: string;
  gstin: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  status: string;
};
type Supplier = {
  organisation_id: string;
  display_name: string;
  organisation_type: PartnerType;
  public_name: string;
  contact_email: string | null;
  gstin: string | null;
};
type Relationship = {
  id: string;
  supplier_organisation_id: string;
  buyer_organisation_id: string;
  supplier_name: string;
  buyer_name: string;
  status: string;
  requested_at: string;
  decided_at: string | null;
};
type Product = { product_id: string; sku: string; name: string; pack_size_ml: number | null; product_type: string };
type CatalogueItem = {
  catalogue_item_id: string;
  product_id: string;
  trade_sku: string | null;
  trade_price: number;
  minimum_order_quantity: number;
  status: string;
  sku: string;
  name: string;
};
type BuyerCatalogueItem = {
  catalogue_item_id: string;
  product_id: string;
  trade_sku: string | null;
  trade_price: number;
  minimum_order_quantity: number;
  sku: string;
  name: string;
};
type TradeOrder = {
  id: string;
  order_number: string;
  supplier_organisation_id: string;
  buyer_organisation_id: string;
  supplier_name: string;
  buyer_name: string;
  status: string;
  subtotal: number;
};
type FulfilmentEvidence = {
  id: string;
  event_type: string;
  reference_number: string | null;
  quantity_received: number | null;
  notes: string | null;
  evidence_uri: string | null;
  created_at: string;
};
type FulfilmentEvidenceDraft = {
  eventType: 'DISPATCH_NOTE' | 'CARRIER_HANDOFF' | 'DELIVERY_ATTEMPT' | 'BUYER_RECEIPT' | 'RECEIPT_EXCEPTION';
  referenceNumber: string;
  quantityReceived: string;
  notes: string;
  evidenceUri: string;
};
type VisitOutlet = { outlet_id: string; outlet_name: string; organisation_name: string };
type FieldVisit = {
  id: string;
  outlet_id: string;
  outlet_name: string;
  visit_status: string;
  notes: string | null;
  check_in_at: string | null;
  check_out_at: string | null;
};
type Campaign = { campaign_id: string; outlet_id: string; name: string; outlet_name: string; starts_at: string | null; ends_at: string | null };
type Claim = { id: string; campaign_name: string; outlet_name: string; claim_reference: string; requested_benefit: number; status: string };
type ProductDraft = { productId: string; tradeSku: string; tradePrice: string; minimumOrderQuantity: string };

function statusClass(status: string) {
  return status.toLowerCase().replaceAll('_', '-');
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

export default function TradePortalWorkspace({
  token,
  organisationId = '',
  roleCode = '',
  permissions = []
}: {
  token: string;
  organisationId?: string;
  roleCode?: string;
  permissions?: string[];
}) {
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [orders, setOrders] = useState<TradeOrder[]>([]);
  const [evidenceOrder, setEvidenceOrder] = useState<TradeOrder | null>(null);
  const [fulfilmentEvidence, setFulfilmentEvidence] = useState<FulfilmentEvidence[]>([]);
  const [evidenceDraft, setEvidenceDraft] = useState<FulfilmentEvidenceDraft>({
    eventType: 'DISPATCH_NOTE',
    referenceNumber: '',
    quantityReceived: '',
    notes: '',
    evidenceUri: '',
  });
  const [visitOutlets, setVisitOutlets] = useState<VisitOutlet[]>([]);
  const [fieldVisits, setFieldVisits] = useState<FieldVisit[]>([]);
  const [visitOutletId, setVisitOutletId] = useState('');
  const [visitNotes, setVisitNotes] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [catalogue, setCatalogue] = useState<BuyerCatalogueItem[]>([]);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [brandCampaigns, setBrandCampaigns] = useState<Campaign[]>([]);
  const [myClaims, setMyClaims] = useState<Claim[]>([]);
  const [partnerProfile, setPartnerProfile] = useState<PartnerProfile | null>(null);
  const [profileDraft, setProfileDraft] = useState({ publicName: '', gstin: '', contactEmail: '', contactPhone: '' });
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [catalogueItems, setCatalogueItems] = useState<CatalogueItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [productDraft, setProductDraft] = useState<ProductDraft>({ productId: '', tradeSku: '', tradePrice: '', minimumOrderQuantity: '1' });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const partnerType: PartnerType | null = roleCode.startsWith('BRAND_')
    ? 'BRAND'
    : roleCode.startsWith('DISTRIBUTOR_') ? 'DISTRIBUTOR' : null;
  const isBuyer = ['RETAIL_OWNER', 'RETAIL_MANAGER', 'BAR_OWNER', 'BAR_MANAGER'].includes(roleCode);
  const canManageTrade = permissions.includes('trade:manage');
  const canReadTrade = permissions.includes('trade:read');
  const canRecordVisits = permissions.includes('trade:visit');
  const canSubmitBrandClaim = permissions.includes('brand:claim');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const request = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    const response = await fetch(`${API}/api/v1${path}`, {
      ...init,
      headers: { ...headers, ...(init.headers || {}) }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error?.message || body?.error?.code || `Request failed (${response.status})`);
    if (!body || !('data' in body)) throw new Error('The server returned an invalid response.');
    return body.data as T;
  }, [token]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [relationshipRows, orderRows, campaigns, claims, profile, supplierRows, ownItems, ownProducts, eligibleVisitOutlets, visitRows] = await Promise.all([
        canReadTrade ? request<Relationship[]>('/trade/relationships') : Promise.resolve([]),
        canReadTrade ? request<TradeOrder[]>('/trade/orders') : Promise.resolve([]),
        canSubmitBrandClaim ? request<Campaign[]>('/brand-portal/available-campaigns') : Promise.resolve([]),
        canSubmitBrandClaim ? request<Claim[]>('/brand-portal/my-claims') : Promise.resolve([]),
        partnerType ? request<PartnerProfile | null>('/trade/profile') : Promise.resolve(null),
        isBuyer ? request<Supplier[]>('/trade/partners') : Promise.resolve([]),
        partnerType ? request<CatalogueItem[]>('/trade/catalogue/own') : Promise.resolve([]),
        partnerType && canManageTrade ? request<Product[]>('/trade/products/own') : Promise.resolve([]),
        canRecordVisits ? request<VisitOutlet[]>('/trade/visit-outlets') : Promise.resolve([]),
        canRecordVisits ? request<FieldVisit[]>('/trade/visits') : Promise.resolve([]),
      ]);
      if (![relationshipRows, orderRows, campaigns, claims, supplierRows, ownItems, ownProducts, eligibleVisitOutlets, visitRows].every(Array.isArray)) {
        throw new Error('The trade workspace response is invalid.');
      }
      setRelationships(relationshipRows);
      setOrders(orderRows);
      setBrandCampaigns(campaigns);
      setMyClaims(claims);
      setPartnerProfile(profile);
      setSuppliers(supplierRows);
      setCatalogueItems(ownItems);
      setProducts(ownProducts);
      setVisitOutlets(eligibleVisitOutlets);
      setFieldVisits(visitRows);
      if (profile) {
        setProfileDraft({
          publicName: profile.public_name,
          gstin: profile.gstin ?? '',
          contactEmail: profile.contact_email ?? '',
          contactPhone: profile.contact_phone ?? ''
        });
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load trade workspace.');
    } finally {
      setLoading(false);
    }
  }, [canManageTrade, canReadTrade, canRecordVisits, canSubmitBrandClaim, isBuyer, partnerType, request]);

  useEffect(() => { void refresh(); }, [refresh]);

  const availableSuppliers = suppliers.filter(supplier => !relationships.some(relationship =>
    relationship.supplier_organisation_id === supplier.organisation_id
    && ['PENDING', 'ACTIVE'].includes(relationship.status)));
  const activeBuyerRelationships = relationships.filter(relationship =>
    relationship.buyer_organisation_id === organisationId && relationship.status === 'ACTIVE');
  const selectedProductListing = catalogueItems.find(item => item.product_id === productDraft.productId);
  const profileApproved = partnerProfile?.status === 'APPROVED';

  async function savePartnerProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!partnerType) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await request<PartnerProfile>('/trade/profile', {
        method: 'POST',
        body: JSON.stringify({
          ...profileDraft,
          partnerType,
          publicName: profileDraft.publicName.trim(),
          gstin: profileDraft.gstin.trim() || undefined,
          contactEmail: profileDraft.contactEmail.trim() || undefined,
          contactPhone: profileDraft.contactPhone.trim() || undefined
        })
      });
      setPartnerProfile(result);
      setMessage('Trade partner profile submitted. Platform review is required before supplier discovery and ordering.');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to submit trade partner profile.');
    } finally {
      setBusy(false);
    }
  }

  async function requestRelationship(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supplierId) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/trade/relationships', {
        method: 'POST',
        body: JSON.stringify({ supplierOrganisationId: supplierId })
      });
      setMessage('Trade relationship request submitted to the supplier.');
      setSupplierId('');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to request trade relationship.');
    } finally {
      setBusy(false);
    }
  }

  async function decideRelationship(relationship: Relationship, decision: 'ACTIVE' | 'REJECTED') {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/trade/relationships/${relationship.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision })
      });
      setMessage(`Relationship with ${relationship.buyer_name} ${decision === 'ACTIVE' ? 'approved' : 'rejected'}.`);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update trade relationship.');
    } finally {
      setBusy(false);
    }
  }

  async function checkInToOutlet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!visitOutletId) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/trade/visits', {
        method: 'POST',
        body: JSON.stringify({ outletId: visitOutletId, notes: visitNotes.trim() || undefined })
      });
      setVisitNotes('');
      setMessage('Field visit checked in.');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to start field visit.');
    } finally {
      setBusy(false);
    }
  }

  async function checkOutFromOutlet(visit: FieldVisit) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/trade/visits/${visit.id}/checkout`, { method: 'POST' });
      setMessage(`Visit to ${visit.outlet_name} completed.`);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to complete field visit.');
    } finally {
      setBusy(false);
    }
  }

  async function loadCatalogue() {
    if (!supplierId) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      setCatalogue(await request<BuyerCatalogueItem[]>(`/trade/catalogue?supplierOrganisationId=${encodeURIComponent(supplierId)}`));
      setQuantities({});
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Catalogue unavailable.');
      setCatalogue([]);
    } finally {
      setBusy(false);
    }
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const lines = catalogue.filter(item => Number(quantities[item.catalogue_item_id] || 0) > 0)
      .map(item => ({ catalogueItemId: item.catalogue_item_id, quantity: Number(quantities[item.catalogue_item_id]) }));
    if (!supplierId || !lines.length) {
      setError('Select an active supplier and enter at least one order quantity.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/trade/orders', {
        method: 'POST',
        body: JSON.stringify({ supplierOrganisationId: supplierId, orderNumber: `PO-${Date.now()}`, lines })
      });
      setQuantities({});
      setMessage('Purchase order submitted. Supplier acceptance is still required.');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Order submission failed.');
    } finally {
      setBusy(false);
    }
  }

  function chooseProduct(productId: string) {
    const item = catalogueItems.find(row => row.product_id === productId);
    setProductDraft({
      productId,
      tradeSku: item?.trade_sku ?? '',
      tradePrice: item ? String(item.trade_price) : '',
      minimumOrderQuantity: item ? String(item.minimum_order_quantity) : '1'
    });
  }

  async function saveCatalogueItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!productDraft.productId || !profileApproved) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/trade/catalogue', {
        method: 'POST',
        body: JSON.stringify({
          productId: productDraft.productId,
          tradeSku: productDraft.tradeSku.trim() || undefined,
          tradePrice: Number(productDraft.tradePrice),
          minimumOrderQuantity: Number(productDraft.minimumOrderQuantity)
        })
      });
      setMessage('Trade catalogue listing saved.');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save trade catalogue listing.');
    } finally {
      setBusy(false);
    }
  }

  async function submitBrandClaim(campaign: Campaign) {
    const claimReference = window.prompt('Claim reference (required):')?.trim();
    if (!claimReference) return;
    const evidenceUri = window.prompt('Evidence URI (HTTPS or S3):')?.trim();
    if (!evidenceUri) return;
    const benefit = Number(window.prompt('Requested benefit amount (evidence only; no payout):', '0') ?? '0');
    if (!Number.isFinite(benefit) || benefit < 0) {
      setError('Requested benefit must be a non-negative number.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/brand-portal/campaigns/${campaign.campaign_id}/claims`, {
        method: 'POST',
        body: JSON.stringify({ outletId: campaign.outlet_id, claimReference, requestedBenefit: benefit, evidence: [evidenceUri] })
      });
      setMessage('Campaign claim evidence submitted. No payable or payout was created.');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Claim submission failed.');
    } finally {
      setBusy(false);
    }
  }

  async function transitionOrder(order: TradeOrder, status: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/trade/orders/${order.id}/status`, { method: 'POST', body: JSON.stringify({ status }) });
      setMessage(`Order ${order.order_number} moved to ${status.toLowerCase()}.`);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Status update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function openFulfilmentEvidence(order: TradeOrder) {
    setEvidenceOrder(order);
    setFulfilmentEvidence([]);
    const isSupplier = order.supplier_organisation_id === organisationId;
    setEvidenceDraft({
      eventType: isSupplier ? 'DISPATCH_NOTE' : order.status === 'DISPATCHED' ? 'BUYER_RECEIPT' : 'RECEIPT_EXCEPTION',
      referenceNumber: '',
      quantityReceived: '',
      notes: '',
      evidenceUri: '',
    });
    setError('');
    try {
      setFulfilmentEvidence(await request<FulfilmentEvidence[]>(`/trade/orders/${order.id}/fulfilment-evidence`));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load fulfilment evidence.');
    }
  }

  async function submitFulfilmentEvidence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!evidenceOrder) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request(`/trade/orders/${evidenceOrder.id}/fulfilment-evidence`, {
        method: 'POST',
        body: JSON.stringify({
          eventType: evidenceDraft.eventType,
          referenceNumber: evidenceDraft.referenceNumber.trim() || undefined,
          quantityReceived: evidenceDraft.quantityReceived ? Number(evidenceDraft.quantityReceived) : undefined,
          notes: evidenceDraft.notes.trim() || undefined,
          evidenceUri: evidenceDraft.evidenceUri.trim() || undefined,
        })
      });
      setMessage('Fulfilment evidence recorded.');
      setEvidenceDraft(value => ({ ...value, referenceNumber: '', quantityReceived: '', notes: '', evidenceUri: '' }));
      try {
        setFulfilmentEvidence(await request<FulfilmentEvidence[]>(`/trade/orders/${evidenceOrder.id}/fulfilment-evidence`));
      } catch (reason) {
        const detail = reason instanceof Error ? reason.message : 'Unknown refresh error';
        setError(`Evidence was recorded, but the evidence list could not be refreshed: ${detail}`);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to record fulfilment evidence.');
    } finally {
      setBusy(false);
    }
  }

  const evidenceIsSupplier = evidenceOrder?.supplier_organisation_id === organisationId;
  const evidenceOptions: Array<{ value: FulfilmentEvidenceDraft['eventType']; label: string }> = evidenceIsSupplier
    ? [
      { value: 'DISPATCH_NOTE', label: 'Dispatch note' },
      { value: 'CARRIER_HANDOFF', label: 'Carrier handoff' },
      { value: 'DELIVERY_ATTEMPT', label: 'Delivery attempt' },
    ]
    : [
      ...(evidenceOrder?.status === 'DISPATCHED' ? [{ value: 'BUYER_RECEIPT' as const, label: 'Buyer receipt' }] : []),
      { value: 'RECEIPT_EXCEPTION', label: 'Receipt exception' },
    ];

  return <div className="workspace-stack trade-portal-workspace">
    <div className="notice"><strong>Trade portal</strong><span>Manage supplier relationships, approved trade catalogue, purchase orders and fulfilment evidence. Regulatory and tax checks remain authoritative at the outlet transaction boundary.</span></div>
    {error && <p className="device-warning" role="alert">{error}</p>}
    {message && <p className="success-message" role="status">{message}</p>}

    {partnerType && <section className="panel">
      <div className="panel-head"><div><h2>Trade partner profile</h2><p>Profile details are reviewed separately from your brand or distributor operating profile.</p></div>
        <span className={`trade-status ${statusClass(partnerProfile?.status ?? 'NOT_SUBMITTED')}`}>{partnerProfile?.status?.replaceAll('_', ' ') ?? 'NOT SUBMITTED'}</span>
      </div>
      {canManageTrade ? <form className="trade-profile-form" onSubmit={event => void savePartnerProfile(event)}>
        <label>Public partner name<input required minLength={2} maxLength={160} value={profileDraft.publicName} onChange={event => setProfileDraft(value => ({ ...value, publicName: event.target.value }))} /></label>
        <label>GSTIN (optional)<input maxLength={15} value={profileDraft.gstin} onChange={event => setProfileDraft(value => ({ ...value, gstin: event.target.value }))} /></label>
        <label>Contact email<input type="email" maxLength={254} value={profileDraft.contactEmail} onChange={event => setProfileDraft(value => ({ ...value, contactEmail: event.target.value }))} /></label>
        <label>Contact phone<input maxLength={30} value={profileDraft.contactPhone} onChange={event => setProfileDraft(value => ({ ...value, contactPhone: event.target.value }))} /></label>
        <p className="trade-profile-hint">{profileApproved ? 'Saving changes returns this profile to SUBMITTED and requires another Platform Admin review.' : 'An approved profile is required for supplier discovery, catalogue publication and new trade orders.'}</p>
        <button className="primary-button" disabled={busy || loading}>{busy ? 'Submitting…' : partnerProfile ? 'Submit profile for review' : 'Submit trade partner profile'}</button>
      </form> : <p className="trade-profile-hint">Read-only profile status. A partner administrator can submit or update this profile.</p>}
    </section>}

    {canRecordVisits && <section className="panel">
      <div className="panel-head"><div><h2>Field visits</h2><p>Check in only to outlets assigned to your organisation or an enrolled trade scheme. Check-out records completion.</p></div><span className="tag">{fieldVisits.length} visits</span></div>
      <form className="trade-visit-form" onSubmit={event => void checkInToOutlet(event)}>
        <label>Assigned outlet<select required aria-label="Assigned outlet" value={visitOutletId} onChange={event => setVisitOutletId(event.target.value)}>
          <option value="">Select an eligible outlet</option>
          {visitOutlets.map(outlet => <option key={outlet.outlet_id} value={outlet.outlet_id}>{outlet.outlet_name} · {outlet.organisation_name}</option>)}
        </select></label>
        <label>Visit notes (optional)<input maxLength={1000} value={visitNotes} onChange={event => setVisitNotes(event.target.value)}/></label>
        <button className="primary-button" disabled={busy || loading || !visitOutlets.length}>Check in</button>
        {!visitOutlets.length && !loading && <small>No active assigned outlets are available for a visit.</small>}
      </form>
      <div className="table-wrap"><table><thead><tr><th>Outlet</th><th>Status</th><th>Check-in</th><th>Check-out</th><th>Notes</th><th>Action</th></tr></thead><tbody>
        {fieldVisits.map(visit => {
          const visitStatus = visit.check_out_at ? 'COMPLETED' : visit.check_in_at ? 'IN PROGRESS' : visit.visit_status.replaceAll('_', ' ');
          return <tr key={visit.id}><td>{visit.outlet_name}</td><td>{visitStatus}</td>
            <td>{formatDateTime(visit.check_in_at)}</td><td>{formatDateTime(visit.check_out_at)}</td><td>{visit.notes || '—'}</td>
            <td>{visit.check_in_at && !visit.check_out_at
              ? <button type="button" className="text-button" disabled={busy} onClick={() => void checkOutFromOutlet(visit)}>Check out</button> : '—'}</td>
          </tr>;
        })}
        {!loading && !fieldVisits.length && <tr><td colSpan={6}>No field visits recorded.</td></tr>}
        {loading && <tr><td colSpan={6} role="status">Loading field visits…</td></tr>}
      </tbody></table></div>
    </section>}

    {canReadTrade && <section className="panel">
      <div className="panel-head"><div><h2>Trade relationships</h2><p>Buyer requests are sent to the supplier for approval. Platform Admins inspect this list but do not decide tenant relationships.</p></div><span className="tag">{relationships.length} relationships</span></div>
      {isBuyer && canManageTrade && <form className="trade-request-form" onSubmit={event => void requestRelationship(event)}>
        <label>Approved supplier<select required aria-label="Approved supplier" value={supplierId} onChange={event => setSupplierId(event.target.value)}>
          <option value="">Select a trade supplier</option>
          {availableSuppliers.map(supplier => <option key={supplier.organisation_id} value={supplier.organisation_id}>
            {supplier.public_name || supplier.display_name} · {supplier.organisation_type}
          </option>)}
        </select></label>
        <button className="primary-button" disabled={busy || loading || !availableSuppliers.length}>Request relationship</button>
        {!availableSuppliers.length && <small>No additional approved suppliers are available to request.</small>}
      </form>}
      <div className="table-wrap"><table><thead><tr><th>Supplier</th><th>Buyer</th><th>Status</th><th>Requested</th><th>Action</th></tr></thead><tbody>
        {relationships.map(relationship => {
          const canDecide = canManageTrade && Boolean(organisationId)
            && relationship.supplier_organisation_id === organisationId && relationship.status === 'PENDING';
          return <tr key={relationship.id}>
            <td>{relationship.supplier_name}</td><td>{relationship.buyer_name}</td>
            <td><span className={`trade-status ${statusClass(relationship.status)}`}>{relationship.status.replaceAll('_', ' ')}</span></td>
            <td>{formatDate(relationship.requested_at)}</td>
            <td>{canDecide
              ? <div className="trade-row-actions">
                <button type="button" className="text-button" disabled={busy} onClick={() => void decideRelationship(relationship, 'ACTIVE')}>Approve</button>
                <button type="button" className="text-button trade-reject-button" disabled={busy} onClick={() => void decideRelationship(relationship, 'REJECTED')}>Reject</button>
              </div>
              : relationship.decided_at ? `Decided ${formatDate(relationship.decided_at)}` : '—'}</td>
          </tr>;
        })}
        {!loading && !relationships.length && <tr><td colSpan={5}>No trade relationships found.</td></tr>}
        {loading && <tr><td colSpan={5} role="status">Loading trade relationships…</td></tr>}
      </tbody></table></div>
    </section>}

    {partnerType && canManageTrade && <section className="panel">
      <div className="panel-head"><div><h2>Supplier catalogue</h2><p>Publish only products owned by this organisation. Trade prices and minimum quantities are separate from outlet retail pricing.</p></div><span className="tag">{catalogueItems.length} listings</span></div>
      {!profileApproved && <p className="trade-profile-hint">Catalogue publication is unavailable until the trade partner profile is approved.</p>}
      <form className="trade-catalogue-form" onSubmit={event => void saveCatalogueItem(event)}>
        <label>Owned product<select required aria-label="Owned product" value={productDraft.productId} onChange={event => chooseProduct(event.target.value)}>
          <option value="">Select a product</option>
          {products.map(product => <option key={product.product_id} value={product.product_id}>{product.name} · {product.sku}</option>)}
        </select></label>
        <label>Trade SKU (optional)<input maxLength={80} value={productDraft.tradeSku} onChange={event => setProductDraft(value => ({ ...value, tradeSku: event.target.value }))} /></label>
        <label>Trade price<input required type="number" min="0" step="0.01" value={productDraft.tradePrice} onChange={event => setProductDraft(value => ({ ...value, tradePrice: event.target.value }))} /></label>
        <label>Minimum order quantity<input required type="number" min="0.001" step="0.001" value={productDraft.minimumOrderQuantity} onChange={event => setProductDraft(value => ({ ...value, minimumOrderQuantity: event.target.value }))} /></label>
        <button className="primary-button" disabled={busy || loading || !profileApproved || !products.length}>
          {busy ? 'Saving listing…' : selectedProductListing ? 'Update listing' : 'Publish listing'}
        </button>
        {!products.length && !loading && <small>No active products owned by this organisation are available to publish.</small>}
      </form>
      <div className="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Trade SKU</th><th>Price</th><th>Minimum quantity</th><th>Status</th><th>Action</th></tr></thead><tbody>
        {catalogueItems.map(item => <tr key={item.catalogue_item_id}>
          <td>{item.name}</td><td>{item.sku}</td><td>{item.trade_sku || '—'}</td><td>{Number(item.trade_price).toFixed(2)}</td>
          <td>{item.minimum_order_quantity}</td><td>{item.status}</td>
          <td><button type="button" className="text-button" disabled={busy || !profileApproved} onClick={() => chooseProduct(item.product_id)}>Edit</button></td>
        </tr>)}
        {!loading && !catalogueItems.length && <tr><td colSpan={7}>No trade catalogue listings yet.</td></tr>}
        {loading && <tr><td colSpan={7} role="status">Loading supplier catalogue…</td></tr>}
      </tbody></table></div>
    </section>}

    {isBuyer && <section className="panel">
      <div className="panel-head"><div><h2>Create purchase order</h2><p>Choose an active supplier relationship and order quantities meeting supplier minimums.</p></div></div>
      <form className="trade-request-form" onSubmit={event => void submitOrder(event)}>
        <label>Active supplier relationship<select required aria-label="Active supplier relationship" value={supplierId} onChange={event => { setSupplierId(event.target.value); setCatalogue([]); setQuantities({}); }}>
          <option value="">Select an active supplier</option>
          {activeBuyerRelationships.map(relationship => <option key={relationship.supplier_organisation_id} value={relationship.supplier_organisation_id}>{relationship.supplier_name}</option>)}
        </select></label>
        <button type="button" className="secondary-button" disabled={busy || !supplierId} onClick={() => void loadCatalogue()}>Load catalogue</button>
        {catalogue.length > 0 && <button className="primary-button" disabled={busy}>Submit purchase order</button>}
        {!activeBuyerRelationships.length && <small>An approved supplier relationship is required before ordering.</small>}
      </form>
      {catalogue.length > 0 && <div className="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Trade price</th><th>MOQ</th><th>Quantity</th></tr></thead><tbody>
        {catalogue.map(item => <tr key={item.catalogue_item_id}><td>{item.name}</td><td>{item.trade_sku || item.sku}</td>
          <td>{Number(item.trade_price).toFixed(2)}</td><td>{item.minimum_order_quantity}</td>
          <td><input aria-label={`Quantity ${item.name}`} type="number" min={item.minimum_order_quantity} step="0.001"
            value={quantities[item.catalogue_item_id] || ''}
            onChange={event => setQuantities(value => ({ ...value, [item.catalogue_item_id]: event.target.value }))} /></td>
        </tr>)}</tbody></table></div>}
    </section>}

    {canReadTrade && <section className="panel"><div className="panel-head"><div><h2>Purchase orders &amp; fulfilment</h2><p>Supplier-side status actions follow the permitted order lifecycle.</p></div><span className="tag">{orders.length} orders</span></div>
      <div className="table-wrap"><table><thead><tr><th>Order</th><th>Supplier</th><th>Buyer</th><th>Status</th><th>Subtotal</th><th>Action</th></tr></thead><tbody>
        {orders.map(order => {
          const isSupplier = Boolean(organisationId) && order.supplier_organisation_id === organisationId;
          const isOrderBuyer = Boolean(organisationId) && order.buyer_organisation_id === organisationId;
          const canRejectOrder = isSupplier && order.status === 'SUBMITTED';
          let nextStatus = '';
          let actionLabel = '';
          if (isSupplier && order.status === 'SUBMITTED') { nextStatus = 'ACCEPTED'; actionLabel = 'Accept'; }
          else if (isSupplier && order.status === 'ACCEPTED') { nextStatus = 'PROCESSING'; actionLabel = 'Process'; }
          else if (isSupplier && order.status === 'PROCESSING') { nextStatus = 'DISPATCHED'; actionLabel = 'Dispatch'; }
          else if (isSupplier && order.status === 'DISPATCHED') { nextStatus = 'DELIVERED'; actionLabel = 'Mark delivered'; }
          else if (isOrderBuyer && ['SUBMITTED', 'ACCEPTED'].includes(order.status)) { nextStatus = 'CANCELLED'; actionLabel = 'Cancel'; }
          return <tr key={order.id}><td>{order.order_number}</td><td>{order.supplier_name}</td><td>{order.buyer_name}</td>
            <td><span className={`trade-status ${statusClass(order.status)}`}>{order.status.replaceAll('_', ' ')}</span></td>
            <td>{Number(order.subtotal).toFixed(2)}</td>
            <td><div className="trade-row-actions">
              {canManageTrade && canRejectOrder
                ? <>
                  <button type="button" className="text-button" disabled={busy} onClick={() => void transitionOrder(order, 'ACCEPTED')}>Accept</button>
                  <button type="button" className="text-button trade-reject-button" disabled={busy} onClick={() => void transitionOrder(order, 'REJECTED')}>Reject</button>
                </>
                : canManageTrade && nextStatus
                  ? <button type="button" className={`text-button ${nextStatus === 'CANCELLED' ? 'trade-reject-button' : ''}`} disabled={busy}
                    onClick={() => void transitionOrder(order, nextStatus)}>{actionLabel}</button> : null}
              {(isSupplier || isOrderBuyer) && <button type="button" className="text-button" onClick={() => void openFulfilmentEvidence(order)}>Evidence</button>}
            </div></td>
          </tr>;
        })}
        {!loading && !orders.length && <tr><td colSpan={6}>No purchase orders found.</td></tr>}
        {loading && <tr><td colSpan={6} role="status">Loading trade orders…</td></tr>}
      </tbody></table></div>
      {evidenceOrder && <section className="trade-evidence-panel" aria-label={`Fulfilment evidence for ${evidenceOrder.order_number}`}>
        <div className="panel-head"><div><h3>Fulfilment evidence · {evidenceOrder.order_number}</h3>
          <p>Evidence is append-only and does not post inventory or accounting records.</p></div>
          <button type="button" className="text-button" onClick={() => setEvidenceOrder(null)}>Close</button>
        </div>
        {canManageTrade && <form className="trade-evidence-form" onSubmit={event => void submitFulfilmentEvidence(event)}>
          <label>Event type<select required value={evidenceDraft.eventType} onChange={event => {
            const eventType = evidenceOptions.find(option => option.value === event.target.value)?.value;
            if (eventType) setEvidenceDraft(value => ({ ...value, eventType }));
          }}>
            {evidenceOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select></label>
          <label>Reference number (optional)<input maxLength={120} value={evidenceDraft.referenceNumber} onChange={event => setEvidenceDraft(value => ({ ...value, referenceNumber: event.target.value }))}/></label>
          {['BUYER_RECEIPT', 'RECEIPT_EXCEPTION'].includes(evidenceDraft.eventType) && <label>Quantity received (optional)<input type="number" min="0" step="0.001" value={evidenceDraft.quantityReceived} onChange={event => setEvidenceDraft(value => ({ ...value, quantityReceived: event.target.value }))}/></label>}
          <label>Evidence URL (optional)<input type="url" maxLength={1000} value={evidenceDraft.evidenceUri} onChange={event => setEvidenceDraft(value => ({ ...value, evidenceUri: event.target.value }))}/></label>
          <label className="trade-evidence-notes">Notes (optional)<textarea maxLength={2000} value={evidenceDraft.notes} onChange={event => setEvidenceDraft(value => ({ ...value, notes: event.target.value }))}/></label>
          <button className="primary-button" disabled={busy}>{busy ? 'Recording…' : 'Record evidence'}</button>
        </form>}
        <div className="table-wrap"><table><thead><tr><th>Event</th><th>Reference</th><th>Quantity</th><th>Notes</th><th>Evidence URL</th><th>Recorded</th></tr></thead><tbody>
          {fulfilmentEvidence.map(item => <tr key={item.id}><td>{item.event_type.replaceAll('_', ' ')}</td><td>{item.reference_number || '—'}</td>
            <td>{item.quantity_received ?? '—'}</td><td>{item.notes || '—'}</td><td>{item.evidence_uri || '—'}</td><td>{formatDate(item.created_at)}</td></tr>)}
          {!fulfilmentEvidence.length && <tr><td colSpan={6}>No fulfilment evidence recorded.</td></tr>}
        </tbody></table></div>
      </section>}
    </section>}

    {canSubmitBrandClaim && <section className="panel"><div className="panel-head"><div><h2>Brand campaigns &amp; benefit claims</h2><p>Only campaigns targeted to your active outlets under an approved brand relationship are shown. Claims are evidence records, not payouts.</p></div><span className="tag">{brandCampaigns.length} eligible</span></div>
      <div className="table-wrap"><table><thead><tr><th>Campaign</th><th>Outlet</th><th>Period</th><th>Action</th></tr></thead><tbody>
        {brandCampaigns.map(campaign => <tr key={`${campaign.campaign_id}-${campaign.outlet_id}`}><td>{campaign.name}</td><td>{campaign.outlet_name}</td>
          <td>{formatDate(campaign.starts_at)} – {formatDate(campaign.ends_at)}</td>
          <td><button type="button" className="text-button" disabled={busy} onClick={() => void submitBrandClaim(campaign)}>Submit evidence claim</button></td>
        </tr>)}
        {!loading && !brandCampaigns.length && <tr><td colSpan={4}>No active targeted brand campaigns are currently available.</td></tr>}
      </tbody></table></div>
      <div className="panel-head"><div><h3>My campaign claims</h3></div><span className="tag">{myClaims.length}</span></div>
      <div className="table-wrap"><table><thead><tr><th>Campaign</th><th>Outlet</th><th>Reference</th><th>Requested benefit</th><th>Status</th></tr></thead><tbody>
        {myClaims.map(claim => <tr key={claim.id}><td>{claim.campaign_name}</td><td>{claim.outlet_name}</td><td>{claim.claim_reference}</td>
          <td>{Number(claim.requested_benefit).toFixed(2)}</td><td>{claim.status}</td></tr>)}
        {!loading && !myClaims.length && <tr><td colSpan={5}>No claims submitted.</td></tr>}
      </tbody></table></div>
    </section>}
  </div>;
}
