import { Router } from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { requireOrgScope } from '../middleware/requireOrgScope.js';
import { assertMakerChecker, assertReversibleJournal, buildReversalLines } from '../services/p601ReversalPolicy.js';
import { p614CompareFindings, p618CompareFindings, p619StableStringify } from '../services/reconciliationFindingComparator.mjs';

export const financeAutomationRouter = Router();
financeAutomationRouter.use(authenticate, requireOrgScope);
const uuid=z.string().uuid();
const mappingSchema=z.object({eventType:z.enum(['SALES','REFUND','SETTLEMENT','COGS','PURCHASE']),debitAccountId:uuid,creditAccountId:uuid,taxAccountId:uuid.optional(),feeAccountId:uuid.optional(),inventoryAccountId:uuid.optional()});
financeAutomationRouter.put('/finance/accounting-mappings/:eventType',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=mappingSchema.safeParse({...req.body,eventType:req.params.eventType});
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_ACCOUNTING_MAPPING',details:parsed.error.flatten()}});
 const d=parsed.data,org=req.auth!.organisationId!;
 const ids=[d.debitAccountId,d.creditAccountId,d.taxAccountId,d.feeAccountId,d.inventoryAccountId].filter(Boolean);
 const valid=await pool.query('SELECT id FROM finance_accounts WHERE organisation_id=$1 AND id=ANY($2::uuid[]) AND is_active=true AND is_postable=true',[org,ids]);
 if(valid.rowCount!==new Set(ids).size)return res.status(400).json({error:{code:'INVALID_OR_INACTIVE_ACCOUNT'}});
 const r=await pool.query(`INSERT INTO p536_accounting_mappings(organisation_id,event_type,debit_account_id,credit_account_id,tax_account_id,fee_account_id,inventory_account_id,created_by)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(organisation_id,event_type) DO UPDATE SET debit_account_id=EXCLUDED.debit_account_id,credit_account_id=EXCLUDED.credit_account_id,tax_account_id=EXCLUDED.tax_account_id,fee_account_id=EXCLUDED.fee_account_id,inventory_account_id=EXCLUDED.inventory_account_id,is_active=true RETURNING *`,[org,d.eventType,d.debitAccountId,d.creditAccountId,d.taxAccountId??null,d.feeAccountId??null,d.inventoryAccountId??null,req.auth!.userId]);
 return res.json({data:r.rows[0]});
});
const postingSchema=z.object({sourceType:z.enum(['SALES','REFUND','SETTLEMENT','COGS','PURCHASE']),sourceId:uuid,outletId:uuid.optional(),postingDate:z.string().date(),description:z.string().trim().min(3).max(500),debitAmount:z.number().positive().max(999999999),taxAmount:z.number().min(0).default(0),feeAmount:z.number().min(0).default(0),inventoryCost:z.number().min(0).default(0),currency:z.literal('INR').default('INR')});
financeAutomationRouter.post('/finance/source-postings',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=postingSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:{code:'INVALID_SOURCE_POSTING',details:parsed.error.flatten()}});
 const d=parsed.data,org=req.auth!.organisationId!,c=await pool.connect();
 const fingerprint=createHash('sha256').update(JSON.stringify({...d,organisationId:org})).digest('hex');
 try{
  await c.query('BEGIN');
  const existing=await c.query('SELECT sp.*,j.journal_number FROM p536_source_postings sp LEFT JOIN finance_journals j ON j.id=sp.journal_id WHERE sp.organisation_id=$1 AND sp.source_type=$2 AND sp.source_id=$3',[org,d.sourceType,d.sourceId]);
  if(existing.rowCount){if(existing.rows[0].event_fingerprint!==fingerprint){await c.query('ROLLBACK');return res.status(409).json({error:{code:'SOURCE_ID_REPLAY_PAYLOAD_MISMATCH'}});}await c.query('COMMIT');return res.json({data:existing.rows[0],idempotentReplay:true});}
  const period=await c.query(`SELECT status FROM p536_accounting_periods WHERE organisation_id=$1 AND $2::date BETWEEN starts_on AND ends_on ORDER BY starts_on DESC LIMIT 1 FOR SHARE`,[org,d.postingDate]);
  if(period.rowCount&&period.rows[0].status!=='OPEN'){await c.query('ROLLBACK');return res.status(409).json({error:{code:'ACCOUNTING_PERIOD_CLOSED'}});}
  const map=await c.query('SELECT * FROM p536_accounting_mappings WHERE organisation_id=$1 AND event_type=$2 AND is_active=true FOR SHARE',[org,d.sourceType]);
  if(!map.rowCount){await c.query('ROLLBACK');return res.status(409).json({error:{code:'ACCOUNTING_MAPPING_REQUIRED',eventType:d.sourceType}});}
  const m=map.rows[0];
  const mappedIds=[m.debit_account_id,m.credit_account_id,m.tax_account_id,m.fee_account_id,m.inventory_account_id].filter(Boolean);
  const mappedValid=await c.query('SELECT id FROM finance_accounts WHERE organisation_id=$1 AND id=ANY($2::uuid[]) AND is_active=true AND is_postable=true',[org,mappedIds]);
  if(mappedValid.rowCount!==new Set(mappedIds).size){await c.query('ROLLBACK');return res.status(409).json({error:{code:'ACCOUNT_MAPPING_NOT_POSTABLE'}});}
  if(d.taxAmount>0&&!m.tax_account_id){await c.query('ROLLBACK');return res.status(409).json({error:{code:'TAX_ACCOUNT_MAPPING_REQUIRED'}});}
  if(d.feeAmount>0&&!m.fee_account_id){await c.query('ROLLBACK');return res.status(409).json({error:{code:'FEE_ACCOUNT_MAPPING_REQUIRED'}});}
  if((d.inventoryCost>0||d.sourceType==='COGS')&&!m.inventory_account_id){await c.query('ROLLBACK');return res.status(409).json({error:{code:'INVENTORY_ACCOUNT_MAPPING_REQUIRED'}});}
  const journalNo=`AUTO-${d.sourceType}-${d.sourceId}`;
  const j=await c.query(`INSERT INTO finance_journals(organisation_id,outlet_id,journal_number,journal_date,source_type,source_id,description,created_by,status)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,'DRAFT') RETURNING id,journal_number`,[org,d.outletId??null,journalNo,d.postingDate,d.sourceType,d.sourceId,d.description,req.auth!.userId]);
  const lines:Array<[string,number,number,string]>=[];
  if(d.sourceType==='SALES'){
   if(d.taxAmount>d.debitAmount){await c.query('ROLLBACK');return res.status(400).json({error:{code:'TAX_EXCEEDS_GROSS'}});}
   lines.push([m.debit_account_id,d.debitAmount,0,'Payment clearing / tender control'],[m.credit_account_id,0,d.debitAmount-d.taxAmount,'Net sales revenue']);
   if(d.taxAmount>0)lines.push([m.tax_account_id,0,d.taxAmount,'Tax payable from immutable tax snapshot']);
  } else if(d.sourceType==='SETTLEMENT') {
   if(d.feeAmount>d.debitAmount){await c.query('ROLLBACK');return res.status(400).json({error:{code:'FEE_EXCEEDS_GROSS'}});}
   lines.push([m.debit_account_id,d.debitAmount-d.feeAmount,0,'Bank payout'],[m.credit_account_id,0,d.debitAmount,'Provider clearing']);
   if(d.feeAmount>0)lines.push([m.fee_account_id,d.feeAmount,0,'Provider MDR / settlement fee']);
  } else if(d.sourceType==='COGS') {
   const cost=d.inventoryCost>0?d.inventoryCost:d.debitAmount;
   lines.push([m.debit_account_id,cost,0,'Cost of goods sold'],[m.inventory_account_id,0,cost,'Inventory asset reduction']);
  } else if(d.sourceType==='PURCHASE') {
   lines.push([m.debit_account_id,d.debitAmount,0,'Inventory / purchase debit'],[m.credit_account_id,0,d.debitAmount,'Supplier payable / purchase credit']);
  } else {
   if(d.taxAmount>d.debitAmount){await c.query('ROLLBACK');return res.status(400).json({error:{code:'TAX_EXCEEDS_REFUND_GROSS'}});}
   lines.push([m.debit_account_id,d.debitAmount-d.taxAmount,0,'Refund / contra-revenue reversal'],[m.credit_account_id,0,d.debitAmount,'Refund tender clearing']);
   if(d.taxAmount>0)lines.push([m.tax_account_id,d.taxAmount,0,'Tax payable reversal from original tax snapshot']);
  }
  // Enforce exact double-entry equality before any journal can be posted.
  const deb=lines.reduce((n,x)=>n+x[1],0),cred=lines.reduce((n,x)=>n+x[2],0);
  if(Math.abs(deb-cred)>0.005){await c.query('ROLLBACK');return res.status(400).json({error:{code:'SOURCE_POSTING_COMPONENTS_UNBALANCED',debit:deb,credit:cred}});}
  for(const l of lines)await c.query('INSERT INTO finance_journal_lines(journal_id,organisation_id,account_id,debit,credit,memo) VALUES($1,$2,$3,$4,$5,$6)',[j.rows[0].id,org,l[0],l[1],l[2],l[3]]);
  await c.query("UPDATE finance_journals SET status='POSTED' WHERE id=$1",[j.rows[0].id]);
  const event=await c.query(`INSERT INTO p536_source_postings(organisation_id,source_type,source_id,outlet_id,event_fingerprint,journal_id,event_payload,created_by) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8) RETURNING *`,[org,d.sourceType,d.sourceId,d.outletId??null,fingerprint,j.rows[0].id,JSON.stringify(d),req.auth!.userId]);
  await c.query('COMMIT');return res.status(201).json({data:{...event.rows[0],journalNumber:j.rows[0].journal_number},idempotentReplay:false});
 }catch(e:any){await c.query('ROLLBACK');if(e.code==='23505')return res.status(409).json({error:{code:'SOURCE_ALREADY_POSTED'}});throw e;}finally{c.release();}
});
const periodSchema=z.object({periodName:z.string().trim().min(3).max(80),startsOn:z.string().date(),endsOn:z.string().date()}).refine(x=>x.startsOn<=x.endsOn);
financeAutomationRouter.post('/finance/periods',requirePermission('finance:manage'),async(req,res)=>{const s=periodSchema.safeParse(req.body);if(!s.success)return res.status(400).json({error:{code:'INVALID_PERIOD'}});const r=await pool.query('INSERT INTO p536_accounting_periods(organisation_id,period_name,starts_on,ends_on) VALUES($1,$2,$3,$4) RETURNING *',[req.auth!.organisationId,s.data.periodName,s.data.startsOn,s.data.endsOn]);return res.status(201).json({data:r.rows[0]});});
financeAutomationRouter.get('/finance/periods',requirePermission('finance:view'),async(req,res)=>{const r=await pool.query('SELECT * FROM p536_accounting_periods WHERE organisation_id=$1 ORDER BY starts_on DESC',[req.auth!.organisationId]);return res.json({data:r.rows});});
financeAutomationRouter.post('/finance/periods/:periodId/close',requirePermission('finance:period:close'),async(req,res)=>{const c=await pool.connect();try{await c.query('BEGIN');const p=await c.query('SELECT * FROM p536_accounting_periods WHERE id=$1 AND organisation_id=$2 FOR UPDATE',[req.params.periodId,req.auth!.organisationId]);if(!p.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:{code:'PERIOD_NOT_FOUND'}});}if(p.rows[0].status!=='OPEN'){await c.query('ROLLBACK');return res.status(409).json({error:{code:'PERIOD_NOT_OPEN'}});}const pendingClose=await c.query("SELECT id,status FROM p634_period_close_requests WHERE organisation_id=$1 AND period_id=$2 AND status='PENDING' FOR UPDATE",[req.auth!.organisationId,req.params.periodId]);if(pendingClose.rowCount){await c.query('COMMIT');return res.status(202).json({data:pendingClose.rows[0],approvalRequired:true,periodClosed:false,code:'PERIOD_CLOSE_APPROVAL_PENDING'});}const totals=await c.query(`SELECT COALESCE(SUM(l.debit),0)::numeric(14,2) debit,COALESCE(SUM(l.credit),0)::numeric(14,2) credit
 FROM finance_journals j JOIN finance_journal_lines l ON l.journal_id=j.id AND l.organisation_id=j.organisation_id
 WHERE j.organisation_id=$1 AND j.journal_date BETWEEN $2 AND $3 AND j.status='POSTED'`,
 [req.auth!.organisationId,p.rows[0].starts_on,p.rows[0].ends_on]);
 const unbalanced=await c.query(`SELECT COUNT(*)::int n FROM (SELECT j.id FROM finance_journals j JOIN finance_journal_lines l ON l.journal_id=j.id AND l.organisation_id=j.organisation_id WHERE j.organisation_id=$1 AND j.status='POSTED' AND j.journal_date BETWEEN $2 AND $3 GROUP BY j.id HAVING ABS(SUM(l.debit)-SUM(l.credit))>=0.02) q`,[req.auth!.organisationId,p.rows[0].starts_on,p.rows[0].ends_on]);
 const payment=await c.query(`SELECT COUNT(*)::int n FROM p535_payment_exceptions WHERE organisation_id=$1 AND status IN ('OPEN','UNDER_REVIEW') AND created_at::date <= $2`,
 [req.auth!.organisationId,p.rows[0].ends_on]);
 const cost=await c.query(`SELECT COUNT(*)::int n FROM inventory_cost_exceptions WHERE organisation_id=$1 AND status='OPEN' AND created_at::date <= $2`,
 [req.auth!.organisationId,p.rows[0].ends_on]);
 // P610: latest in-period reconciliation evidence is a close gate; an approved,
 // independently reviewed waiver is required to close with an exception.
 const p610Configs:any=[
  {phase:'P603',table:'p603_gl_reconciliation_runs',date:'period_start',end:'period_end',count:'exception_count'},
  {phase:'P604',table:'p604_settlement_reconciliation_runs',date:'period_start',end:'period_end',count:'exception_count'},
  {phase:'P605',table:'p605_inventory_reconciliation_runs',date:'as_of_date',count:'finding_count'},
  {phase:'P606',table:'p606_tax_reconciliation_runs',date:'as_of_date',count:'finding_count'},
  {phase:'P607',table:'p607_ap_reconciliation_runs',date:'as_of_date',count:'finding_count'},
  {phase:'P608',table:'p608_cash_bank_reconciliation_runs',date:'from_date',end:'to_date',count:'finding_count'}
 ];
 const p610Evidence:any[]=[];let p610Blockers=0,p610Warnings=0;
 for(const cfg of p610Configs){
  const dateClause=cfg.end?`(${cfg.date} <= $3 AND ${cfg.end} >= $2)`:`${cfg.date} BETWEEN $2 AND $3`;
  const latest=await c.query(`SELECT id,${cfg.count} exception_count,findings,created_at FROM ${cfg.table}
   WHERE organisation_id=$1 AND ${dateClause} ORDER BY created_at DESC LIMIT 1`,
   [req.auth!.organisationId,p.rows[0].starts_on,p.rows[0].ends_on]);
  if(!latest.rowCount){p610Warnings++;p610Evidence.push({phase:cfg.phase,status:'MISSING_RUN'});continue;}
  const run=latest.rows[0],count=Number(run.exception_count)||0;
  const pending=await c.query(`SELECT COUNT(*)::int n FROM p609_exception_disposition_requests
   WHERE organisation_id=$1 AND phase_code=$2 AND run_id=$3 AND status='PENDING'`,
   [req.auth!.organisationId,cfg.phase,run.id]);
  const waiver=await c.query(`SELECT id,status FROM p610_period_close_waivers
   WHERE organisation_id=$1 AND period_id=$2 AND phase_code=$3 AND run_id=$4`,
   [req.auth!.organisationId,req.params.periodId,cfg.phase,run.id]);
  const waived=waiver.rowCount>0&&waiver.rows[0].status==='APPROVED';
  const blocked=Number(pending.rows[0].n)>0||(count>0&&!waived);
  if(blocked)p610Blockers++;
  p610Evidence.push({phase:cfg.phase,runId:run.id,exceptionCount:count,pendingDispositions:Number(pending.rows[0].n),
   waiverStatus:waiver.rows[0]?.status??null,status:blocked?'BLOCKED':count>0?'WAIVED':'CLEAN'});
 }
 const p610EvidenceHash=createHash('sha256').update(JSON.stringify(p610Evidence)).digest('hex');
 await c.query(`INSERT INTO p610_period_close_reconciliation_evidence(organisation_id,period_id,checked_by,blocker_count,warning_count,evidence,evidence_hash)
  VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)`,
  [req.auth!.organisationId,req.params.periodId,req.auth!.userId,p610Blockers,p610Warnings,JSON.stringify(p610Evidence),p610EvidenceHash]);
 const balanced=Math.abs(Number(totals.rows[0].debit)-Number(totals.rows[0].credit))<0.02;
 const ok=balanced&&Number(unbalanced.rows[0].n)===0&&Number(payment.rows[0].n)===0&&Number(cost.rows[0].n)===0&&p610Blockers===0&&p610Warnings===0;
 const closeCheck=await c.query(`INSERT INTO p578_period_close_checks(organisation_id,period_id,checked_by,trial_balance_debit,trial_balance_credit,unbalanced_journal_count,unresolved_payment_exception_count,unresolved_cost_exception_count,status,notes)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
 [req.auth!.organisationId,req.params.periodId,req.auth!.userId,totals.rows[0].debit,totals.rows[0].credit,unbalanced.rows[0].n,payment.rows[0].n,cost.rows[0].n,ok?'PASS':'BLOCKED','P634 independent period close validation']);
 if(!ok){await c.query('COMMIT');return res.status(409).json({error:{code:'PERIOD_CLOSE_CHECKS_BLOCKED',trialBalanceBalanced:balanced,unbalancedJournals:unbalanced.rows[0].n,unresolvedPaymentExceptions:payment.rows[0].n,unresolvedCostExceptions:cost.rows[0].n,reconciliationBlockers:p610Blockers,reconciliationWarnings:p610Warnings,reconciliationEvidenceHash:p610EvidenceHash}});}
 const snapshot={journalCount:Number((await c.query("SELECT COUNT(*)::int n FROM finance_journals WHERE organisation_id=$1 AND status='POSTED' AND journal_date BETWEEN $2 AND $3",[req.auth!.organisationId,p.rows[0].starts_on,p.rows[0].ends_on])).rows[0].n),debit:Number(totals.rows[0].debit),credit:Number(totals.rows[0].credit),paymentExceptions:Number(payment.rows[0].n),costExceptions:Number(cost.rows[0].n),unbalancedJournals:Number(unbalanced.rows[0].n),reconciliationEvidenceHash:p610EvidenceHash,reconciliationEvidence:p610Evidence};
 const request=await c.query(`INSERT INTO p634_period_close_requests(organisation_id,period_id,requested_by,close_check_id,evidence_hash,snapshot,reason) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7) RETURNING *`,[req.auth!.organisationId,req.params.periodId,req.auth!.userId,closeCheck.rows[0].id,p610EvidenceHash,JSON.stringify(snapshot),'Close checks passed; independent reviewer approval required']);
 await c.query(`INSERT INTO p634_period_close_events(organisation_id,request_id,action,actor_id,reason,evidence) VALUES($1,$2,'REQUESTED',$3,$4,$5::jsonb)`,[req.auth!.organisationId,request.rows[0].id,req.auth!.userId,'Period close approval requested',JSON.stringify(snapshot)]);
 await c.query('COMMIT');return res.status(202).json({data:request.rows[0],approvalRequired:true,periodClosed:false});}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}});

// P634: independent maker-checker approval; a successful check never closes a period by itself.
financeAutomationRouter.get('/finance/period-close/requests',requirePermission('finance:view'),async(req,res)=>{
 const status=z.enum(['PENDING','APPROVED','REJECTED','STALE']).optional().safeParse(req.query.status);
 if(!status.success)return res.status(400).json({error:{code:'INVALID_CLOSE_REQUEST_STATUS'}});
 const r=await pool.query(`SELECT r.*,p.period_name,p.starts_on,p.ends_on FROM p634_period_close_requests r JOIN p536_accounting_periods p ON p.id=r.period_id AND p.organisation_id=r.organisation_id WHERE r.organisation_id=$1 AND ($2::text IS NULL OR r.status=$2) ORDER BY r.created_at DESC LIMIT 200`,[req.auth!.organisationId,status.data??null]);
 return res.json({data:r.rows});
});
const closeReviewSchema=z.object({decision:z.enum(['APPROVE','REJECT']),reason:z.string().trim().min(10).max(1000)});
financeAutomationRouter.post('/finance/period-close/requests/:requestId/review',requirePermission('finance:period:close'),async(req,res)=>{
 const parsed=closeReviewSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:{code:'INVALID_CLOSE_REVIEW',details:parsed.error.flatten()}});
 const org=req.auth!.organisationId!,reviewer=req.auth!.userId!,c=await pool.connect();
 try{
  await c.query('BEGIN');
  const q=await c.query(`SELECT r.*,p.status period_status,p.starts_on,p.ends_on FROM p634_period_close_requests r JOIN p536_accounting_periods p ON p.id=r.period_id AND p.organisation_id=r.organisation_id WHERE r.id=$1 AND r.organisation_id=$2 FOR UPDATE OF r,p`,[req.params.requestId,org]);
  if(!q.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:{code:'CLOSE_REQUEST_NOT_FOUND'}});}
  const request=q.rows[0];if(request.status!=='PENDING'){await c.query('ROLLBACK');return res.status(409).json({error:{code:'CLOSE_REQUEST_NOT_PENDING'}});}
  if(request.requested_by===reviewer){await c.query('ROLLBACK');return res.status(409).json({error:{code:'INDEPENDENT_REVIEWER_REQUIRED'}});}
  if(parsed.data.decision==='REJECT'){
   const rejected=await c.query(`UPDATE p634_period_close_requests SET status='REJECTED',reviewed_by=$2,reviewed_at=now(),review_reason=$3 WHERE id=$1 RETURNING *`,[request.id,reviewer,parsed.data.reason]);
   await c.query(`INSERT INTO p634_period_close_events(organisation_id,request_id,action,actor_id,reason) VALUES($1,$2,'REJECTED',$3,$4)`,[org,request.id,reviewer,parsed.data.reason]);
   await c.query('COMMIT');return res.json({data:rejected.rows[0],periodClosed:false});
  }
  const check=await c.query(`SELECT id,status FROM p578_period_close_checks WHERE id=$1 AND organisation_id=$2 AND period_id=$3 AND id=(SELECT id FROM p578_period_close_checks WHERE organisation_id=$2 AND period_id=$3 ORDER BY created_at DESC LIMIT 1)`,[request.close_check_id,org,request.period_id]);
  const evidence=await c.query(`SELECT evidence_hash,blocker_count,warning_count FROM p610_period_close_reconciliation_evidence WHERE organisation_id=$1 AND period_id=$2 ORDER BY created_at DESC LIMIT 1`,[org,request.period_id]);
  const totals=await c.query(`SELECT COUNT(*)::int journal_count,COALESCE(SUM(l.debit),0)::numeric(18,2) debit,COALESCE(SUM(l.credit),0)::numeric(18,2) credit FROM finance_journals j JOIN finance_journal_lines l ON l.journal_id=j.id AND l.organisation_id=j.organisation_id WHERE j.organisation_id=$1 AND j.status='POSTED' AND j.journal_date BETWEEN $2 AND $3`,[org,request.starts_on,request.ends_on]);
  const payment=await c.query(`SELECT COUNT(*)::int n FROM p535_payment_exceptions WHERE organisation_id=$1 AND status IN ('OPEN','UNDER_REVIEW') AND created_at::date <= $2`,[org,request.ends_on]);
  const cost=await c.query(`SELECT COUNT(*)::int n FROM inventory_cost_exceptions WHERE organisation_id=$1 AND status='OPEN' AND created_at::date <= $2`,[org,request.ends_on]);
  const snap=request.snapshot||{};
  const latestRunConfigs:any[]=[
   {phase:'P603',table:'p603_gl_reconciliation_runs',start:'period_start',end:'period_end',count:'exception_count'},
   {phase:'P604',table:'p604_settlement_reconciliation_runs',start:'period_start',end:'period_end',count:'exception_count'},
   {phase:'P605',table:'p605_inventory_reconciliation_runs',start:'as_of_date',count:'finding_count'},
   {phase:'P606',table:'p606_tax_reconciliation_runs',start:'as_of_date',count:'finding_count'},
   {phase:'P607',table:'p607_ap_reconciliation_runs',start:'as_of_date',count:'finding_count'},
   {phase:'P608',table:'p608_cash_bank_reconciliation_runs',start:'from_date',end:'to_date',count:'finding_count'}
  ];
  let reconciliationFresh=true;
  for(const cfg of latestRunConfigs){
   const clause=cfg.end?`(${cfg.start}<=$3 AND ${cfg.end}>=$2)`:`${cfg.start} BETWEEN $2 AND $3`;
   const latest=await c.query(`SELECT id,${cfg.count} n FROM ${cfg.table} WHERE organisation_id=$1 AND ${clause} ORDER BY created_at DESC LIMIT 1`,[org,request.starts_on,request.ends_on]);
   const prior=(snap.reconciliationEvidence??[]).find((x:any)=>x.phase===cfg.phase);
   if((latest.rowCount===0&&prior?.status!=='MISSING_RUN')||(latest.rowCount>0&&(prior?.runId!==latest.rows[0].id||Number(prior?.exceptionCount)!==Number(latest.rows[0].n))))reconciliationFresh=false;
   if(latest.rowCount){
    const pendingDisposition=await c.query(`SELECT COUNT(*)::int n FROM p609_exception_disposition_requests WHERE organisation_id=$1 AND phase_code=$2 AND run_id=$3 AND status='PENDING'`,[org,cfg.phase,latest.rows[0].id]);
    const waiver=await c.query(`SELECT status FROM p610_period_close_waivers WHERE organisation_id=$1 AND period_id=$2 AND phase_code=$3 AND run_id=$4`,[org,request.period_id,cfg.phase,latest.rows[0].id]);
    const hasWaiver=waiver.rowCount>0&&waiver.rows[0].status==='APPROVED';
    if(Number(pendingDisposition.rows[0].n)>0||Number(pendingDisposition.rows[0].n)!==Number(prior?.pendingDispositions??0)||(Number(latest.rows[0].n)>0&&!hasWaiver))reconciliationFresh=false;
   }
  }
  const fresh=check.rowCount===1&&check.rows[0].status==='PASS'&&evidence.rowCount===1&&evidence.rows[0].evidence_hash===request.evidence_hash&&Number(evidence.rows[0].blocker_count)===0&&Number(evidence.rows[0].warning_count)===0&&Number(totals.rows[0].journal_count)===Number(snap.journalCount)&&Number(totals.rows[0].debit)===Number(snap.debit)&&Number(totals.rows[0].credit)===Number(snap.credit)&&Number(payment.rows[0].n)===0&&Number(cost.rows[0].n)===0&&reconciliationFresh&&request.period_status==='OPEN';
  if(!fresh){await c.query(`UPDATE p634_period_close_requests SET status='STALE',reviewed_by=$2,reviewed_at=now(),review_reason=$3 WHERE id=$1`,[request.id,reviewer,'Close evidence changed or is no longer valid']);await c.query(`INSERT INTO p634_period_close_events(organisation_id,request_id,action,actor_id,reason,evidence) VALUES($1,$2,'STALE',$3,$4,$5::jsonb)`,[org,request.id,reviewer,'Close evidence stale at approval',{journalCount:Number(totals.rows[0].journal_count),debit:Number(totals.rows[0].debit),credit:Number(totals.rows[0].credit)}]);await c.query('COMMIT');return res.status(409).json({error:{code:'CLOSE_EVIDENCE_STALE',periodClosed:false}});}
  const closed=await c.query(`UPDATE p536_accounting_periods SET status='CLOSED',closed_by=$2,closed_at=now() WHERE id=$1 AND organisation_id=$3 AND status='OPEN' RETURNING *`,[request.period_id,reviewer,org]);
  if(!closed.rowCount){await c.query('ROLLBACK');return res.status(409).json({error:{code:'PERIOD_NOT_OPEN'}});}
  const approved=await c.query(`UPDATE p634_period_close_requests SET status='APPROVED',reviewed_by=$2,reviewed_at=now(),review_reason=$3 WHERE id=$1 RETURNING *`,[request.id,reviewer,parsed.data.reason]);
  await c.query(`INSERT INTO p634_period_close_events(organisation_id,request_id,action,actor_id,reason,evidence) VALUES($1,$2,'APPROVED',$3,$4,$5::jsonb)`,[org,request.id,reviewer,parsed.data.reason,JSON.stringify({periodId:request.period_id,evidenceHash:request.evidence_hash})]);
  await c.query('COMMIT');return res.json({data:approved.rows[0],period:closed.rows[0],periodClosed:true});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});

// P601: journal reversals are maker-checker controlled; posted originals stay immutable.
const reversalRequestSchema=z.object({reason:z.string().trim().min(10).max(1000)});
financeAutomationRouter.post('/finance/journals/:journalId/reversal-requests',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=reversalRequestSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_REVERSAL_REASON',details:parsed.error.flatten()}});
 const org=req.auth!.organisationId!,actor=req.auth!.userId!,c=await pool.connect();
 try{
  await c.query('BEGIN');
  const journal=await c.query(`SELECT id,status,source_type,journal_number FROM finance_journals WHERE id=$1 AND organisation_id=$2 FOR UPDATE`,[req.params.journalId,org]);
  if(!journal.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:{code:'JOURNAL_NOT_FOUND'}});}
  try{assertReversibleJournal({status:journal.rows[0].status,sourceType:journal.rows[0].source_type});}catch{
   await c.query('ROLLBACK');return res.status(409).json({error:{code:'JOURNAL_NOT_REVERSIBLE'}});
  }
  const existing=await c.query('SELECT id,status FROM p536_reversal_requests WHERE organisation_id=$1 AND journal_id=$2',[org,req.params.journalId]);
  if(existing.rowCount){await c.query('ROLLBACK');return res.status(409).json({error:{code:'REVERSAL_REQUEST_ALREADY_EXISTS',request:existing.rows[0]}});}
  const created=await c.query(`INSERT INTO p536_reversal_requests(organisation_id,journal_id,reason,status,requested_by)
   VALUES($1,$2,$3,'PENDING',$4) RETURNING *`,[org,req.params.journalId,parsed.data.reason,actor]);
  await c.query(`INSERT INTO p601_reversal_events(organisation_id,reversal_request_id,action,actor_id,reason)
   VALUES($1,$2,'REQUESTED',$3,$4)`,[org,created.rows[0].id,actor,parsed.data.reason]);
  await c.query('COMMIT');return res.status(201).json({data:created.rows[0]});
 }catch(e:any){await c.query('ROLLBACK');if(e.code==='23505')return res.status(409).json({error:{code:'REVERSAL_REQUEST_ALREADY_EXISTS'}});throw e;}finally{c.release();}
});

financeAutomationRouter.get('/finance/reversal-requests',requirePermission('finance:view'),async(req,res)=>{
 const status=z.enum(['PENDING','APPROVED','REJECTED']).optional().safeParse(req.query.status);
 if(!status.success)return res.status(400).json({error:{code:'INVALID_REVERSAL_STATUS'}});
 const r=await pool.query(`SELECT rr.*,j.journal_number,j.journal_date,j.description
  FROM p536_reversal_requests rr JOIN finance_journals j ON j.id=rr.journal_id AND j.organisation_id=rr.organisation_id
  WHERE rr.organisation_id=$1 AND ($2::text IS NULL OR rr.status=$2)
  ORDER BY rr.created_at DESC LIMIT 200`,[req.auth!.organisationId,status.data??null]);
 return res.json({data:r.rows});
});

financeAutomationRouter.get('/finance/reversal-requests/:requestId/events',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query(`SELECT e.* FROM p601_reversal_events e
  JOIN p536_reversal_requests rr ON rr.id=e.reversal_request_id AND rr.organisation_id=e.organisation_id
  WHERE e.organisation_id=$1 AND rr.id=$2 ORDER BY e.created_at,e.id`,[req.auth!.organisationId,req.params.requestId]);
 return res.json({data:r.rows});
});

const reversalDecisionSchema=z.object({decision:z.enum(['APPROVE','REJECT']),reason:z.string().trim().min(10).max(1000)});
financeAutomationRouter.post('/finance/reversal-requests/:requestId/review',requirePermission('finance:reverse:approve'),async(req,res)=>{
 const parsed=reversalDecisionSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_REVERSAL_DECISION',details:parsed.error.flatten()}});
 const org=req.auth!.organisationId!,actor=req.auth!.userId!,c=await pool.connect();
 try{
  await c.query('BEGIN');
  const rr=await c.query(`SELECT * FROM p536_reversal_requests WHERE id=$1 AND organisation_id=$2 FOR UPDATE`,[req.params.requestId,org]);
  if(!rr.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:{code:'REVERSAL_REQUEST_NOT_FOUND'}});}
  const request=rr.rows[0];
  if(request.status!=='PENDING'){await c.query('ROLLBACK');return res.status(409).json({error:{code:'REVERSAL_REQUEST_ALREADY_REVIEWED'}});}
  try{assertMakerChecker(request.requested_by,actor);}catch{await c.query('ROLLBACK');return res.status(403).json({error:{code:'MAKER_CHECKER_SEPARATION_REQUIRED'}});}
  const original=await c.query(`SELECT * FROM finance_journals WHERE id=$1 AND organisation_id=$2 FOR SHARE`,[request.journal_id,org]);
  if(!original.rowCount){await c.query('ROLLBACK');return res.status(409).json({error:{code:'ORIGINAL_JOURNAL_NOT_REVERSIBLE'}});}
  try{assertReversibleJournal({status:original.rows[0].status,sourceType:original.rows[0].source_type});}catch{
   await c.query('ROLLBACK');return res.status(409).json({error:{code:'ORIGINAL_JOURNAL_NOT_REVERSIBLE'}});
  }
  if(parsed.data.decision==='REJECT'){
   const updated=await c.query(`UPDATE p536_reversal_requests SET status='REJECTED',reviewed_by=$2,reviewed_at=now() WHERE id=$1 RETURNING *`,[request.id,actor]);
   await c.query(`INSERT INTO p601_reversal_events(organisation_id,reversal_request_id,action,actor_id,reason)
    VALUES($1,$2,'REJECTED',$3,$4)`,[org,request.id,actor,parsed.data.reason]);
   await c.query('COMMIT');return res.json({data:updated.rows[0],reversalJournal:null});
  }
  const period=await c.query(`SELECT status FROM p536_accounting_periods WHERE organisation_id=$1 AND CURRENT_DATE BETWEEN starts_on AND ends_on LIMIT 1 FOR SHARE`,[org]);
  if(period.rowCount&&period.rows[0].status!=='OPEN'){
   await c.query('ROLLBACK');return res.status(409).json({error:{code:'REVERSAL_ACCOUNTING_PERIOD_CLOSED'}});
  }
  const reversalNo=`REV-${request.id}`;
  const reversal=await c.query(`INSERT INTO finance_journals(organisation_id,outlet_id,journal_number,journal_date,source_type,source_id,description,created_by,status)
   VALUES($1,$2,$3,CURRENT_DATE,'P601_REVERSAL',$4,$5,$6,'DRAFT') RETURNING id,journal_number`,
   [org,original.rows[0].outlet_id,reversalNo,original.rows[0].id,`Reversal of ${original.rows[0].journal_number}: ${request.reason}`,actor]);
  const lines=await c.query(`SELECT account_id,debit,credit,memo FROM finance_journal_lines WHERE journal_id=$1 AND organisation_id=$2 ORDER BY id`,[original.rows[0].id,org]);
  let reversalLines;try{reversalLines=buildReversalLines(lines.rows.map((line:any)=>({accountId:line.account_id,debit:Number(line.debit),credit:Number(line.credit),memo:line.memo})));}catch{
   await c.query('ROLLBACK');return res.status(409).json({error:{code:'ORIGINAL_JOURNAL_LINES_INVALID'}});
  }
  for(const line of reversalLines){
   await c.query(`INSERT INTO finance_journal_lines(journal_id,organisation_id,account_id,debit,credit,memo) VALUES($1,$2,$3,$4,$5,$6)`,[reversal.rows[0].id,org,line.accountId,line.debit,line.credit,line.memo]);
  }
  await c.query(`UPDATE finance_journals SET status='POSTED' WHERE id=$1 AND organisation_id=$2`,[reversal.rows[0].id,org]);
  const updated=await c.query(`UPDATE p536_reversal_requests SET status='APPROVED',reviewed_by=$2,reviewed_at=now(),reversal_journal_id=$3
   WHERE id=$1 RETURNING *`,[request.id,actor,reversal.rows[0].id]);
  await c.query(`INSERT INTO p601_reversal_events(organisation_id,reversal_request_id,action,actor_id,reason,reversal_journal_id)
   VALUES($1,$2,'APPROVED',$3,$4,$5)`,[org,request.id,actor,parsed.data.reason,reversal.rows[0].id]);
  await c.query('COMMIT');return res.json({data:updated.rows[0],reversalJournal:reversal.rows[0]});
 }catch(e:any){await c.query('ROLLBACK');if(e.code==='23505')return res.status(409).json({error:{code:'REVERSAL_JOURNAL_ALREADY_CREATED'}});throw e;}finally{c.release();}
});

// P602: durable audit of registered source-posting rows against their journals.
financeAutomationRouter.post('/finance/reconciliation/source-journals/run',requirePermission('finance:manage'),async(req,res)=>{
 const org=req.auth!.organisationId!;
 const rows=await pool.query(`SELECT sp.id AS source_posting_id,sp.source_type,sp.source_id,sp.journal_id,j.status AS journal_status,
   COALESCE(SUM(l.debit),0)::numeric(18,2) AS debit,COALESCE(SUM(l.credit),0)::numeric(18,2) AS credit
  FROM p536_source_postings sp
  LEFT JOIN finance_journals j ON j.id=sp.journal_id AND j.organisation_id=sp.organisation_id
  LEFT JOIN finance_journal_lines l ON l.journal_id=j.id AND l.organisation_id=sp.organisation_id
  WHERE sp.organisation_id=$1 AND sp.status='POSTED'
  GROUP BY sp.id,j.id,j.status ORDER BY sp.created_at,sp.id`,[org]);
 const findings=rows.rows.map((r:any)=>{
  const reasons:string[]=[];
  if(!r.journal_id)reasons.push('JOURNAL_MISSING');
  if(r.journal_id&&r.journal_status!=='POSTED')reasons.push('JOURNAL_NOT_POSTED');
  const debit=Number(r.debit),credit=Number(r.credit);
  if(r.journal_id&&Math.round(debit*100)!==Math.round(credit*100))reasons.push('JOURNAL_UNBALANCED');
  return {sourcePostingId:r.source_posting_id,sourceType:r.source_type,sourceId:r.source_id,journalId:r.journal_id,
   status:reasons.length?'EXCEPTION':'CLEAN',reasons,debit,credit};
 });
 const exceptionCount=findings.filter((f:any)=>f.status==='EXCEPTION').length;
 const cleanCount=findings.length-exceptionCount;
 const debitTotal=findings.reduce((n:number,f:any)=>n+f.debit,0);
 const creditTotal=findings.reduce((n:number,f:any)=>n+f.credit,0);
 const saved=await pool.query(`INSERT INTO p602_reconciliation_runs(organisation_id,run_status,source_posting_count,clean_count,exception_count,debit_total,credit_total,findings,created_by)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9) RETURNING id,run_status,source_posting_count,clean_count,exception_count,debit_total,credit_total,created_at`,
  [org,exceptionCount?'EXCEPTIONS':'CLEAN',findings.length,cleanCount,exceptionCount,debitTotal,creditTotal,JSON.stringify(findings),req.auth!.userId]);
 return res.status(201).json({data:saved.rows[0],findings});
});
financeAutomationRouter.get('/finance/reconciliation/source-journals/runs',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query(`SELECT id,run_status,source_posting_count,clean_count,exception_count,debit_total,credit_total,criteria_version,created_at
  FROM p602_reconciliation_runs WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 100`,[req.auth!.organisationId]);
 return res.json({data:r.rows});
});
financeAutomationRouter.get('/finance/reconciliation/source-journals/runs/:runId',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query(`SELECT * FROM p602_reconciliation_runs WHERE organisation_id=$1 AND id=$2`,[req.auth!.organisationId,req.params.runId]);
 if(!r.rowCount)return res.status(404).json({error:{code:'RECONCILIATION_RUN_NOT_FOUND'}});
 return res.json({data:r.rows[0]});
});

// P603: period-scoped GL control reconciliation. Reports only; never posts or repairs journals.
financeAutomationRouter.post('/finance/reconciliation/gl/run',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=z.object({periodStart:z.string().date(),periodEnd:z.string().date()}).refine(v=>v.periodStart<=v.periodEnd).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_RECONCILIATION_PERIOD',details:parsed.error.flatten()}});
 const org=req.auth!.organisationId!,{periodStart,periodEnd}=parsed.data;
 const journals=await pool.query(`SELECT j.id AS journal_id,j.status,COALESCE(SUM(l.debit),0)::numeric(18,2) AS debit,
  COALESCE(SUM(l.credit),0)::numeric(18,2) AS credit,COUNT(l.id)::int AS line_count
  FROM finance_journals j LEFT JOIN finance_journal_lines l ON l.journal_id=j.id AND l.organisation_id=j.organisation_id
  WHERE j.organisation_id=$1 AND j.journal_date BETWEEN $2::date AND $3::date
  GROUP BY j.id,j.status ORDER BY j.journal_date,j.id`,[org,periodStart,periodEnd]);
 const accounts=await pool.query(`SELECT a.id AS account_id,a.is_active AS account_active,a.is_postable AS account_postable,
  COALESCE(SUM(l.debit),0)::numeric(18,2) AS debit,COALESCE(SUM(l.credit),0)::numeric(18,2) AS credit
  FROM finance_accounts a JOIN finance_journal_lines l ON l.account_id=a.id AND l.organisation_id=a.organisation_id
  JOIN finance_journals j ON j.id=l.journal_id AND j.organisation_id=l.organisation_id
  WHERE a.organisation_id=$1 AND j.status='POSTED' AND j.journal_date BETWEEN $2::date AND $3::date
  GROUP BY a.id,a.is_active,a.is_postable ORDER BY a.id`,[org,periodStart,periodEnd]);
 const findings:any[]=[];
 for(const r of journals.rows){const reasons:string[]=[];
  if(r.status==='POSTED'&&Number(r.line_count)===0)reasons.push('POSTED_JOURNAL_WITHOUT_LINES');
  if(r.status==='POSTED'&&Math.round(Number(r.debit)*100)!==Math.round(Number(r.credit)*100))reasons.push('POSTED_JOURNAL_UNBALANCED');
  if(r.status==='DRAFT')reasons.push('DRAFT_JOURNAL_IN_PERIOD');
  if(reasons.length)findings.push({kind:'JOURNAL',id:r.journal_id,reasons,debit:Number(r.debit),credit:Number(r.credit),lineCount:Number(r.line_count)});
 }
 for(const r of accounts.rows){const reasons:string[]=[];
  if(!r.account_active)reasons.push('INACTIVE_ACCOUNT_HAS_ACTIVITY');
  if(!r.account_postable)reasons.push('NON_POSTABLE_ACCOUNT_HAS_ACTIVITY');
  if(reasons.length)findings.push({kind:'ACCOUNT',id:r.account_id,reasons,debit:Number(r.debit),credit:Number(r.credit)});
 }
 const debitTotal=journals.rows.reduce((n:number,r:any)=>n+Number(r.debit),0),creditTotal=journals.rows.reduce((n:number,r:any)=>n+Number(r.credit),0);
 const saved=await pool.query(`INSERT INTO p603_gl_reconciliation_runs(organisation_id,period_start,period_end,run_status,journal_count,account_count,exception_count,debit_total,credit_total,findings,created_by)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)
  RETURNING id,period_start,period_end,run_status,journal_count,account_count,exception_count,debit_total,credit_total,created_at`,
 [org,periodStart,periodEnd,findings.length?'EXCEPTIONS':'CLEAN',journals.rowCount,accounts.rowCount,findings.length,debitTotal,creditTotal,JSON.stringify(findings),req.auth!.userId]);
 return res.status(201).json({data:saved.rows[0],findings});
});
financeAutomationRouter.get('/finance/reconciliation/gl/runs',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query(`SELECT id,period_start,period_end,run_status,journal_count,account_count,exception_count,debit_total,credit_total,criteria_version,created_at
  FROM p603_gl_reconciliation_runs WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 100`,[req.auth!.organisationId]);
 return res.json({data:r.rows});
});
financeAutomationRouter.get('/finance/reconciliation/gl/runs/:runId',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query('SELECT * FROM p603_gl_reconciliation_runs WHERE organisation_id=$1 AND id=$2',[req.auth!.organisationId,req.params.runId]);
 if(!r.rowCount)return res.status(404).json({error:{code:'GL_RECONCILIATION_RUN_NOT_FOUND'}});
 return res.json({data:r.rows[0]});
});


// P604: reconcile provider settlement batches against source postings and their mapped GL lines.
// Evidence-only: no journal mutation, write-off, provider dispatch or payment action occurs.
financeAutomationRouter.post('/finance/reconciliation/settlements/run',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=z.object({periodStart:z.string().date(),periodEnd:z.string().date()}).refine(v=>v.periodStart<=v.periodEnd).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_RECONCILIATION_PERIOD',details:parsed.error.flatten()}});
 const org=req.auth!.organisationId!,{periodStart,periodEnd}=parsed.data;
 const q=await pool.query(`SELECT b.id AS batch_id,b.gross_amount,b.fee_amount,b.net_amount,b.status AS batch_status,
  sp.id AS source_posting_id,sp.journal_id,j.status AS journal_status,
  m.debit_account_id,m.credit_account_id,m.fee_account_id,
  COALESCE(SUM(CASE WHEN l.account_id=m.debit_account_id THEN l.debit ELSE 0 END),0)::numeric(18,2) AS posted_net,
  COALESCE(SUM(CASE WHEN l.account_id=m.fee_account_id THEN l.debit ELSE 0 END),0)::numeric(18,2) AS posted_fee,
  COALESCE(SUM(CASE WHEN l.account_id=m.credit_account_id THEN l.credit ELSE 0 END),0)::numeric(18,2) AS posted_gross
 FROM p535_settlement_batches b
 LEFT JOIN p536_source_postings sp ON sp.organisation_id=b.organisation_id AND sp.source_type='SETTLEMENT' AND sp.source_id=b.id AND sp.status='POSTED'
 LEFT JOIN finance_journals j ON j.id=sp.journal_id AND j.organisation_id=b.organisation_id
 LEFT JOIN p536_accounting_mappings m ON m.organisation_id=b.organisation_id AND m.event_type='SETTLEMENT' AND m.is_active=true
 LEFT JOIN finance_journal_lines l ON l.journal_id=j.id AND l.organisation_id=b.organisation_id
 WHERE b.organisation_id=$1 AND COALESCE(b.payout_date,b.created_at::date) BETWEEN $2::date AND $3::date
 GROUP BY b.id,sp.id,j.id,j.status,m.debit_account_id,m.credit_account_id,m.fee_account_id
 ORDER BY COALESCE(b.payout_date,b.created_at::date),b.id`,[org,periodStart,periodEnd]);
 const findings:any[]=[];
 for(const r of q.rows){
  const reasons:string[]=[];
  if(!r.debit_account_id||!r.credit_account_id||Number(r.fee_amount)>0&&!r.fee_account_id)reasons.push('SETTLEMENT_ACCOUNT_MAPPING_MISSING');
  if(!r.source_posting_id)reasons.push('SETTLEMENT_SOURCE_POSTING_MISSING');
  if(r.source_posting_id&&!r.journal_id)reasons.push('SETTLEMENT_JOURNAL_MISSING');
  if(r.journal_id&&r.journal_status!=='POSTED')reasons.push('SETTLEMENT_JOURNAL_NOT_POSTED');
  if(r.journal_id&&Math.round(Number(r.net_amount)*100)!==Math.round(Number(r.posted_net)*100))reasons.push('SETTLEMENT_NET_MISMATCH');
  if(r.journal_id&&Math.round(Number(r.fee_amount)*100)!==Math.round(Number(r.posted_fee)*100))reasons.push('SETTLEMENT_FEE_MISMATCH');
  if(r.journal_id&&Math.round(Number(r.gross_amount)*100)!==Math.round(Number(r.posted_gross)*100))reasons.push('SETTLEMENT_GROSS_MISMATCH');
  findings.push({batchId:r.batch_id,status:reasons.length?'EXCEPTION':'CLEAN',reasons,gross:Number(r.gross_amount),fee:Number(r.fee_amount),net:Number(r.net_amount),journalId:r.journal_id});
 }
 const exceptionCount=findings.filter(x=>x.status==='EXCEPTION').length,cleanCount=findings.length-exceptionCount;
 const sum=(k:string)=>findings.reduce((n:number,x:any)=>n+x[k],0);
 const saved=await pool.query(`INSERT INTO p604_settlement_reconciliation_runs(organisation_id,period_start,period_end,batch_count,clean_count,exception_count,gross_total,fee_total,net_total,findings,created_by)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)
 RETURNING id,period_start,period_end,batch_count,clean_count,exception_count,gross_total,fee_total,net_total,created_at`,
 [org,periodStart,periodEnd,findings.length,cleanCount,exceptionCount,sum('gross'),sum('fee'),sum('net'),JSON.stringify(findings),req.auth!.userId]);
 return res.status(201).json({data:saved.rows[0],findings});
});
financeAutomationRouter.get('/finance/reconciliation/settlements/runs',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query('SELECT * FROM p604_settlement_reconciliation_runs WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 100',[req.auth!.organisationId]);
 return res.json({data:r.rows});
});
financeAutomationRouter.get('/finance/reconciliation/settlements/runs/:runId',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query('SELECT * FROM p604_settlement_reconciliation_runs WHERE organisation_id=$1 AND id=$2',[req.auth!.organisationId,req.params.runId]);
 if(!r.rowCount)return res.status(404).json({error:{code:'SETTLEMENT_RECONCILIATION_RUN_NOT_FOUND'}});
 return res.json({data:r.rows[0]});
});


// P605: compare current FIFO inventory valuation and quantities with the mapped inventory GL control account.
// The inventory subledger is a current-state snapshot; therefore the GL balance is measured through CURRENT_DATE.
// This is evidence-only: it never posts journals, changes cost layers, or adjusts stock balances.
financeAutomationRouter.post('/finance/reconciliation/inventory/run',requirePermission('finance:manage'),async(req,res)=>{
 const org=req.auth!.organisationId!;
 const mapping=await pool.query(`SELECT DISTINCT inventory_account_id FROM p536_accounting_mappings
  WHERE organisation_id=$1 AND is_active=true AND inventory_account_id IS NOT NULL ORDER BY inventory_account_id`,[org]);
 const findings:any[]=[];
 let accountId:string|null=null,accountBalance=0,fifoValue=0,stockProductCount=0,unvaluedProductCount=0,openCostExceptionCount=0;
 if(!mapping.rowCount) findings.push({code:'INVENTORY_CONTROL_ACCOUNT_MAPPING_MISSING'});
 else if(mapping.rowCount>1) findings.push({code:'INVENTORY_CONTROL_ACCOUNT_MAPPING_AMBIGUOUS',accountIds:mapping.rows.map((x:any)=>x.inventory_account_id)});
 else {
  accountId=mapping.rows[0].inventory_account_id;
  const account=await pool.query(`SELECT id,account_type,is_active,is_postable FROM finance_accounts WHERE organisation_id=$1 AND id=$2`,[org,accountId]);
  if(!account.rowCount||account.rows[0].account_type!=='ASSET'||!account.rows[0].is_active||!account.rows[0].is_postable){
   findings.push({code:'INVENTORY_CONTROL_ACCOUNT_INVALID',accountId});
  } else {
   const gl=await pool.query(`SELECT COALESCE(SUM(l.debit-l.credit),0)::numeric(18,2) balance
    FROM finance_journal_lines l JOIN finance_journals j ON j.id=l.journal_id AND j.organisation_id=l.organisation_id
    WHERE l.organisation_id=$1 AND l.account_id=$2 AND j.status='POSTED' AND j.journal_date<=CURRENT_DATE`,[org,accountId]);
   accountBalance=Number(gl.rows[0].balance);
  }
 }
 const valuation=await pool.query(`WITH layers AS (
   SELECT organisation_id,outlet_id,product_id,currency,SUM(remaining_units)::numeric(14,3) layer_units,
    SUM(remaining_units*unit_cost)::numeric(18,2) fifo_value
   FROM inventory_cost_layers WHERE organisation_id=$1 AND remaining_units>0 GROUP BY organisation_id,outlet_id,product_id,currency
  ), balances AS (
   SELECT organisation_id,outlet_id,product_id,SUM(quantity_units)::numeric(14,3) on_hand
   FROM stock_balances WHERE organisation_id=$1 GROUP BY organisation_id,outlet_id,product_id
  ), combined AS (
   SELECT COALESCE(b.outlet_id,l.outlet_id) outlet_id,COALESCE(b.product_id,l.product_id) product_id,
    COALESCE(b.on_hand,0)::numeric(14,3) on_hand,COALESCE(l.layer_units,0)::numeric(14,3) layer_units,
    COALESCE(l.fifo_value,0)::numeric(18,2) fifo_value,COALESCE(l.currency,'INR') currency
   FROM balances b FULL OUTER JOIN layers l ON l.organisation_id=b.organisation_id AND l.outlet_id=b.outlet_id AND l.product_id=b.product_id
  ) SELECT p.id product_id,p.sku,p.name,x.outlet_id,x.on_hand,x.layer_units,x.fifo_value,x.currency
   FROM combined x JOIN products p ON p.id=x.product_id AND p.organisation_id=$1 ORDER BY p.sku,x.outlet_id`,[org]);
 const productFindings:any[]=[];
 for(const r of valuation.rows){
  fifoValue+=Number(r.fifo_value);stockProductCount++;
  const reasons:string[]=[];
  if(Math.abs(Number(r.on_hand)-Number(r.layer_units))>=0.001) reasons.push('STOCK_QUANTITY_LAYER_QUANTITY_MISMATCH');
  if(Number(r.on_hand)-Number(r.layer_units)>0.0005){unvaluedProductCount++;reasons.push('UNVALUED_STOCK_QUANTITY');}
  if(r.currency!=='INR') reasons.push('UNSUPPORTED_INVENTORY_CURRENCY');
  if(reasons.length)productFindings.push({code:'INVENTORY_PRODUCT_EXCEPTION',productId:r.product_id,sku:r.sku,outletId:r.outlet_id,onHand:Number(r.on_hand),layerUnits:Number(r.layer_units),fifoValue:Number(r.fifo_value),currency:r.currency,reasons});
 }
 findings.push(...productFindings);
 const exceptions=await pool.query(`SELECT COUNT(*)::int count FROM inventory_cost_exceptions WHERE organisation_id=$1 AND status='OPEN'`,[org]);
 openCostExceptionCount=Number(exceptions.rows[0].count);
 if(openCostExceptionCount) findings.push({code:'OPEN_INVENTORY_COST_EXCEPTIONS',count:openCostExceptionCount});
 const variance=Math.round((accountBalance-fifoValue)*100)/100;
 if(accountId&&Math.abs(variance)>=0.01) findings.push({code:'INVENTORY_GL_VALUE_MISMATCH',accountBalance,fifoValue,variance});
 const saved=await pool.query(`INSERT INTO p605_inventory_reconciliation_runs(organisation_id,as_of_date,inventory_account_id,account_balance,fifo_value,value_variance,stock_product_count,unvalued_product_count,open_cost_exception_count,finding_count,run_status,findings,created_by)
  VALUES($1,CURRENT_DATE,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12)
  RETURNING id,as_of_date,inventory_account_id,account_balance,fifo_value,value_variance,stock_product_count,unvalued_product_count,open_cost_exception_count,finding_count,run_status,created_at`,
  [org,accountId,accountBalance,fifoValue,variance,stockProductCount,unvaluedProductCount,openCostExceptionCount,findings.length,findings.length?'EXCEPTIONS':'CLEAN',JSON.stringify(findings),req.auth!.userId]);
 return res.status(201).json({data:saved.rows[0],findings,limitations:['Current stock and remaining FIFO layers are compared with posted GL balance through the current date. Historical inventory valuation snapshots are not available in this phase.','INR is the only supported valuation currency in this reconciliation.','The control-account mapping must resolve to exactly one active, postable ASSET account.']});
});
financeAutomationRouter.get('/finance/reconciliation/inventory/runs',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query('SELECT * FROM p605_inventory_reconciliation_runs WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 100',[req.auth!.organisationId]);
 return res.json({data:r.rows});
});
financeAutomationRouter.get('/finance/reconciliation/inventory/runs/:runId',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query('SELECT * FROM p605_inventory_reconciliation_runs WHERE organisation_id=$1 AND id=$2',[req.auth!.organisationId,req.params.runId]);
 if(!r.rowCount)return res.status(404).json({error:{code:'INVENTORY_RECONCILIATION_RUN_NOT_FOUND'}});
 return res.json({data:r.rows[0]});
});

// P606: reconcile immutable checkout tax snapshots and source postings to the tax payable GL account.
// Evidence-only: this route never creates or changes accounting journals.
financeAutomationRouter.post('/finance/reconciliation/tax/run',requirePermission('finance:manage'),async(req,res)=>{
 const org=req.auth!.organisationId!;
 const mapping=await pool.query(`SELECT DISTINCT tax_account_id FROM p536_accounting_mappings
  WHERE organisation_id=$1 AND event_type IN ('SALES','REFUND') AND is_active=true AND tax_account_id IS NOT NULL ORDER BY tax_account_id`,[org]);
 const findings:any[]=[]; let taxAccountId:string|null=null,glLiability=0,subledgerTax=0,sourceCount=0,missingPostingCount=0,snapshotMismatchCount=0;
 if(!mapping.rowCount) findings.push({code:'TAX_PAYABLE_ACCOUNT_MAPPING_MISSING'});
 else if(mapping.rowCount>1) findings.push({code:'TAX_PAYABLE_ACCOUNT_MAPPING_AMBIGUOUS',accountIds:mapping.rows.map((x:any)=>x.tax_account_id)});
 else {
  taxAccountId=mapping.rows[0].tax_account_id;
  const account=await pool.query(`SELECT id,account_type,is_active,is_postable FROM finance_accounts WHERE organisation_id=$1 AND id=$2`,[org,taxAccountId]);
  if(!account.rowCount||account.rows[0].account_type!=='LIABILITY'||!account.rows[0].is_active||!account.rows[0].is_postable)
   findings.push({code:'TAX_PAYABLE_ACCOUNT_INVALID',accountId:taxAccountId});
  else {
   const gl=await pool.query(`SELECT COALESCE(SUM(l.credit-l.debit),0)::numeric(18,2) balance
    FROM finance_journal_lines l JOIN finance_journals j ON j.id=l.journal_id AND j.organisation_id=l.organisation_id
    WHERE l.organisation_id=$1 AND l.account_id=$2 AND j.status='POSTED' AND j.journal_date<=CURRENT_DATE`,[org,taxAccountId]);
   glLiability=Number(gl.rows[0].balance);
  }
 }
 // A committed retail sale or paid bar ticket is in scope only when it has a positive tax amount.
 const docs=await pool.query(`WITH docs AS (
   SELECT s.id source_id,'RETAIL' channel,s.sold_at::date source_date,s.tax_total::numeric(18,2) header_tax,
    COALESCE(SUM(l.tax_amount),0)::numeric(18,2) line_tax,COUNT(l.id)::int line_count,
    COUNT(l.id) FILTER(WHERE l.tax_snapshot_id IS NULL)::int missing_snapshot_count,
    COUNT(l.id) FILTER(WHERE l.tax_snapshot_id IS NOT NULL AND
      ROUND(COALESCE((t.snapshot->'result'->>'taxTotal')::numeric,0),2)<>ROUND(l.tax_amount,2))::int snapshot_mismatch_count
   FROM retail_sales s JOIN retail_sale_lines l ON l.sale_id=s.id
   LEFT JOIN tax_calculation_snapshots t ON t.id=l.tax_snapshot_id AND t.organisation_id=s.organisation_id
   WHERE s.organisation_id=$1 AND s.status='COMPLETED' AND s.sold_at::date<=CURRENT_DATE
   GROUP BY s.id,s.sold_at,s.tax_total
   UNION ALL
   SELECT b.id,'BAR',COALESCE(b.closed_at,b.opened_at)::date,b.tax_total::numeric(18,2),
    COALESCE(SUM(l.tax_amount),0)::numeric(18,2),COUNT(l.id)::int,
    COUNT(l.id) FILTER(WHERE l.tax_snapshot_id IS NULL)::int,
    COUNT(l.id) FILTER(WHERE l.tax_snapshot_id IS NOT NULL AND
      ROUND(COALESCE((t.snapshot->'result'->>'taxTotal')::numeric,0),2)<>ROUND(l.tax_amount,2))::int
   FROM bar_tickets b JOIN bar_ticket_lines l ON l.ticket_id=b.id
   LEFT JOIN tax_calculation_snapshots t ON t.id=l.tax_snapshot_id AND t.organisation_id=b.organisation_id
   WHERE b.organisation_id=$1 AND b.status='PAID' AND COALESCE(b.closed_at,b.opened_at)::date<=CURRENT_DATE
   GROUP BY b.id,b.closed_at,b.opened_at,b.tax_total
 ) SELECT d.*,sp.id posting_id,sp.event_payload->>'taxAmount' posted_tax,sp.journal_id,j.status journal_status
   FROM docs d LEFT JOIN p536_source_postings sp ON sp.organisation_id=$1 AND sp.source_type='SALES' AND sp.source_id=d.source_id
   LEFT JOIN finance_journals j ON j.id=sp.journal_id AND j.organisation_id=$1
   WHERE d.header_tax>0 OR d.line_tax>0 ORDER BY d.source_date,d.source_id`,[org]);
 sourceCount=docs.rowCount??0;
 for(const d of docs.rows){
  const reasons:string[]=[];
  const header=Math.round(Number(d.header_tax)*100),line=Math.round(Number(d.line_tax)*100);
  subledgerTax+=Number(d.line_tax);
  if(header!==line)reasons.push('DOCUMENT_HEADER_LINE_TAX_MISMATCH');
  if(Number(d.missing_snapshot_count)>0)reasons.push('TAX_SNAPSHOT_MISSING');
  if(Number(d.snapshot_mismatch_count)>0){snapshotMismatchCount++;reasons.push('TAX_SNAPSHOT_AMOUNT_MISMATCH');}
  if(!d.posting_id){missingPostingCount++;reasons.push('SALES_SOURCE_POSTING_MISSING');}
  else {
   if(Math.round(Number(d.posted_tax??0)*100)!==line)reasons.push('POSTED_TAX_AMOUNT_MISMATCH');
   if(!d.journal_id)reasons.push('TAX_JOURNAL_MISSING');
   else if(d.journal_status!=='POSTED')reasons.push('TAX_JOURNAL_NOT_POSTED');
  }
  if(reasons.length)findings.push({code:'TAX_DOCUMENT_EXCEPTION',sourceId:d.source_id,channel:d.channel,sourceDate:d.source_date,headerTax:Number(d.header_tax),lineTax:Number(d.line_tax),postedTax:d.posted_tax==null?null:Number(d.posted_tax),reasons});
 }
 const variance=Math.round((glLiability-subledgerTax)*100)/100;
 if(taxAccountId&&Math.abs(variance)>=0.01)findings.push({code:'TAX_GL_VALUE_MISMATCH',glTaxLiability:glLiability,subledgerTax,variance});
 const saved=await pool.query(`INSERT INTO p606_tax_reconciliation_runs(organisation_id,as_of_date,tax_account_id,subledger_tax,gl_tax_liability,value_variance,source_document_count,missing_posting_count,snapshot_mismatch_count,finding_count,run_status,findings,created_by)
  VALUES($1,CURRENT_DATE,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12)
  RETURNING id,as_of_date,tax_account_id,subledger_tax,gl_tax_liability,value_variance,source_document_count,missing_posting_count,snapshot_mismatch_count,finding_count,run_status,created_at`,
  [org,taxAccountId,subledgerTax,glLiability,variance,sourceCount,missingPostingCount,snapshotMismatchCount,findings.length,findings.length?'EXCEPTIONS':'CLEAN',JSON.stringify(findings),req.auth!.userId]);
 return res.status(201).json({data:saved.rows[0],findings,limitations:[
  'Reconciles completed retail sales and paid bar tickets only; refund tax reversals, voids, procurement taxes, and offline records without immutable checkout snapshots are not included.',
  'Uses current cumulative tax snapshots and posted tax-account balance through the current date; historical period snapshots and tax jurisdiction/component breakdowns are not yet reconciled.',
  'The active SALES and REFUND mappings must resolve to one shared tax payable liability account. Finance/CA must approve this accounting convention.'
 ]});
});
financeAutomationRouter.get('/finance/reconciliation/tax/runs',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query('SELECT * FROM p606_tax_reconciliation_runs WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 100',[req.auth!.organisationId]);
 return res.json({data:r.rows});
});
financeAutomationRouter.get('/finance/reconciliation/tax/runs/:runId',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query('SELECT * FROM p606_tax_reconciliation_runs WHERE organisation_id=$1 AND id=$2',[req.auth!.organisationId,req.params.runId]);
 if(!r.rowCount)return res.status(404).json({error:{code:'TAX_RECONCILIATION_RUN_NOT_FOUND'}});
 return res.json({data:r.rows[0]});
});


// P607: supplier payable subledger-to-control-account reconciliation.
// Scope is intentionally limited to OPEN/DISPUTED invoices; PART_PAID requires
// payment allocation evidence not yet represented by a complete AP subledger.
const p607RunSchema=z.object({asOfDate:z.string().date()});
financeAutomationRouter.post('/finance/reconciliation/payables/run',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=p607RunSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_AP_RECONCILIATION_REQUEST',details:parsed.error.flatten()}});
 const org=req.auth!.organisationId!,asOf=parsed.data.asOfDate,c=await pool.connect();
 try{
  await c.query('BEGIN');
  const map=await c.query(`SELECT m.credit_account_id account_id,a.name account_name,a.account_type,a.is_active,a.is_postable
    FROM p536_accounting_mappings m JOIN finance_accounts a ON a.id=m.credit_account_id AND a.organisation_id=m.organisation_id
    WHERE m.organisation_id=$1 AND m.event_type='PURCHASE' AND m.is_active=true`,[org]);
  const findings:any[]=[];
  let accountId:string|null=null,subledger=0,gl=0,invoiceCount=0,matched=0,missing=0,unmatchedGrn=0,unsupported=0;
  if(map.rowCount!==1||!map.rows[0].is_active||!map.rows[0].is_postable||map.rows[0].account_type!=='LIABILITY'){
    findings.push({code:'AP_CONTROL_ACCOUNT_MAPPING_INVALID',detail:'Exactly one active PURCHASE credit account mapping must resolve to an active, postable account.'});
  } else {
    accountId=map.rows[0].account_id;
  }
  const invoices=await c.query(`SELECT i.id,i.invoice_number,i.invoice_date,i.due_date,i.total_amount,i.tax_amount,i.status,
      i.purchase_order_id,i.supplier_id
    FROM supplier_invoices i
    WHERE i.organisation_id=$1 AND i.invoice_date<=$2::date AND i.status<>'VOID'
    ORDER BY i.invoice_date,i.id`,[org,asOf]);
  invoiceCount=invoices.rowCount??0;
  for(const inv of invoices.rows){
    const amount=Math.round(Number(inv.total_amount)*100)/100;
    if(inv.status==='OPEN'||inv.status==='DISPUTED') subledger+=amount;
    else if(inv.status==='PART_PAID'){
      unsupported++;
      findings.push({code:'PART_PAID_BALANCE_UNSUPPORTED',invoiceId:inv.id,invoiceNumber:inv.invoice_number,grossInvoiceAmount:amount,detail:'Remaining AP balance cannot be derived without supplier payment allocation evidence.'});
    } else if(inv.status!=='PAID'){
      unsupported++;
      findings.push({code:'INVOICE_STATUS_UNSUPPORTED',invoiceId:inv.id,status:inv.status});
    }
    const posting=await c.query(`SELECT sp.id posting_id,sp.status posting_status,sp.journal_id,j.status journal_status
      FROM p536_source_postings sp LEFT JOIN finance_journals j ON j.id=sp.journal_id
      WHERE sp.organisation_id=$1 AND sp.source_type='PURCHASE' AND sp.source_id=$2`,[org,inv.id]);
    if(!posting.rowCount||posting.rows[0].posting_status!=='POSTED'||!posting.rows[0].journal_id||posting.rows[0].journal_status!=='POSTED'){
      missing++;
      findings.push({code:'PURCHASE_POSTING_MISSING_OR_NOT_POSTED',invoiceId:inv.id,invoiceNumber:inv.invoice_number,status:inv.status});
    } else {
      matched++;
      const lines=await c.query(`SELECT COALESCE(SUM(l.credit-l.debit),0)::numeric amount
        FROM finance_journal_lines l JOIN finance_journals j ON j.id=l.journal_id
        WHERE l.organisation_id=$1 AND j.organisation_id=$1 AND j.id=$2 AND j.status='POSTED' AND l.account_id=$3`,
        [org,posting.rows[0].journal_id,accountId]);
      const posted=Number(lines.rows[0]?.amount??0);
      if((inv.status==='OPEN'||inv.status==='DISPUTED')&&Math.abs(posted-amount)>0.01)
        findings.push({code:'INVOICE_AP_JOURNAL_AMOUNT_MISMATCH',invoiceId:inv.id,invoiceNumber:inv.invoice_number,invoiceAmount:amount,apJournalNet:posted});
    }
    if(inv.purchase_order_id){
      const match=await c.query(`SELECT COUNT(*)::int count FROM supplier_invoice_match_runs
        WHERE organisation_id=$1 AND supplier_invoice_id=$2 AND match_status='MATCHED'`,[org,inv.id]);
      const grn=await c.query(`SELECT COUNT(*)::int count FROM goods_receipts
        WHERE organisation_id=$1 AND purchase_order_id=$2 AND status='POSTED'`,[org,inv.purchase_order_id]);
      if(Number(match.rows[0]?.count??0)===0||Number(grn.rows[0]?.count??0)===0){
        unmatchedGrn++;
        findings.push({code:'INVOICE_THREE_WAY_MATCH_OR_POSTED_GRN_MISSING',invoiceId:inv.id,invoiceNumber:inv.invoice_number,purchaseOrderId:inv.purchase_order_id,postedGrnCount:Number(grn.rows[0]?.count??0)});
      }
    } else {
      unmatchedGrn++;
      findings.push({code:'INVOICE_PURCHASE_ORDER_LINK_MISSING',invoiceId:inv.id,invoiceNumber:inv.invoice_number});
    }
  }
  if(accountId){
    const balance=await c.query(`SELECT COALESCE(SUM(l.credit-l.debit),0)::numeric balance
      FROM finance_journal_lines l JOIN finance_journals j ON j.id=l.journal_id
      WHERE l.organisation_id=$1 AND j.organisation_id=$1 AND j.status='POSTED'
        AND j.journal_date<=$2::date AND l.account_id=$3`,[org,asOf,accountId]);
    gl=Number(balance.rows[0]?.balance??0);
  }
  const variance=Math.round((subledger-gl)*100)/100;
  if(accountId&&Math.abs(variance)>0.01)findings.push({code:'AP_CONTROL_ACCOUNT_BALANCE_VARIANCE',subledgerOpenPayables:Math.round(subledger*100)/100,glPayableBalance:Math.round(gl*100)/100,variance});
  const run=await c.query(`INSERT INTO p607_ap_reconciliation_runs(
    organisation_id,as_of_date,payable_account_id,subledger_open_payables,gl_payable_balance,value_variance,
    invoice_count,matched_invoice_count,missing_posting_count,unmatched_grn_count,unsupported_status_count,
    finding_count,run_status,findings,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15) RETURNING *`,
    [org,asOf,accountId,Math.round(subledger*100)/100,Math.round(gl*100)/100,variance,invoiceCount,matched,missing,unmatchedGrn,unsupported,findings.length,findings.length?'EXCEPTIONS':'CLEAN',JSON.stringify(findings),req.auth!.userId]);
  await c.query('COMMIT');
  return res.status(201).json({data:run});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
financeAutomationRouter.get('/finance/reconciliation/payables/runs',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query(`SELECT id,as_of_date,subledger_open_payables,gl_payable_balance,value_variance,
  invoice_count,matched_invoice_count,missing_posting_count,unmatched_grn_count,unsupported_status_count,
  finding_count,run_status,created_at FROM p607_ap_reconciliation_runs
  WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 100`,[req.auth!.organisationId]);
 return res.json({data:r.rows});
});
financeAutomationRouter.get('/finance/reconciliation/payables/runs/:runId',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query(`SELECT * FROM p607_ap_reconciliation_runs WHERE organisation_id=$1 AND id=$2`,
  [req.auth!.organisationId,req.params.runId]);
 if(!r.rowCount)return res.status(404).json({error:{code:'AP_RECONCILIATION_RUN_NOT_FOUND'}});
 return res.json({data:r.rows[0]});
});


// P608: cash shift and bank statement/settlement reconciliation.
// This phase checks operational shift evidence and matched bank payout evidence;
// it deliberately does not infer a cash/bank control-account balance from
// activity-only data or post correcting journals.
const p608RangeSchema=z.object({fromDate:z.string().date(),toDate:z.string().date()}).refine(v=>v.fromDate<=v.toDate);
financeAutomationRouter.post('/finance/reconciliation/cash-bank/run',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=p608RangeSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_CASH_BANK_RECONCILIATION_RANGE',details:parsed.error.flatten()}});
 const org=req.auth!.organisationId!,{fromDate,toDate}=parsed.data,c=await pool.connect();
 try{
  await c.query('BEGIN');
  const findings:any[]=[];
  const shifts=await c.query(`SELECT s.id,s.shift_code,s.outlet_id,s.opening_cash,s.expected_cash,
      s.closing_cash_declared,s.cash_variance,s.closed_at,
      (SELECT CASE WHEN COUNT(DISTINCT cc.counted_by)<=1 THEN COALESCE(SUM(cc.denomination*cc.quantity),0) ELSE NULL END
        FROM p535_cash_counts cc WHERE cc.organisation_id=s.organisation_id AND cc.shift_id=s.id)::numeric cash_count_total,
      (SELECT COUNT(DISTINCT cc.counted_by)::int FROM p535_cash_counts cc
        WHERE cc.organisation_id=s.organisation_id AND cc.shift_id=s.id) cash_count_actors,
      COALESCE((SELECT SUM(CASE WHEN m.direction='IN' THEN m.amount ELSE -m.amount END)
        FROM shift_cash_movements m WHERE m.organisation_id=s.organisation_id AND m.shift_id=s.id),0)::numeric movement_net
    FROM outlet_shifts s
    WHERE s.organisation_id=$1 AND s.status='CLOSED'
      AND s.closed_at::date BETWEEN $2::date AND $3::date
    ORDER BY s.closed_at,s.id`,[org,fromDate,toDate]);
  let declared=0,expected=0,cashCount=0;
  for(const s of shifts.rows){
    const d=Number(s.closing_cash_declared??0),e=Number(s.expected_cash??0),cc=Number(s.cash_count_total??0);
    declared+=d;expected+=e;cashCount+=cc;
    if(s.closing_cash_declared===null||s.expected_cash===null){
      findings.push({code:'SHIFT_CASH_CLOSE_EVIDENCE_MISSING',shiftId:s.id,shiftCode:s.shift_code});
    }
    if(Math.abs(d-e)>0.01){
      findings.push({code:'SHIFT_DECLARED_EXPECTED_CASH_VARIANCE',shiftId:s.id,shiftCode:s.shift_code,declaredCash:d,expectedCash:e,variance:Math.round((d-e)*100)/100});
    }
    if(Number(s.cash_count_actors??0)>1){
      findings.push({code:'SHIFT_DENOMINATION_COUNT_AMBIGUOUS',shiftId:s.id,shiftCode:s.shift_code,countingActors:Number(s.cash_count_actors)});
    } else if(cc>0&&Math.abs(cc-d)>0.01){
      findings.push({code:'SHIFT_DENOMINATION_COUNT_VARIANCE',shiftId:s.id,shiftCode:s.shift_code,denominationCountTotal:cc,declaredCash:d,variance:Math.round((cc-d)*100)/100});
    }
    if(Number(s.cash_count_actors??0)===0){
      findings.push({code:'SHIFT_DENOMINATION_COUNT_MISSING',shiftId:s.id,shiftCode:s.shift_code});
    }
  }
  const bank=await c.query(`SELECT b.id,b.outlet_id,b.bank_account_reference,b.statement_reference,b.transaction_date,
      b.amount,b.currency,b.status,b.matched_settlement_batch_id,
      sb.net_amount settlement_net,sb.currency settlement_currency,sb.status settlement_status
    FROM p577_bank_statement_lines b
    LEFT JOIN p535_settlement_batches sb ON sb.id=b.matched_settlement_batch_id AND sb.organisation_id=b.organisation_id
    WHERE b.organisation_id=$1 AND b.transaction_date BETWEEN $2::date AND $3::date
    ORDER BY b.transaction_date,b.id`,[org,fromDate,toDate]);
  let matchedTotal=0,settlementTotal=0,unmatched=0;
  for(const b of bank.rows){
    if(b.status!=='MATCHED'&&b.status!=='IGNORED'){
      unmatched++;
      findings.push({code:'BANK_STATEMENT_LINE_UNMATCHED',statementLineId:b.id,statementReference:b.statement_reference,status:b.status,amount:Number(b.amount),currency:b.currency});
      continue;
    }
    if(b.status==='IGNORED')continue;
    const amount=Number(b.amount),net=Number(b.settlement_net??0);
    matchedTotal+=amount;settlementTotal+=net;
    if(!b.matched_settlement_batch_id||b.settlement_net===null||b.settlement_net===undefined||b.settlement_status!=='BANK_CONFIRMED'){
      findings.push({code:'BANK_MATCH_SETTLEMENT_EVIDENCE_INCOMPLETE',statementLineId:b.id,statementReference:b.statement_reference,settlementBatchId:b.matched_settlement_batch_id});
      continue;
    }
    if(b.currency!==b.settlement_currency||Math.abs(amount-net)>0.01){
      findings.push({code:'BANK_SETTLEMENT_AMOUNT_OR_CURRENCY_VARIANCE',statementLineId:b.id,statementReference:b.statement_reference,bankAmount:amount,bankCurrency:b.currency,settlementNet:net,settlementCurrency:b.settlement_currency,variance:Math.round((amount-net)*100)/100});
    }
  }
  const cashVariance=Math.round((declared-expected)*100)/100;
  const cashCountVariance=Math.round((cashCount-declared)*100)/100;
  const bankVariance=Math.round((matchedTotal-settlementTotal)*100)/100;
  const run=await c.query(`INSERT INTO p608_cash_bank_reconciliation_runs(
    organisation_id,from_date,to_date,closed_shift_count,cash_declared_total,cash_expected_total,
    cash_variance_total,cash_count_total,cash_count_variance_total,bank_statement_line_count,
    bank_matched_total,bank_settlement_total,bank_variance_total,unmatched_bank_line_count,
    finding_count,run_status,findings,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18) RETURNING *`,
    [org,fromDate,toDate,shifts.rowCount??0,Math.round(declared*100)/100,Math.round(expected*100)/100,cashVariance,
     Math.round(cashCount*100)/100,cashCountVariance,bank.rowCount??0,Math.round(matchedTotal*100)/100,
     Math.round(settlementTotal*100)/100,bankVariance,unmatched,findings.length,findings.length?'EXCEPTIONS':'CLEAN',
     JSON.stringify(findings),req.auth!.userId]);
  await c.query('COMMIT');
  return res.status(201).json({data:run});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
financeAutomationRouter.get('/finance/reconciliation/cash-bank/runs',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query(`SELECT id,from_date,to_date,closed_shift_count,cash_variance_total,
  cash_count_variance_total,bank_statement_line_count,bank_variance_total,unmatched_bank_line_count,
  finding_count,run_status,created_at FROM p608_cash_bank_reconciliation_runs
  WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 100`,[req.auth!.organisationId]);
 return res.json({data:r.rows});
});
financeAutomationRouter.get('/finance/reconciliation/cash-bank/runs/:runId',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query(`SELECT * FROM p608_cash_bank_reconciliation_runs WHERE organisation_id=$1 AND id=$2`,
  [req.auth!.organisationId,req.params.runId]);
 if(!r.rowCount)return res.status(404).json({error:{code:'CASH_BANK_RECONCILIATION_RUN_NOT_FOUND'}});
 return res.json({data:r.rows[0]});
});



// P610: exception waiver requests require an independent period-close reviewer.
const p610WaiverSchema=z.object({periodId:uuid,phaseCode:z.enum(['P603','P604','P605','P606','P607','P608']),runId:uuid,reason:z.string().trim().min(10).max(2000)});

financeAutomationRouter.get('/finance/period-close/waivers',requirePermission('finance:view'),async(req,res)=>{
 const status=z.enum(['PENDING','APPROVED','REJECTED']).optional().safeParse(req.query.status);
 if(!status.success)return res.status(400).json({error:{code:'INVALID_WAIVER_STATUS'}});
 const r=await pool.query(`SELECT w.*,p.period_name,u.email requested_by_email
  FROM p610_period_close_waivers w
  JOIN p536_accounting_periods p ON p.id=w.period_id AND p.organisation_id=w.organisation_id
  LEFT JOIN users u ON u.id=w.requested_by
  WHERE w.organisation_id=$1 AND ($2::text IS NULL OR w.status=$2)
  ORDER BY w.created_at DESC LIMIT 200`,[req.auth!.organisationId,status.data??null]);
 return res.json({data:r.rows});
});

financeAutomationRouter.post('/finance/period-close/waivers',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=p610WaiverSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_PERIOD_CLOSE_WAIVER',details:parsed.error.flatten()}});
 const d=parsed.data,org=req.auth!.organisationId!;
 const period=await pool.query(`SELECT * FROM p536_accounting_periods WHERE id=$1 AND organisation_id=$2 AND status='OPEN'`,[d.periodId,org]);
 if(!period.rowCount)return res.status(404).json({error:{code:'OPEN_PERIOD_NOT_FOUND'}});
 const cfg:any={
  P603:['p603_gl_reconciliation_runs','period_start','period_end','exception_count'],
  P604:['p604_settlement_reconciliation_runs','period_start','period_end','exception_count'],
  P605:['p605_inventory_reconciliation_runs','as_of_date',null,'finding_count'],
  P606:['p606_tax_reconciliation_runs','as_of_date',null,'finding_count'],
  P607:['p607_ap_reconciliation_runs','as_of_date',null,'finding_count'],
  P608:['p608_cash_bank_reconciliation_runs','from_date','to_date','finding_count']
 }[d.phaseCode];
 const dateClause=cfg[2]?`(${cfg[1]} <= $3 AND ${cfg[2]} >= $2)`:`${cfg[1]} BETWEEN $2 AND $3`;
 const run=await pool.query(`SELECT id,${cfg[3]} exception_count FROM ${cfg[0]} WHERE organisation_id=$1 AND id=$4 AND ${dateClause}`,
  [org,period.rows[0].starts_on,period.rows[0].ends_on,d.runId]);
 if(!run.rowCount||Number(run.rows[0].exception_count)<=0)return res.status(409).json({error:{code:'WAIVER_REQUIRES_IN_PERIOD_EXCEPTION_RUN'}});
 try{
  const created=await pool.query(`INSERT INTO p610_period_close_waivers(organisation_id,period_id,phase_code,run_id,exception_count,reason,requested_by)
   VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
   [org,d.periodId,d.phaseCode,d.runId,run.rows[0].exception_count,d.reason,req.auth!.userId]);
  return res.status(201).json({data:created.rows[0]});
 }catch(e:any){if(e?.code==='23505')return res.status(409).json({error:{code:'WAIVER_ALREADY_EXISTS'}});throw e;}
});
const p610WaiverDecisionSchema=z.object({decision:z.enum(['APPROVED','REJECTED']),reason:z.string().trim().min(10).max(2000)});
financeAutomationRouter.post('/finance/period-close/waivers/:waiverId/review',requirePermission('finance:period:close'),async(req,res)=>{
 const parsed=p610WaiverDecisionSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_WAIVER_DECISION',details:parsed.error.flatten()}});
 const org=req.auth!.organisationId!,actor=req.auth!.userId!,c=await pool.connect();
 try{
  await c.query('BEGIN');
  const waiver=await c.query(`SELECT * FROM p610_period_close_waivers WHERE id=$1 AND organisation_id=$2 FOR UPDATE`,[req.params.waiverId,org]);
  if(!waiver.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:{code:'WAIVER_NOT_FOUND'}});}
  if(waiver.rows[0].status!=='PENDING'){await c.query('ROLLBACK');return res.status(409).json({error:{code:'WAIVER_ALREADY_DECIDED'}});}
  if(waiver.rows[0].requested_by===actor){await c.query('ROLLBACK');return res.status(409).json({error:{code:'WAIVER_MAKER_CANNOT_REVIEW'}});}
  const period=await c.query(`SELECT status FROM p536_accounting_periods WHERE id=$1 AND organisation_id=$2 FOR UPDATE`,[waiver.rows[0].period_id,org]);
  if(!period.rowCount||period.rows[0].status!=='OPEN'){await c.query('ROLLBACK');return res.status(409).json({error:{code:'PERIOD_NOT_OPEN'}});}
  const d=parsed.data;
  const decision=await c.query(`INSERT INTO p610_period_close_waiver_decisions(organisation_id,waiver_id,decision,reason,decided_by)
   VALUES($1,$2,$3,$4,$5) RETURNING *`,[org,req.params.waiverId,d.decision,d.reason,actor]);
  await c.query(`UPDATE p610_period_close_waivers SET status=$1 WHERE id=$2 AND organisation_id=$3`,[d.decision,req.params.waiverId,org]);
  await c.query('COMMIT');return res.status(201).json({data:decision.rows[0]});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
financeAutomationRouter.get('/finance/periods/:periodId/close-evidence',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query(`SELECT * FROM p610_period_close_reconciliation_evidence
  WHERE organisation_id=$1 AND period_id=$2 ORDER BY created_at DESC LIMIT 20`,[req.auth!.organisationId,req.params.periodId]);
 return res.json({data:r.rows});
});

