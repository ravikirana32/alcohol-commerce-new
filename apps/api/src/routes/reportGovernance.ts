import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrgScope } from '../middleware/requireOrgScope.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { executeGovernedReport, governedReportCodes, reportEvidenceHash, reportTotals, type GovernedReportCode } from '../services/governedReportExecution.js';

export const reportGovernanceRouter = Router();
reportGovernanceRouter.use(authenticate, requireOrgScope);
const org = (req: any) => req.auth.organisationId as string;
const reportCode = z.enum(governedReportCodes);
const uuid = z.string().uuid();
const rangeSchema = z.object({ reportCode, from: z.string().date(), to: z.string().date(), outletId: uuid.optional() }).refine(v => v.to >= v.from, { message: 'to must be on or after from' });
const schedulePattern = /^([0-5]?\d|\*)\s+([01]?\d|2[0-3]|\*)\s+([1-9]|[12]\d|3[01]|\*)\s+([1-9]|1[0-2]|\*)\s+(\*|[0-6])$/;

async function verifyOutlet(organisationId: string, outletId?: string) {
  if (!outletId) return true;
  const r = await pool.query('SELECT 1 FROM outlets WHERE id=$1 AND organisation_id=$2', [outletId, organisationId]);
  return Boolean(r.rowCount);
}
async function runAndRecord(input: { organisationId: string; reportCode: GovernedReportCode; from: string; to: string; outletId?: string; requestedBy: string; savedReportId?: string }) {
  const result = await executeGovernedReport(pool, input.reportCode, input);
  const hash = reportEvidenceHash(input.reportCode, input.from, input.to, input.outletId, result.rows);
  const evidence = await pool.query(`INSERT INTO p581_report_execution_evidence(organisation_id,saved_report_id,report_code,period_from,period_to,requested_by,status,row_count,result_hash,totals)
    VALUES($1,$2,$3,$4,$5,$6,'SUCCEEDED',$7,$8,$9::jsonb) RETURNING id,executed_at,result_hash,row_count`,
    [input.organisationId, input.savedReportId ?? null, input.reportCode, input.from, input.to, input.requestedBy, result.rows.length, hash, JSON.stringify({ ...reportTotals(result.rows), basis: result.basis, outletId: input.outletId ?? null })]);
  return { run: evidence.rows[0], rows: result.rows, basis: result.basis, format: 'JSON', immutableEvidence: true };
}

reportGovernanceRouter.get('/reports/governance/saved', requirePermission('reports:governance:read'), async (req: any, res: any) => {
  const r = await pool.query(`SELECT id,name,report_code,definition,schedule_cron,timezone,status,created_at,updated_at FROM p581_saved_reports WHERE organisation_id=$1 AND status<>'ARCHIVED' ORDER BY name`, [org(req)]);
  res.json({ data: r.rows, scheduling: { enabled: false, note: 'Schedules are stored as configuration only; no background scheduler is active.' } });
});

reportGovernanceRouter.post('/reports/governance/saved', requirePermission('reports:governance:manage'), async (req: any, res: any) => {
  const p = z.object({ name: z.string().trim().min(2).max(120), reportCode, definition: z.record(z.unknown()).default({}), scheduleCron: z.string().max(80).optional(), timezone: z.string().min(1).max(80).default('Asia/Kolkata') }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.flatten() });
  if (p.data.scheduleCron && !schedulePattern.test(p.data.scheduleCron)) return res.status(400).json({ error: { code: 'INVALID_SCHEDULE' } });
  const d = p.data;
  const r = await pool.query(`INSERT INTO p581_saved_reports(organisation_id,name,report_code,definition,schedule_cron,timezone,created_by) VALUES($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT(organisation_id,name) DO UPDATE SET report_code=EXCLUDED.report_code,definition=EXCLUDED.definition,schedule_cron=EXCLUDED.schedule_cron,timezone=EXCLUDED.timezone,status='ACTIVE',updated_at=NOW() RETURNING *`,
    [org(req), d.name, d.reportCode, d.definition, d.scheduleCron ?? null, d.timezone, req.auth.userId]);
  res.status(201).json({ data: r.rows[0], schedulerEnabled: false });
});

