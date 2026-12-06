import fs from 'node:fs';
import assert from 'node:assert/strict';
import { p614CompareFindings } from '../apps/api/src/services/reconciliationFindingComparator.mjs';
const fixtures=JSON.parse(fs.readFileSync('tests/fixtures/reconciliation/p616-finding-identity-fixtures.json','utf8'));
let passed=0;
function check(name,fn){try{fn();console.log(`PASS ${name}`);passed++;}catch(e){console.error(`FAIL ${name}: ${e.message}`);process.exitCode=1;}}
for(const [phase,data] of Object.entries(fixtures.phases)){
 check(`${phase} valid identity matches`,()=>assert.equal(p614CompareFindings(phase,[data.valid],[{...data.valid}])[0].status,'PRESENT_IN_NEW_RUN'));
 check(`${phase} missing required identity is non-comparable`,()=>assert.equal(p614CompareFindings(phase,[data.missing],[data.valid])[0].status,'NON_COMPARABLE'));
 check(`${phase} non-identity field changes do not change identity`,()=>assert.equal(p614CompareFindings(phase,[data.valid],[{...data.valid,amount:999,variance:999,quantity:999,difference:999,tax:999}])[0].status,'PRESENT_IN_NEW_RUN'));
 check(`${phase} missing candidate finding is absent`,()=>assert.equal(p614CompareFindings(phase,[data.valid],[])[0].status,'NOT_PRESENT_IN_NEW_RUN'));
 check(`${phase} reordered candidate findings match by identity`,()=>{const other={...data.valid}; for(const k of Object.keys(other))other[k]=`${other[k]}-other`; const r=p614CompareFindings(phase,[data.valid],[other,data.valid]);assert.equal(r[0].status,'PRESENT_IN_NEW_RUN');assert.equal(r[0].candidateIndex,1);});
 check(`${phase} duplicate source identity is ambiguous`,()=>assert.equal(p614CompareFindings(phase,[data.valid,{...data.valid}],[data.valid])[0].status,'AMBIGUOUS'));
 check(`${phase} duplicate candidate identity is ambiguous`,()=>assert.equal(p614CompareFindings(phase,[data.valid],[data.valid,{...data.valid}])[0].status,'AMBIGUOUS'));
}
check('empty identity value is non-comparable',()=>assert.equal(p614CompareFindings('P604',[{batchId:''}],[])[0].status,'NON_COMPARABLE'));
check('unknown phase is non-comparable',()=>assert.equal(p614CompareFindings('P699',[{id:'x'}],[])[0].status,'NON_COMPARABLE'));
check('fixture contract lists all required edge cases',()=>assert.deepEqual(new Set(fixtures.cases),new Set(['same_identity','reordered_candidate','changed_non_identity_fields','missing_candidate','duplicate_source_identity','duplicate_candidate_identity','missing_required_identity','empty_identity_value','unknown_phase'])));
console.log(`${passed} P616 fixture checks passed`);
if(process.exitCode)process.exit(1);