// P609: consolidated reconciliation dashboard and maker-checker exception dispositions.
const p609Sources:any={
 P603:{table:'p603_gl_reconciliation_runs',date:'created_at',status:'run_status',count:'exception_count'},
 P604:{table:'p604_settlement_reconciliation_runs',date:'created_at',status:"CASE WHEN exception_count>0 THEN 'EXCEPTIONS' ELSE 'CLEAN' END",count:'exception_count'},
 P605:{table:'p605_inventory_reconciliation_runs',date:'created_at',status:'run_status',count:'finding_count'},
 P606:{table:'p606_tax_reconciliation_runs',date:'created_at',status:'run_status',count:'finding_count'},
 P607:{table:'p607_ap_reconciliation_runs',date:'created_at',status:'run_status',count:'finding_count'},
 P608:{table:'p608_cash_bank_reconciliation_runs',date:'created_at',status:'run_status',count:'finding_count'}
};
financeAutomationRouter.get('/finance/reconciliation/dashboard',requirePermission('finance:view'),async(req,res)=>{
 const org=req.auth!.organisationId!;
 const summaries=await Promise.all(Object.entries(p609Sources).map(async([phase,meta]:any)=>{
  const r=await pool.query(`SELECT id,${meta.date} created_at,${meta.status} run_status,${meta.count} exception_count
    FROM ${meta.table} WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 20`,[org]);
  return r.rows.map((row:any)=>({...row,phaseCode:phase}));
 }));
 const runs=summaries.flat().sort((a:any,b:any)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).slice(0,100);
 const pending=await pool.query(`SELECT COUNT(*)::int count FROM p609_exception_disposition_requests
   WHERE organisation_id=$1 AND status='PENDING'`,[org]);
 const approved=await pool.query(`SELECT COUNT(*)::int count FROM p609_exception_disposition_requests
   WHERE organisation_id=$1 AND status='APPROVED'`,[org]);
 return res.json({data:{runs,pendingDispositionCount:Number(pending.rows[0].count),approvedDispositionCount:Number(approved.rows[0].count),
  supportedPhases:Object.keys(p609Sources),note:'Dashboard aggregates latest stored run evidence; it does not trigger reconciliation runs.'}});
});
financeAutomationRouter.get('/finance/reconciliation/exceptions',requirePermission('finance:view'),async(req,res)=>{
 const phase=z.enum(['P603','P604','P605','P606','P607','P608']).safeParse(req.query.phase);
 const limit=Math.min(200,Math.max(1,Number(req.query.limit)||100));
 const org=req.auth!.organisationId!;
 const phases=phase.success?[phase.data]:Object.keys(p609Sources);
 const rows:any[]=[];
 for(const phaseCode of phases){
  const meta=p609Sources[phaseCode];
  const runs=await pool.query(`SELECT id,findings,created_at FROM ${meta.table} WHERE organisation_id=$1 ORDER BY created_at DESC LIMIT 20`,[org]);
  for(const run of runs.rows){
   const findings=Array.isArray(run.findings)?run.findings:[];
   for(let i=0;i<findings.length;i++){
    const finding=findings[i];
    const disposition=await pool.query(`SELECT r.id request_id,r.status,r.reason request_reason,r.requested_by,r.created_at,
      d.decision,d.decision_reason,d.decided_by,d.created_at decided_at
      FROM p609_exception_disposition_requests r LEFT JOIN p609_exception_disposition_decisions d ON d.request_id=r.id
      WHERE r.organisation_id=$1 AND r.phase_code=$2 AND r.run_id=$3 AND r.finding_index=$4
      ORDER BY r.created_at DESC LIMIT 1`,[org,phaseCode,run.id,i]);
    rows.push({phaseCode,runId:run.id,runCreatedAt:run.created_at,findingIndex:i,finding,
      disposition:disposition.rows[0]??null});
   }
  }
 }
 rows.sort((a,b)=>new Date(b.runCreatedAt).getTime()-new Date(a.runCreatedAt).getTime());
 return res.json({data:rows.slice(0,limit)});
});
const p609RequestSchema=z.object({phaseCode:z.enum(['P603','P604','P605','P606','P607','P608']),runId:uuid,findingIndex:z.number().int().min(0),reason:z.string().trim().min(5).max(2000)});
financeAutomationRouter.post('/finance/reconciliation/exceptions/dispositions',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=p609RequestSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_DISPOSITION_REQUEST',details:parsed.error.flatten()}});
 const d=parsed.data,org=req.auth!.organisationId!,meta=p609Sources[d.phaseCode];
 const run=await pool.query(`SELECT findings FROM ${meta.table} WHERE organisation_id=$1 AND id=$2`,[org,d.runId]);
 if(!run.rowCount)return res.status(404).json({error:{code:'RECONCILIATION_RUN_NOT_FOUND'}});
 const findings=Array.isArray(run.rows[0].findings)?run.rows[0].findings:[];
 if(d.findingIndex>=findings.length)return res.status(404).json({error:{code:'RECONCILIATION_FINDING_NOT_FOUND'}});
 const finding=findings[d.findingIndex],fingerprint=createHash('sha256').update(JSON.stringify(finding)).digest('hex');
 try{
  const r=await pool.query(`INSERT INTO p609_exception_disposition_requests(organisation_id,phase_code,run_id,finding_index,finding_fingerprint,reason,requested_by)
   VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,[org,d.phaseCode,d.runId,d.findingIndex,fingerprint,d.reason,req.auth!.userId]);
  return res.status(201).json({data:r.rows[0]});
 }catch(e:any){if(e?.code==='23505')return res.status(409).json({error:{code:'PENDING_DISPOSITION_ALREADY_EXISTS'}});throw e;}
});
const p609DecisionSchema=z.object({decision:z.enum(['APPROVED','REJECTED']),decisionReason:z.string().trim().min(5).max(2000)});
financeAutomationRouter.post('/finance/reconciliation/exceptions/dispositions/:requestId/decision',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=p609DecisionSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_DISPOSITION_DECISION',details:parsed.error.flatten()}});
 const org=req.auth!.organisationId!,actor=req.auth!.userId!,c=await pool.connect();
 try{
  await c.query('BEGIN');
  const request=await c.query(`SELECT * FROM p609_exception_disposition_requests WHERE organisation_id=$1 AND id=$2 FOR UPDATE`,[org,req.params.requestId]);
  if(!request.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:{code:'DISPOSITION_REQUEST_NOT_FOUND'}});}
  if(request.rows[0].status!=='PENDING'){await c.query('ROLLBACK');return res.status(409).json({error:{code:'DISPOSITION_ALREADY_DECIDED'}});}
  if(request.rows[0].requested_by===actor){await c.query('ROLLBACK');return res.status(409).json({error:{code:'MAKER_CANNOT_APPROVE_OWN_REQUEST'}});}
  const d=parsed.data;
  const decision=await c.query(`INSERT INTO p609_exception_disposition_decisions(organisation_id,request_id,decision,decision_reason,decided_by)
   VALUES($1,$2,$3,$4,$5) RETURNING *`,[org,req.params.requestId,d.decision,d.decisionReason,actor]);
  await c.query(`UPDATE p609_exception_disposition_requests SET status=$1 WHERE organisation_id=$2 AND id=$3`,
   [d.decision,org,req.params.requestId]);
  await c.query('COMMIT');
  return res.status(201).json({data:decision.rows[0],status:d.decision});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});

// P612: exact finding drill-down and append-only correction evidence. This never edits source runs.
const p612FindingSources:any={
 P603:{table:'p603_gl_reconciliation_runs'},P604:{table:'p604_settlement_reconciliation_runs'},
 P605:{table:'p605_inventory_reconciliation_runs'},P606:{table:'p606_tax_reconciliation_runs'},
 P607:{table:'p607_ap_reconciliation_runs'},P608:{table:'p608_cash_bank_reconciliation_runs'}
};
const p612FindingParams=z.object({phaseCode:z.enum(['P603','P604','P605','P606','P607','P608']),runId:uuid,findingIndex:z.coerce.number().int().min(0)});
async function p612LoadFinding(org:string,phaseCode:string,runId:string,findingIndex:number){
 const source=p612FindingSources[phaseCode];
 const run=await pool.query(`SELECT id,findings,created_at FROM ${source.table} WHERE organisation_id=$1 AND id=$2`,[org,runId]);
 if(!run.rowCount)return null;
 const findings=Array.isArray(run.rows[0].findings)?run.rows[0].findings:[];
 if(findingIndex>=findings.length)return {missingFinding:true,run:run.rows[0]};
 const finding=findings[findingIndex];
 return {run:run.rows[0],finding,findingFingerprint:createHash('sha256').update(JSON.stringify(finding)).digest('hex')};
}
financeAutomationRouter.get('/finance/reconciliation/exceptions/:phaseCode/:runId/:findingIndex',requirePermission('finance:view'),async(req,res)=>{
 const parsed=p612FindingParams.safeParse(req.params);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_FINDING_REFERENCE'}});
 const d=parsed.data,loaded=await p612LoadFinding(req.auth!.organisationId!,d.phaseCode,d.runId,d.findingIndex);
 if(!loaded)return res.status(404).json({error:{code:'RECONCILIATION_RUN_NOT_FOUND'}});
 if((loaded as any).missingFinding)return res.status(404).json({error:{code:'RECONCILIATION_FINDING_NOT_FOUND'}});
 const evidence=await pool.query(`SELECT id,phase_code,run_id,finding_index,finding_fingerprint,evidence_type,evidence_reference,description,metadata,evidence_fingerprint,recorded_by,created_at
  FROM p612_exception_correction_evidence WHERE organisation_id=$1 AND phase_code=$2 AND run_id=$3 AND finding_index=$4
  ORDER BY created_at DESC,id DESC`,[req.auth!.organisationId,d.phaseCode,d.runId,d.findingIndex]);
 return res.json({data:{phaseCode:d.phaseCode,runId:d.runId,findingIndex:d.findingIndex,runCreatedAt:(loaded as any).run.created_at,
  finding:(loaded as any).finding,findingFingerprint:(loaded as any).findingFingerprint,evidence:evidence.rows,
  disposition:'EVIDENCE_ONLY',note:'Evidence does not prove the source issue is corrected. Re-run the reconciliation and independently assess the new result.'}});
});
const p612EvidenceSchema=z.object({phaseCode:z.enum(['P603','P604','P605','P606','P607','P608']),runId:uuid,
 findingIndex:z.number().int().min(0),evidenceType:z.enum(['DOCUMENT_REFERENCE','TICKET_REFERENCE','TRANSACTION_REFERENCE','EXPLANATION','OTHER']),
 evidenceReference:z.string().trim().min(1).max(500).optional(),description:z.string().trim().min(10).max(3000),
 metadata:z.record(z.string(),z.unknown()).default({})}).superRefine((v,ctx)=>{
 if(v.evidenceType!=='EXPLANATION'&&!v.evidenceReference)ctx.addIssue({code:z.ZodIssueCode.custom,message:'Evidence reference is required for this evidence type',path:['evidenceReference']});
 });
financeAutomationRouter.post('/finance/reconciliation/exceptions/evidence',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=p612EvidenceSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_CORRECTION_EVIDENCE',details:parsed.error.flatten()}});
 const d=parsed.data,org=req.auth!.organisationId!,actor=req.auth!.userId!;
 const loaded=await p612LoadFinding(org,d.phaseCode,d.runId,d.findingIndex);
 if(!loaded)return res.status(404).json({error:{code:'RECONCILIATION_RUN_NOT_FOUND'}});
 if((loaded as any).missingFinding)return res.status(404).json({error:{code:'RECONCILIATION_FINDING_NOT_FOUND'}});
 const findingFingerprint=(loaded as any).findingFingerprint;
 const evidencePayload={organisationId:org,phaseCode:d.phaseCode,runId:d.runId,findingIndex:d.findingIndex,findingFingerprint,
  evidenceType:d.evidenceType,evidenceReference:d.evidenceReference??null,description:d.description,metadata:d.metadata,recordedBy:actor};
 const evidenceFingerprint=createHash('sha256').update(JSON.stringify(evidencePayload)).digest('hex');
 const saved=await pool.query(`INSERT INTO p612_exception_correction_evidence(organisation_id,phase_code,run_id,finding_index,finding_fingerprint,evidence_type,evidence_reference,description,metadata,evidence_fingerprint,recorded_by)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11) RETURNING *`,
  [org,d.phaseCode,d.runId,d.findingIndex,findingFingerprint,d.evidenceType,d.evidenceReference??null,d.description,JSON.stringify(d.metadata),evidenceFingerprint,actor]);
 return res.status(201).json({data:saved.rows[0],status:'EVIDENCE_RECORDED',findingStatusUnchanged:true});
});


// P614: source-specific stable finding identity and conservative cross-run comparison.
// Only explicitly allowlisted identity fields are used; no array-index or fuzzy matching.
const p614CompareSchema=z.object({phaseCode:z.enum(['P603','P604','P605','P606','P607','P608']),sourceRunId:uuid,recheckRunId:uuid});
financeAutomationRouter.get('/finance/reconciliation/exceptions/compare',requirePermission('finance:view'),async(req,res)=>{
 const parsed=p614CompareSchema.safeParse(req.query);if(!parsed.success)return res.status(400).json({error:{code:'INVALID_RECONCILIATION_COMPARISON',details:parsed.error.flatten()}});
 const d=parsed.data,org=req.auth!.organisationId!,table=p612FindingSources[d.phaseCode].table;
 if(d.sourceRunId===d.recheckRunId)return res.status(400).json({error:{code:'DISTINCT_RUNS_REQUIRED'}});
 const runs=await pool.query(`SELECT id,findings,created_at,criteria_version FROM ${table} WHERE organisation_id=$1 AND id=ANY($2::uuid[])`,[org,[d.sourceRunId,d.recheckRunId]]);
 if(runs.rowCount!==2)return res.status(404).json({error:{code:'RECONCILIATION_RUN_NOT_FOUND'}});
 const source=runs.rows.find((r:any)=>r.id===d.sourceRunId),candidate=runs.rows.find((r:any)=>r.id===d.recheckRunId);
 if(new Date(candidate.created_at).getTime()<=new Date(source.created_at).getTime())return res.status(409).json({error:{code:'RECHECK_RUN_MUST_BE_NEWER'}});
 const sf=Array.isArray(source.findings)?source.findings:[],cf=Array.isArray(candidate.findings)?candidate.findings:[];
 const comparisonPayload={phaseCode:d.phaseCode,sourceRunId:d.sourceRunId,recheckRunId:d.recheckRunId,sourceCriteriaVersion:source.criteria_version??null,recheckCriteriaVersion:candidate.criteria_version??null,
  comparisonPolicy:{version:'P618',phase:d.phaseCode,compatibility:'SAME_VERSION_ONLY',approvedCrossVersionPairs:[]},comparisons:p618CompareFindings(d.phaseCode,sf,cf,source.criteria_version,candidate.criteria_version),sourceFindingCount:sf.length,candidateFindingCount:cf.length};
 const sourceFingerprint=createHash('sha256').update(JSON.stringify(sf)).digest('hex'),recheckFingerprint=createHash('sha256').update(JSON.stringify(cf)).digest('hex');
 const comparisonFingerprint=createHash('sha256').update(JSON.stringify({organisationId:org,...comparisonPayload,sourceFingerprint,recheckFingerprint})).digest('hex');
 return res.json({data:{...comparisonPayload,sourceFingerprint,recheckFingerprint,comparisonFingerprint},limitations:['Identity matching is conservative and uses only documented source-specific fields.','NOT_PRESENT_IN_NEW_RUN is a comparison result, not an automatic resolution.','Criteria-version differences require human review.','No source run, finding, journal, inventory, tax, payment, or period-close state is modified.']});
});
// P615: persist a requested comparison as immutable evidence. The GET endpoint remains read-only.
financeAutomationRouter.post('/finance/reconciliation/exceptions/compare',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=p614CompareSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:{code:'INVALID_RECONCILIATION_COMPARISON',details:parsed.error.flatten()}});
 const d=parsed.data,org=req.auth!.organisationId!,actor=req.auth!.userId!,table=p612FindingSources[d.phaseCode].table;
 if(d.sourceRunId===d.recheckRunId)return res.status(400).json({error:{code:'DISTINCT_RUNS_REQUIRED'}});
 const runs=await pool.query(`SELECT id,findings,created_at,criteria_version FROM ${table} WHERE organisation_id=$1 AND id=ANY($2::uuid[])`,[org,[d.sourceRunId,d.recheckRunId]]);
 if(runs.rowCount!==2)return res.status(404).json({error:{code:'RECONCILIATION_RUN_NOT_FOUND'}});
 const source=runs.rows.find((r:any)=>r.id===d.sourceRunId),candidate=runs.rows.find((r:any)=>r.id===d.recheckRunId);
 if(new Date(candidate.created_at).getTime()<=new Date(source.created_at).getTime())return res.status(409).json({error:{code:'RECHECK_RUN_MUST_BE_NEWER'}});
 const sf=Array.isArray(source.findings)?source.findings:[],cf=Array.isArray(candidate.findings)?candidate.findings:[];
 const sourceFingerprint=createHash('sha256').update(JSON.stringify(sf)).digest('hex'),recheckFingerprint=createHash('sha256').update(JSON.stringify(cf)).digest('hex');
 const comparisonPayload={phaseCode:d.phaseCode,sourceRunId:d.sourceRunId,recheckRunId:d.recheckRunId,sourceCriteriaVersion:source.criteria_version??null,recheckCriteriaVersion:candidate.criteria_version??null,comparisonPolicy:{version:'P618',phase:d.phaseCode,compatibility:'SAME_VERSION_ONLY',approvedCrossVersionPairs:[]},comparisons:p618CompareFindings(d.phaseCode,sf,cf,source.criteria_version,candidate.criteria_version),sourceFindingCount:sf.length,candidateFindingCount:cf.length};
 const evidencePayload={...comparisonPayload,comparisonPolicy:{...comparisonPayload.comparisonPolicy,version:'P619',fingerprintAlgorithm:'P619_CANONICAL_JSON_V1'}};
 const comparisonFingerprint=createHash('sha256').update(p619StableStringify({organisationId:org,...evidencePayload,sourceFingerprint,recheckFingerprint})).digest('hex');
 const existing=await pool.query(`SELECT id,phase_code,source_run_id,recheck_run_id,source_fingerprint,recheck_fingerprint,comparison_payload,compared_by,compared_at,comparison_fingerprint,policy_version,fingerprint_algorithm
  FROM p614_reconciliation_comparison_evidence WHERE organisation_id=$1 AND comparison_fingerprint=$2`,[org,comparisonFingerprint]);
 if(existing.rowCount)return res.status(200).json({data:existing.rows[0],status:'COMPARISON_EVIDENCE_REPLAY',idempotentReplay:true,findingStatusUnchanged:true});
 const saved=await pool.query(`INSERT INTO p614_reconciliation_comparison_evidence(organisation_id,phase_code,source_run_id,recheck_run_id,source_fingerprint,recheck_fingerprint,comparison_payload,compared_by,comparison_fingerprint,policy_version,fingerprint_algorithm)
  VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,'P619','P619_CANONICAL_JSON_V1')
  ON CONFLICT (organisation_id,comparison_fingerprint) WHERE comparison_fingerprint IS NOT NULL
  DO NOTHING
  RETURNING id,phase_code,source_run_id,recheck_run_id,source_fingerprint,recheck_fingerprint,comparison_payload,compared_by,compared_at,comparison_fingerprint,policy_version,fingerprint_algorithm`,
  [org,d.phaseCode,d.sourceRunId,d.recheckRunId,sourceFingerprint,recheckFingerprint,JSON.stringify({...evidencePayload,comparisonFingerprint}),actor,comparisonFingerprint]);
 if(saved.rowCount)return res.status(201).json({data:saved.rows[0],status:'COMPARISON_EVIDENCE_RECORDED',idempotentReplay:false,findingStatusUnchanged:true});
 const replay=await pool.query(`SELECT * FROM p614_reconciliation_comparison_evidence WHERE organisation_id=$1 AND comparison_fingerprint=$2`,[org,comparisonFingerprint]);
 return res.status(200).json({data:replay.rows[0],status:'COMPARISON_EVIDENCE_REPLAY',idempotentReplay:true,findingStatusUnchanged:true});
});
financeAutomationRouter.get('/finance/reconciliation/exceptions/comparison-evidence',requirePermission('finance:view'),async(req,res)=>{
 const limit=Number(req.query.limit??25),offset=Number(req.query.offset??0);
 if(!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(offset)||offset<0||offset>1000000)
  return res.status(400).json({error:{code:'INVALID_PAGINATION',message:'limit must be 1-100 and offset must be a non-negative integer up to 1000000.'}});
 const organisationId=req.auth!.organisationId;
 const [rows,total]=await Promise.all([
  pool.query(`SELECT id,phase_code,source_run_id,recheck_run_id,source_fingerprint,recheck_fingerprint,comparison_payload,compared_by,compared_at,comparison_fingerprint,policy_version,fingerprint_algorithm
   FROM p614_reconciliation_comparison_evidence WHERE organisation_id=$1 ORDER BY compared_at DESC,id DESC LIMIT $2 OFFSET $3`,[organisationId,limit,offset]),
  pool.query(`SELECT COUNT(*)::int AS total FROM p614_reconciliation_comparison_evidence WHERE organisation_id=$1`,[organisationId])
 ]);
 return res.json({data:rows.rows,meta:{limit,offset,total:total.rows[0]?.total??0,hasMore:offset+rows.rowCount<(total.rows[0]?.total??0)}});
});
// P619: independently replay the comparison from immutable source runs and verify all stored fingerprints.
financeAutomationRouter.get('/finance/reconciliation/exceptions/comparison-evidence/:evidenceId/verify',requirePermission('finance:view'),async(req,res)=>{
 const evidence=await pool.query(`SELECT * FROM p614_reconciliation_comparison_evidence WHERE organisation_id=$1 AND id=$2`,
  [req.auth!.organisationId,req.params.evidenceId]);
 if(!evidence.rowCount)return res.status(404).json({error:{code:'COMPARISON_EVIDENCE_NOT_FOUND'}});
 const e=evidence.rows[0];
 if(e.policy_version!=='P619'||e.fingerprint_algorithm!=='P619_CANONICAL_JSON_V1'||!e.comparison_fingerprint)
  return res.json({data:{evidenceId:e.id,integrityStatus:'LEGACY_UNVERSIONED',verified:false,limitations:['Evidence predates P619 policy and canonical fingerprint metadata; it is retained but cannot be verified under the P619 replay contract.']}});
 const sourceTable=p612FindingSources[e.phase_code]?.table;
 if(!sourceTable)return res.json({data:{evidenceId:e.id,integrityStatus:'INVALID_PHASE',verified:false}});
 const runs=await pool.query(`SELECT id,findings,created_at,criteria_version FROM ${sourceTable} WHERE organisation_id=$1 AND id=ANY($2::uuid[])`,
  [req.auth!.organisationId,[e.source_run_id,e.recheck_run_id]]);
 if(runs.rowCount!==2)return res.json({data:{evidenceId:e.id,integrityStatus:'SOURCE_RUN_MISSING',verified:false}});
 const source=runs.rows.find((x:any)=>x.id===e.source_run_id),candidate=runs.rows.find((x:any)=>x.id===e.recheck_run_id);
 const sf=Array.isArray(source.findings)?source.findings:[],cf=Array.isArray(candidate.findings)?candidate.findings:[];
 const sourceFingerprint=createHash('sha256').update(JSON.stringify(sf)).digest('hex');
 const recheckFingerprint=createHash('sha256').update(JSON.stringify(cf)).digest('hex');
 const expectedPayload={phaseCode:e.phase_code,sourceRunId:e.source_run_id,recheckRunId:e.recheck_run_id,
  sourceCriteriaVersion:source.criteria_version??null,recheckCriteriaVersion:candidate.criteria_version??null,
  comparisonPolicy:{version:'P619',phase:e.phase_code,compatibility:'SAME_VERSION_ONLY',approvedCrossVersionPairs:[],fingerprintAlgorithm:'P619_CANONICAL_JSON_V1'},
  comparisons:p618CompareFindings(e.phase_code,sf,cf,source.criteria_version,candidate.criteria_version),
  sourceFindingCount:sf.length,candidateFindingCount:cf.length};
 const storedPayload={...e.comparison_payload};
 delete storedPayload.comparisonFingerprint;
 const payloadMatches=p619StableStringify(storedPayload)===p619StableStringify(expectedPayload);
 const sourceMatches=sourceFingerprint===e.source_fingerprint,recheckMatches=recheckFingerprint===e.recheck_fingerprint;
 const calculated=createHash('sha256').update(p619StableStringify({organisationId:req.auth!.organisationId,...expectedPayload,sourceFingerprint,recheckFingerprint})).digest('hex');
 const comparisonMatches=calculated===e.comparison_fingerprint;
 const verified=payloadMatches&&sourceMatches&&recheckMatches&&comparisonMatches;
 return res.json({data:{evidenceId:e.id,integrityStatus:verified?'VERIFIED':'INTEGRITY_MISMATCH',verified,
  checks:{payloadMatches,sourceFingerprintMatches:sourceMatches,recheckFingerprintMatches:recheckMatches,comparisonFingerprintMatches:comparisonMatches},
  policyVersion:e.policy_version,fingerprintAlgorithm:e.fingerprint_algorithm}});
});

// P613: request and independently review a recheck against a newer immutable run.
// RECHECKED_CLEAR is an attestation, not an automatic resolution or ledger mutation.
const p613RecheckRequestSchema=z.object({phaseCode:z.enum(['P603','P604','P605','P606','P607','P608']),
 sourceRunId:uuid,sourceFindingIndex:z.number().int().min(0),recheckRunId:uuid,
 requesterNote:z.string().trim().min(10).max(2000)});
const p613ReviewSchema=z.object({decision:z.enum(['RECHECKED_CLEAR','REMAINS_OPEN','CANCELLED']),
 reviewReason:z.string().trim().min(10).max(2000)});
financeAutomationRouter.post('/finance/reconciliation/exceptions/recheck-requests',requirePermission('finance:manage'),async(req,res)=>{
 const parsed=p613RecheckRequestSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_RECHECK_REQUEST',details:parsed.error.flatten()}});
 const d=parsed.data,org=req.auth!.organisationId!,actor=req.auth!.userId!;
 const source=await p612LoadFinding(org,d.phaseCode,d.sourceRunId,d.sourceFindingIndex);
 if(!source)return res.status(404).json({error:{code:'SOURCE_RECONCILIATION_RUN_NOT_FOUND'}});
 if((source as any).missingFinding)return res.status(404).json({error:{code:'SOURCE_RECONCILIATION_FINDING_NOT_FOUND'}});
 const table=p612FindingSources[d.phaseCode].table;
 const candidate=await pool.query(`SELECT id,findings,created_at FROM ${table} WHERE organisation_id=$1 AND id=$2`,[org,d.recheckRunId]);
 if(!candidate.rowCount)return res.status(404).json({error:{code:'RECHECK_RECONCILIATION_RUN_NOT_FOUND'}});
 if(d.recheckRunId===d.sourceRunId||new Date(candidate.rows[0].created_at).getTime()<=new Date((source as any).run.created_at).getTime())
  return res.status(409).json({error:{code:'RECHECK_RUN_MUST_BE_NEWER'}});
 const findings=Array.isArray(candidate.rows[0].findings)?candidate.rows[0].findings:[];
 const findingsFingerprint=createHash('sha256').update(JSON.stringify(findings)).digest('hex');
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  const saved=await c.query(`INSERT INTO p613_recheck_requests(organisation_id,phase_code,source_run_id,source_finding_index,source_finding_fingerprint,recheck_run_id,recheck_run_created_at,recheck_findings_fingerprint,requester_note,requested_by)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,[org,d.phaseCode,d.sourceRunId,d.sourceFindingIndex,(source as any).findingFingerprint,d.recheckRunId,candidate.rows[0].created_at,findingsFingerprint,d.requesterNote,actor]);
  await c.query(`INSERT INTO p613_recheck_events(organisation_id,request_id,action,actor_id,reason,event_payload) VALUES($1,$2,'REQUESTED',$3,$4,$5::jsonb)`,[org,saved.rows[0].id,actor,d.requesterNote,JSON.stringify({phaseCode:d.phaseCode,sourceRunId:d.sourceRunId,sourceFindingIndex:d.sourceFindingIndex,recheckRunId:d.recheckRunId,sourceFindingFingerprint:(source as any).findingFingerprint,recheckFindingsFingerprint:findingsFingerprint})]);
  await c.query('COMMIT');return res.status(201).json({data:saved.rows[0],note:'Recheck queued for independent review. No finding is automatically resolved.'});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
