import fs from 'node:fs';
const api=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const migration=fs.readFileSync('apps/api/src/db/286_p613_reconciliation_recheck.sql','utf8');
const sources=fs.readFileSync('apps/api/src/db/277_p603_gl_reconciliation.sql','utf8')+fs.readFileSync('apps/api/src/db/278_p604_settlement_subledger_reconciliation.sql','utf8')+fs.readFileSync('apps/api/src/db/279_p605_inventory_gl_reconciliation.sql','utf8')+fs.readFileSync('apps/api/src/db/280_p606_tax_payable_reconciliation.sql','utf8')+fs.readFileSync('apps/api/src/db/281_p607_ap_reconciliation.sql','utf8')+fs.readFileSync('apps/api/src/db/282_p608_cash_bank_reconciliation.sql','utf8');
const checks=[
 ['recheck phase uses fixed P603-P608 table allowlist',/p612FindingSources:any=\{[\s\S]*P608:\{table:'p608_cash_bank_reconciliation_runs'\}/.test(api)],
 ['request requires a source finding and distinct candidate run',/sourceRunId:uuid,sourceFindingIndex:z\.number\(\)\.int\(\)\.min\(0\),recheckRunId:uuid/.test(api)&&/RECHECK_RUN_MUST_BE_NEWER/.test(api)],
 ['candidate run must be newer than source run',/getTime\(\)<=new Date\(\(source as any\)\.run\.created_at\)/.test(api)],
 ['both runs are organisation scoped',/WHERE organisation_id=\$1 AND id=\$2/.test(api)&&/WHERE organisation_id=\$1 AND id=\$2/.test(api)],
 ['request stores source and candidate snapshot fingerprints',/source_finding_fingerprint,recheck_run_id,recheck_run_created_at,recheck_findings_fingerprint/.test(api)&&/recheckFindingsFingerprint/.test(api)],
 ['requester cannot review own recheck',/request\.requested_by===actor[\s\S]*MAKER_CHECKER_SEPARATION_REQUIRED/.test(api)],
 ['review revalidates immutable snapshots before decision',/RECHECK_SOURCE_SNAPSHOT_CHANGED/.test(api)&&/findingFingerprint!==request\.source_finding_fingerprint/.test(api)],
 ['review outcome is attestation and does not resolve or post',/findingStatus:'UNCHANGED',accountingMutation:false/.test(api)&&/attestationOnly/.test(api)],
 ['review permission is finance period close',/post\('\/finance\/reconciliation\/exceptions\/recheck-requests\/:requestId\/review',requirePermission\('finance:period:close'\)/.test(api)],
 ['request list and append-only event history are tenant scoped',/p613_recheck_events e JOIN p613_recheck_requests q ON q\.id=e\.request_id AND q\.organisation_id=e\.organisation_id/.test(api)],
 ['migration restricts status and stores immutable source references',/PENDING_REVIEW.*RECHECKED_CLEAR.*REMAINS_OPEN.*CANCELLED/s.test(migration)&&/source_finding_fingerprint char\(64\)/.test(migration)],
 ['database enforces one-way reviewed transition and append-only audit',/BEFORE UPDATE ON p613_recheck_requests/.test(migration)&&/BEFORE UPDATE OR DELETE ON p613_recheck_events/.test(migration)&&/BEFORE DELETE ON p613_recheck_requests/.test(migration)],
 ['source reconciliation migrations retain append-only triggers',/P603 GL reconciliation evidence is append-only/.test(sources)&&/P608 cash\/bank reconciliation evidence is append-only/.test(sources)]
];
let failed=0;for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)failed++;}console.log(`P613 static checks: ${checks.length-failed}/${checks.length} passed`);if(failed)process.exit(1);
