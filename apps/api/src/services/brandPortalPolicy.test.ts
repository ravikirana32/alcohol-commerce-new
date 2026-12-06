import { describe, expect, it } from 'vitest';
import { assertBrandCampaignTransition, validateBrandClaim } from './brandPortalPolicy.js';
describe('P637 brand portal policy', () => {
  it('requires a legal reference before approval and activation', () => {
    expect(() => assertBrandCampaignTransition('SUBMITTED','APPROVED')).toThrow(/Legal approval/);
    expect(() => assertBrandCampaignTransition('SUBMITTED','APPROVED','LEGAL-2026-01')).not.toThrow();
    expect(() => assertBrandCampaignTransition('APPROVED','ACTIVE')).toThrow(/Legal approval/);
    expect(() => assertBrandCampaignTransition('APPROVED','ACTIVE','LEGAL-2026-01')).not.toThrow();
  });
  it('rejects invalid lifecycle transitions', () => expect(() => assertBrandCampaignTransition('DRAFT','ACTIVE','LEGAL-1')).toThrow(/Invalid/));
  it('requires a valid claim reference and evidence', () => {
    expect(() => validateBrandClaim({requestedBenefit:10,evidence:['https://evidence.example/file'],claimReference:'CLAIM-1'})).not.toThrow();
    expect(() => validateBrandClaim({requestedBenefit:-1,evidence:['https://evidence.example/file'],claimReference:'CLAIM-1'})).toThrow();
    expect(() => validateBrandClaim({requestedBenefit:10,evidence:['file:///etc/passwd'],claimReference:'CLAIM-1'})).toThrow();
  });
});