financeAutomationRouter.get('/finance/reconciliation/exceptions/recheck-requests',requirePermission('finance:view'),async(req,res)=>{
 const status=z.enum(['PENDING_REVIEW','RECHECKED_CLEAR','REMAINS_OPEN','CANCELLED']).optional().safeParse(req.query.status);
 if(!status.success)return res.status(400).json({error:{code:'INVALID_RECHECK_STATUS'}});
 const r=await pool.query(`SELECT * FROM p613_recheck_requests WHERE organisation_id=$1 AND ($2::text IS NULL OR status=$2) ORDER BY created_at DESC LIMIT 200`,[req.auth!.organisationId,status.data??null]);
 return res.json({data:r.rows});
});
financeAutomationRouter.get('/finance/reconciliation/exceptions/recheck-requests/:requestId/events',requirePermission('finance:view'),async(req,res)=>{
 const r=await pool.query(`SELECT e.* FROM p613_recheck_events e JOIN p613_recheck_requests q ON q.id=e.request_id AND q.organisation_id=e.organisation_id WHERE e.organisation_id=$1 AND q.id=$2 ORDER BY e.created_at,e.id`,[req.auth!.organisationId,req.params.requestId]);
 return res.json({data:r.rows});
});
financeAutomationRouter.post('/finance/reconciliation/exceptions/recheck-requests/:requestId/review',requirePermission('finance:period:close'),async(req,res)=>{
 const parsed=p613ReviewSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{code:'INVALID_RECHECK_REVIEW',details:parsed.error.flatten()}});
 const org=req.auth!.organisationId!,actor=req.auth!.userId!,d=parsed.data,c=await pool.connect();
 try{
  await c.query('BEGIN');
  const q=await c.query('SELECT * FROM p613_recheck_requests WHERE organisation_id=$1 AND id=$2 FOR UPDATE',[org,req.params.requestId]);
  if(!q.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:{code:'RECHECK_REQUEST_NOT_FOUND'}});}
  const request=q.rows[0];
  if(request.status!=='PENDING_REVIEW'){await c.query('ROLLBACK');return res.status(409).json({error:{code:'RECHECK_REQUEST_ALREADY_REVIEWED'}});}
  if(request.requested_by===actor){await c.query('ROLLBACK');return res.status(403).json({error:{code:'MAKER_CHECKER_SEPARATION_REQUIRED'}});}
  // Revalidate that both immutable source snapshots still match the hashes recorded at request time.
  const source=await p612LoadFinding(org,request.phase_code,request.source_run_id,request.source_finding_index);
  const table=p612FindingSources[request.phase_code].table;
  const candidate=await c.query(`SELECT findings,created_at FROM ${table} WHERE organisation_id=$1 AND id=$2`,[org,request.recheck_run_id]);
  if(!source|| (source as any).missingFinding||!candidate.rowCount || (source as any).findingFingerprint!==request.source_finding_fingerprint ||
    createHash('sha256').update(JSON.stringify(Array.isArray(candidate.rows[0].findings)?candidate.rows[0].findings:[])).digest('hex')!==request.recheck_findings_fingerprint ||
    new Date(candidate.rows[0].created_at).getTime()!==new Date(request.recheck_run_created_at).getTime()){
   await c.query('ROLLBACK');return res.status(409).json({error:{code:'RECHECK_SOURCE_SNAPSHOT_CHANGED'}});
  }
  const updated=await c.query(`UPDATE p613_recheck_requests SET status=$1,reviewed_by=$2,reviewed_at=now(),review_reason=$3 WHERE organisation_id=$4 AND id=$5 RETURNING *`,[d.decision,actor,new Date().toISOString()+' '+d.reviewReason,org,request.id]);
  await c.query(`INSERT INTO p613_recheck_events(organisation_id,request_id,action,actor_id,reason,event_payload) VALUES($1,$2,$3,$4,$5,$6::jsonb)`,[org,request.id,d.decision,actor,d.reviewReason,JSON.stringify({sourceFindingFingerprint:request.source_finding_fingerprint,recheckFindingsFingerprint:request.recheck_findings_fingerprint,attestationOnly:d.decision==='RECHECKED_CLEAR'})]);
  await c.query('COMMIT');return res.json({data:updated.rows[0],findingStatus:'UNCHANGED',accountingMutation:false,
   note:d.decision==='RECHECKED_CLEAR'?'Independent reviewer attested the recheck as clear. This is not an automatic resolution or a ledger posting.':'Finding remains open; source run and finding are unchanged.'});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
