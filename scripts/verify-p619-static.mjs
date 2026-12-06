import assert from 'node:assert/strict';
import fs from 'node:fs';
const route=fs.readFileSync('apps/api/src/routes/financeAutomation.ts','utf8');
const migration=fs.readFileSync('apps/api/src/db/289_p619_comparison_evidence_replay_integrity.sql','utf8');
for(const text of ['p619StableStringify','policy_version,fingerprint_algorithm','comparison-evidence/:evidenceId/verify','LEGACY_UNVERSIONED','INTEGRITY_MISMATCH','ON CONFLICT (organisation_id,comparison_fingerprint)','sourceFingerprintMatches','recheckFingerprintMatches','comparisonFingerprintMatches']) assert.ok(route.includes(text),text);
assert.ok(migration.includes('uq_p614_comparison_org_fingerprint'));
assert.ok(migration.includes('P619_CANONICAL_JSON_V1'));
console.log('P619 static integration checks 11/11 passed');
