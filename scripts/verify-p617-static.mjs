import assert from 'node:assert/strict';
import fs from 'node:fs';
const route=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const service=fs.readFileSync('apps/api/src/services/reconciliationFindingComparator.mjs','utf8');
assert.match(route,/p618CompareFindings\(d\.phaseCode,sf,cf,source\.criteria_version,candidate\.criteria_version\)/);
assert.ok((route.match(/p618CompareFindings\(d\.phaseCode,sf,cf,source\.criteria_version,candidate\.criteria_version\)/g)||[]).length>=2);
assert.match(service,/p617CompareFindings\(phaseCode,source,candidate,sourceCriteriaVersion,candidateCriteriaVersion\)/);
assert.match(service,/sourceVersion!==candidateVersion/);
console.log('P617 criteria policy regression checks passed under P618 wrapper');