reportGovernanceRouter.post('/reports/governance/saved/:id/status', requirePermission('reports:governance:manage'), async (req: any, res: any) => {
  if (!uuid.safeParse(req.params.id).success) return res.status(400).json({ error: { code: 'INVALID_ID' } });
  const p = z.object({ status: z.enum(['ACTIVE', 'PAUSED', 'ARCHIVED']) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.flatten() });
  const r = await pool.query(`UPDATE p581_saved_reports SET status=$1,updated_at=NOW() WHERE id=$2 AND organisation_id=$3 RETURNING id,status,updated_at`, [p.data.status, req.params.id, org(req)]);
  if (!r.rowCount) return res.status(404).json({ error: { code: 'REPORT_NOT_FOUND' } });
  res.json({ data: r.rows[0] });
});

reportGovernanceRouter.post('/reports/governance/run', requirePermission('reports:governance:read'), async (req: any, res: any) => {
  const p = rangeSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.flatten() });
  if (!(await verifyOutlet(org(req), p.data.outletId))) return res.status(404).json({ error: { code: 'OUTLET_NOT_FOUND' } });
  const data = await runAndRecord({ ...p.data, organisationId: org(req), requestedBy: req.auth.userId });
  res.json({ data });
});

reportGovernanceRouter.post('/reports/governance/saved/:id/run', requirePermission('reports:governance:read'), async (req: any, res: any) => {
  if (!uuid.safeParse(req.params.id).success) return res.status(400).json({ error: { code: 'INVALID_ID' } });
  const p = z.object({ from: z.string().date(), to: z.string().date(), outletId: uuid.optional() }).refine(v => v.to >= v.from).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.flatten() });
  const saved = await pool.query(`SELECT id,report_code,status,definition FROM p581_saved_reports WHERE id=$1 AND organisation_id=$2`, [req.params.id, org(req)]);
  if (!saved.rowCount) return res.status(404).json({ error: { code: 'REPORT_NOT_FOUND' } });
  if (saved.rows[0].status !== 'ACTIVE') return res.status(409).json({ error: { code: 'REPORT_NOT_ACTIVE' } });
  if (!(await verifyOutlet(org(req), p.data.outletId))) return res.status(404).json({ error: { code: 'OUTLET_NOT_FOUND' } });
  const data = await runAndRecord({ ...p.data, reportCode: saved.rows[0].report_code, organisationId: org(req), requestedBy: req.auth.userId, savedReportId: saved.rows[0].id });
  res.json({ data });
});

reportGovernanceRouter.get('/reports/governance/executions', requirePermission('reports:governance:read'), async (req: any, res: any) => {
  const r = await pool.query(`SELECT id,saved_report_id,report_code,period_from,period_to,status,row_count,totals,result_hash,error_code,executed_at FROM p581_report_execution_evidence WHERE organisation_id=$1 ORDER BY executed_at DESC LIMIT 100`, [org(req)]);
  res.json({ data: r.rows, immutableEvidence: true });
});

// Export evidence is generated from authoritative server-side report queries; client-supplied rows are rejected.
reportGovernanceRouter.post('/reports/governance/export-evidence', requirePermission('reports:governance:read'), async (req: any, res: any) => {
  const p = rangeSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.flatten() });
  if (!(await verifyOutlet(org(req), p.data.outletId))) return res.status(404).json({ error: { code: 'OUTLET_NOT_FOUND' } });
  const data = await runAndRecord({ ...p.data, organisationId: org(req), requestedBy: req.auth.userId });
  res.status(201).json({ data, warning: 'Evidence is generated from server-side source queries. It is not a statutory filing or accountant certification.' });
});
