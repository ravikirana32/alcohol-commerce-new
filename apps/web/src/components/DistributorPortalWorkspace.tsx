import { useCallback, useEffect, useState } from 'react';
import { ActionGuard } from '../ActionGuard';

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080';
type Row = Record<string, any>;
export default function DistributorPortalWorkspace({ token }: { token: string }) {
  const [profile,setProfile]=useState<Row|null>(null);
  const [dashboard,setDashboard]=useState<Row|null>(null);
  const [outlets,setOutlets]=useState<Row[]>([]);
  const [orders,setOrders]=useState<Row[]>([]);
  const [form,setForm]=useState({publicName:'',gstin:'',contactEmail:'',contactPhone:'',territory:'{}'});
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const headers={Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
  const request=useCallback(async(path:string,init:RequestInit={})=>{
    const response=await fetch(`${API}/api/v1${path}`,{...init,headers:{...headers,...(init.headers||{})}});
    const body=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(body?.error?.message||body?.error?.code||`Request failed (${response.status})`);
    return body.data;
  },[token]);
  const refresh=useCallback(async()=>{
    try{
      const [p,d,o,a]=await Promise.all([request('/distributor-portal/profile'),request('/distributor-portal/dashboard'),request('/distributor-portal/orders'),request('/distributor-portal/outlets')]);
      setProfile(p);setDashboard(d);setOrders(o||[]);setOutlets(a||[]);
      if(p)setForm({publicName:p.public_name||'',gstin:p.gstin||'',contactEmail:p.contact_email||'',contactPhone:p.contact_phone||'',territory:JSON.stringify(p.territory||{},null,2)});
    }catch(e){setMessage(e instanceof Error?e.message:'Unable to load distributor portal');}
  },[request]);
  useEffect(()=>{void refresh();},[refresh]);
  const save=async()=>{
    setBusy(true);setMessage('');
    try{
      const territory=JSON.parse(form.territory||'{}');
      await request('/distributor-portal/profile',{method:'PUT',body:JSON.stringify({...form,territory,contact:{email:form.contactEmail,phone:form.contactPhone}})});
      setMessage('Distributor profile saved. Verification has returned to PENDING and requires platform review.');await refresh();
    }catch(e){setMessage(e instanceof Error?e.message:'Profile save failed');}
    finally{setBusy(false);}
  };
  const transition=async(order:Row,status:string)=>{
    setBusy(true);setMessage('');
    try{
      await request(`/trade/orders/${order.id}/status`,{method:'POST',body:JSON.stringify({status})});
      if(status==='DISPATCHED')await request(`/trade/orders/${order.id}/fulfilment-evidence`,{method:'POST',body:JSON.stringify({eventType:'DISPATCH_NOTE',referenceNumber:`DSP-${order.order_number}`,notes:'Dispatch recorded in Distributor Portal'})});
      await refresh();
    }catch(e){setMessage(e instanceof Error?e.message:'Order transition failed');}
    finally{setBusy(false);}
  };
  return <div className="workspace-stack">
    <div className="notice"><strong>Distributor Portal</strong><span>Manage distributor identity, verification, assigned outlet network and B2B order fulfilment. Financial settlement, inventory receipt and statutory alcohol-sale approval remain separate controlled workflows.</span></div>
    {message&&<div className="notice" role="status">{message}</div>}
    <section className="panel"><div className="panel-head"><div><h2>Distributor performance</h2><p>Live counts from assigned outlets, active trade relationships and supplier-side orders.</p></div><span className="tag">{dashboard?.verificationStatus||'Loading'}</span></div>
      <div className="stats"><div className="stat-card"><span>Assigned outlets</span><strong>{dashboard?.assignments?.active??'—'}</strong><small>{dashboard?.assignments?.total??0} total</small></div><div className="stat-card"><span>Active relationships</span><strong>{dashboard?.relationships?.active??'—'}</strong><small>{dashboard?.relationships?.total??0} total</small></div><div className="stat-card"><span>Orders awaiting action</span><strong>{dashboard?.orders?.awaiting??'—'}</strong><small>{dashboard?.orders?.total??0} total</small></div><div className="stat-card"><span>Dispatched orders</span><strong>{dashboard?.orders?.dispatched??'—'}</strong><small>Awaiting delivery completion</small></div></div>
    </section>
    <section className="panel"><div className="panel-head"><div><h2>Distributor identity & verification</h2><p>Any profile edit resets verification to PENDING until platform review is completed.</p></div><span className="tag">{profile?.verification_status||'NOT SUBMITTED'}</span></div>
      <div className="form-grid"><label>Public distributor name<input aria-label="Public distributor name" value={form.publicName} onChange={e=>setForm(v=>({...v,publicName:e.target.value}))}/></label><label>GSTIN<input value={form.gstin} onChange={e=>setForm(v=>({...v,gstin:e.target.value}))}/></label><label>Contact email<input type="email" value={form.contactEmail} onChange={e=>setForm(v=>({...v,contactEmail:e.target.value}))}/></label><label>Contact phone<input value={form.contactPhone} onChange={e=>setForm(v=>({...v,contactPhone:e.target.value}))}/></label><label className="full-width">Territory metadata (JSON)<textarea rows={3} value={form.territory} onChange={e=>setForm(v=>({...v,territory:e.target.value}))}/></label></div>
      <ActionGuard action="distributor.manage"><button className="primary-button" disabled={busy||form.publicName.trim().length<2} onClick={()=>void save()}>Save distributor profile</button></ActionGuard>
    </section>
    <section className="panel"><div className="panel-head"><div><h2>Assigned outlet network</h2><p>Assignments are provisioned by platform operations; distributors can view but cannot self-assign outlets.</p></div><span className="tag">{outlets.length} outlets</span></div>
      <div className="table-wrap"><table><thead><tr><th>Outlet</th><th>Retailer / bar</th><th>Territory</th><th>Status</th></tr></thead><tbody>{outlets.map(x=><tr key={x.assignment_id}><td>{x.outlet_name}</td><td>{x.buyer_name||'—'}</td><td>{x.territory_code||'—'}</td><td>{x.assignment_status}</td></tr>)}{!outlets.length&&<tr><td colSpan={4}>No distributor outlet assignments found.</td></tr>}</tbody></table></div>
    </section>
    <section className="panel"><div className="panel-head"><div><h2>Trade orders & fulfilment</h2><p>Only orders addressed to this distributor are shown. Dispatch actions create evidence records, not inventory or accounting postings.</p></div><span className="tag">{orders.length} orders</span></div>
      <div className="table-wrap"><table><thead><tr><th>Order</th><th>Buyer</th><th>Date</th><th>Status</th><th>Subtotal</th><th>Action</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td>{o.order_number}</td><td>{o.buyer_name}</td><td>{o.created_at?new Date(o.created_at).toLocaleDateString():'—'}</td><td>{o.status}</td><td>{Number(o.subtotal).toFixed(2)}</td><td>{o.status==='SUBMITTED'?<><ActionGuard action="trade.manage"><button className="text-button" disabled={busy} onClick={()=>void transition(o,'ACCEPTED')}>Accept</button></ActionGuard> <ActionGuard action="trade.manage"><button className="text-button" disabled={busy} onClick={()=>void transition(o,'REJECTED')}>Reject</button></ActionGuard></>:o.status==='ACCEPTED'?<ActionGuard action="trade.manage"><button className="text-button" disabled={busy} onClick={()=>void transition(o,'PROCESSING')}>Start picking</button></ActionGuard>:o.status==='PROCESSING'?<ActionGuard action="trade.manage"><button className="text-button" disabled={busy} onClick={()=>void transition(o,'DISPATCHED')}>Dispatch</button></ActionGuard>:o.status==='DISPATCHED'?<ActionGuard action="trade.manage"><button className="text-button" disabled={busy} onClick={()=>void transition(o,'DELIVERED')}>Mark delivered</button></ActionGuard>:'—'}</td></tr>)}{!orders.length&&<tr><td colSpan={6}>No distributor orders found.</td></tr>}</tbody></table></div>
    </section>
  </div>;
}
