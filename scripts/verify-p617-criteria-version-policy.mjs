import assert from 'node:assert/strict';
import fs from 'node:fs';
import { p617CompareFindings } from '../apps/api/src/services/reconciliationFindingComparator.mjs';
const fixture=JSON.parse(fs.readFileSync('tests/fixtures/reconciliation/p617-criteria-version-fixtures.json','utf8'));
const finding={kind:'JOURNAL',id:'journal-17',amount:125};
let passed=0;
for(const c of fixture.cases){
 const result=p617CompareFindings('P603',[finding],[{...finding}],c.source,c.candidate);
 assert.equal(result[0].status,c.expected,`${c.name}: status`);
 if(c.expected==='NON_COMPARABLE') assert.ok(result[0].reason.includes('Criteria version'));
 passed++;
 console.log(`PASS ${c.name}`);
}
const multi=p617CompareFindings('P603',[finding,{kind:'JOURNAL',id:'journal-18'}],[finding],'v1','v2');
assert.equal(multi.length,2); assert.ok(multi.every(x=>x.status==='NON_COMPARABLE')); passed++;
const same=p617CompareFindings('P603',[finding],[{...finding,amount:999}],'2026.1','2026.1');
assert.equal(same[0].status,'PRESENT_IN_NEW_RUN'); assert.equal(same[0].criteriaVersion,'2026.1'); passed++;
console.log(`${passed} P617 criteria policy checks passed`);
