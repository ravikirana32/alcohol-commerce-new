// Source-specific stable identity and conservative cross-run comparison.
// No array-index or fuzzy matching is used.
const identityFields={
 P603:['kind','id'], P604:['batchId'], P605:['code','productId','accountId'],
 P606:['code','sourceId'], P607:['code','invoiceId'], P608:['code','shiftId','statementLineId']
};
function stableIdentity(phaseCode,finding){
 const fields=identityFields[phaseCode]??[];
 if(!finding||typeof finding!=='object'||Array.isArray(finding))return null;
 const required=phaseCode==='P603'?['kind','id']:
  phaseCode==='P604'?['batchId']:
  phaseCode==='P605'?['code',finding.productId!==undefined?'productId':'accountId']:
  phaseCode==='P606'?['code','sourceId']:
  phaseCode==='P607'?['code','invoiceId']:
  ['code',finding.shiftId!==undefined?'shiftId':'statementLineId'];
 if(required.some(k=>finding[k]===undefined||finding[k]===null||String(finding[k]).length===0))return null;
 return JSON.stringify(required.map(k=>[k,String(finding[k])]));
}
export function p614CompareFindings(phaseCode,source,candidate){
 const index=new Map(),sourceIndex=new Map();
 candidate.forEach((f,i)=>{const key=stableIdentity(phaseCode,f);if(key){const a=index.get(key)??[];a.push(i);index.set(key,a);}});
 source.forEach((f,i)=>{const key=stableIdentity(phaseCode,f);if(key){const a=sourceIndex.get(key)??[];a.push(i);sourceIndex.set(key,a);}});
 return source.map((f,i)=>{const key=stableIdentity(phaseCode,f);if(!key)return {sourceIndex:i,status:'NON_COMPARABLE',reason:'Required source-specific identity fields are absent'};
  const sourceMatches=sourceIndex.get(key)??[],matches=index.get(key)??[];
  if(sourceMatches.length>1)return {sourceIndex:i,status:'AMBIGUOUS',reason:'Duplicate stable identity in source run',sourceIndexes:sourceMatches,candidateIndexes:matches,identity:key};
  if(matches.length===0)return {sourceIndex:i,status:'NOT_PRESENT_IN_NEW_RUN',identity:key};
  if(matches.length>1)return {sourceIndex:i,status:'AMBIGUOUS',candidateIndexes:matches,identity:key};
  return {sourceIndex:i,status:'PRESENT_IN_NEW_RUN',candidateIndex:matches[0],identity:key};
 });
}

// P617: criteria-version-aware comparison. Cross-version comparison is deliberately
// non-comparable until Finance approves an explicit compatibility policy.
export function p617CompareFindings(phaseCode,source,candidate,sourceCriteriaVersion,candidateCriteriaVersion){
 const sourceVersion=sourceCriteriaVersion===undefined||sourceCriteriaVersion===null?'':String(sourceCriteriaVersion).trim();
 const candidateVersion=candidateCriteriaVersion===undefined||candidateCriteriaVersion===null?'':String(candidateCriteriaVersion).trim();
 if(!sourceVersion||!candidateVersion||sourceVersion!==candidateVersion){
  return source.map((finding,sourceIndex)=>({sourceIndex,status:'NON_COMPARABLE',reason:!sourceVersion||!candidateVersion?'Criteria version is missing; comparison policy cannot be established':'Criteria versions differ; Finance-approved compatibility policy is required',sourceCriteriaVersion:sourceVersion||null,candidateCriteriaVersion:candidateVersion||null}));
 }
 return p614CompareFindings(phaseCode,source,candidate).map(result=>({...result,criteriaVersion:sourceVersion}));
}


// P618: version compatibility is explicitly allowlisted per source phase.
// No cross-version pairs are approved; same-version comparison continues to
// use the conservative P614 identity contract.
export const p618CriteriaCompatibility = Object.freeze({
 P603:{policy:'SAME_VERSION_ONLY',approvedCrossVersionPairs:[]},
 P604:{policy:'SAME_VERSION_ONLY',approvedCrossVersionPairs:[]},
 P605:{policy:'SAME_VERSION_ONLY',approvedCrossVersionPairs:[]},
 P606:{policy:'SAME_VERSION_ONLY',approvedCrossVersionPairs:[]},
 P607:{policy:'SAME_VERSION_ONLY',approvedCrossVersionPairs:[]},
 P608:{policy:'SAME_VERSION_ONLY',approvedCrossVersionPairs:[]}
});
export function p618CompareFindings(phaseCode,source,candidate,sourceCriteriaVersion,candidateCriteriaVersion){
 const policy=p618CriteriaCompatibility[phaseCode];
 if(!policy){
  return (Array.isArray(source)?source:[]).map((finding,sourceIndex)=>({
   sourceIndex,status:'NON_COMPARABLE',reason:'Unknown reconciliation phase; no compatibility policy exists'
  }));
 }
 const results=p617CompareFindings(phaseCode,source,candidate,sourceCriteriaVersion,candidateCriteriaVersion);
 return results.map(result=>({...result,comparisonPolicy:'P618',criteriaCompatibility:policy.policy}));
}


// P619 canonical JSON encoding is used for durable evidence fingerprints.
// Object keys are sorted recursively; array order remains significant.
export function p619StableStringify(value){
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(p619StableStringify).join(',')+']';
 return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+p619StableStringify(value[k])).join(',')+'}';
}
