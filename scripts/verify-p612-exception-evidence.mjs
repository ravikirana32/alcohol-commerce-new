import fs from 'node:fs';
const api=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const migration=fs.readFileSync('apps/api/src/db/285_p612_exception_correction_evidence.sql','utf8');
const ui=fs.readFileSync('apps/web/src/components/PeriodCloseWorkspace.tsx','utf8');
const checks=[
 ['phase source map is a fixed P603-P608 allowlist',/p612FindingSources:any=\{[\s\S]*P608:\{table:'p608_cash_bank_reconciliation_runs'\}/.test(api)],
 ['finding lookup is tenant scoped',/WHERE organisation_id=\$1 AND id=\$2/.test(api)],
 ['finding index is validated',/findingIndex:z\.coerce\.number\(\)\.int\(\)\.min\(0\)/.test(api)],
 ['finding fingerprint uses canonical stored finding JSON',/createHash\('sha256'\)\.update\(JSON\.stringify\(finding\)\)/.test(api)],
 ['detail endpoint requires finance:view',/get\('\/finance\/reconciliation\/exceptions\/:phaseCode\/:runId\/:findingIndex',requirePermission\('finance:view'\)/.test(api)],
 ['evidence endpoint requires finance:manage',/post\('\/finance\/reconciliation\/exceptions\/evidence',requirePermission\('finance:manage'\)/.test(api)],
 ['evidence is linked to exact finding fingerprint',/finding_fingerprint,evidence_type/.test(api)&&/findingFingerprint/.test(api)],
 ['evidence payload has SHA-256 fingerprint',/evidenceFingerprint=createHash\('sha256'\)/.test(api)],
 ['migration constrains phase, evidence type and finding index',/phase_code varchar\(4\).*P603.*P608/s.test(migration)&&/finding_index integer NOT NULL CHECK\(finding_index>=0\)/.test(migration)],
 ['database rejects evidence update and delete',/BEFORE UPDATE OR DELETE ON p612_exception_correction_evidence/.test(migration)],
 ['UI provides finding drilldown and evidence form',/Exception drill-down and correction evidence/.test(ui)&&/Record evidence/.test(ui)],
 ['UI explicitly preserves finding status',/findingStatusUnchanged:true/.test(api)&&/finding remains unchanged/.test(ui)]
];
let failed=0;for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)failed++;}
console.log(`P612 static checks: ${checks.length-failed}/${checks.length} passed`);if(failed)process.exit(1);
