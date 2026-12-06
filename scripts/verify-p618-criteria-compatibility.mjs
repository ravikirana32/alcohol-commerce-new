import assert from 'node:assert/strict';
import fs from 'node:fs';
import {p618CompareFindings,p618CriteriaCompatibility} from '../apps/api/src/services/reconciliationFindingComparator.mjs';
const fixture=JSON.parse(fs.readFileSync('tests/fixtures/reconciliation/p618-source-finding-profiles.json','utf8'));
let checks=0;
for(const [phase,profile] of Object.entries(fixture.phases)){
 assert.ok(p618CriteriaCompatibility[phase]); checks++;
 for(const finding of profile.comparable){
  const out=p618CompareFindings(phase,[finding],[{...finding}],'2026.1','2026.1');
  assert.equal(out[0].status,'PRESENT_IN_NEW_RUN',`${phase} comparable`);
  assert.equal(out[0].comparisonPolicy,'P618'); checks++;
 }
 for(const finding of profile.nonComparable){
  const out=p618CompareFindings(phase,[finding],[{...finding}],'2026.1','2026.1');
  assert.equal(out[0].status,'NON_COMPARABLE',`${phase} aggregate/no-identity`);
  checks++;
 }
 assert.deepEqual(p618CriteriaCompatibility[phase].approvedCrossVersionPairs,[]); checks++;
 const cross=p618CompareFindings(phase,[profile.comparable[0]??profile.nonComparable[0]],[profile.comparable[0]??profile.nonComparable[0]],'2026.1','2026.2');
 assert.equal(cross[0].status,'NON_COMPARABLE'); checks++;
}
for(const phase of Object.keys(fixture.phases)){
 const unknown=p618CompareFindings(phase,[{code:'x'}],[{code:'x'}],null,'2026.1');
 assert.equal(unknown[0].status,'NON_COMPARABLE'); checks++;
}
assert.equal(p618CompareFindings('P699',[{id:'x'}],[],'v1','v1')[0].status,'NON_COMPARABLE'); checks++;
console.log(`${checks} P618 source profile and compatibility checks passed`);
