import { describe, expect, it } from 'vitest';
import { canRedeemPoints, consumerDiscoveryAllowed, hasCurrentConsent } from './p639CustomerExperiencePolicy.js';
describe('P639 customer experience policy',()=>{
 it('uses the latest purpose-specific consent and respects withdrawal',()=>{expect(hasCurrentConsent([{purpose:'MARKETING',granted:true,captured_at:'2026-01-01T00:00:00Z'},{purpose:'MARKETING',granted:false,captured_at:'2026-02-01T00:00:00Z'}],'MARKETING')).toBe(false);});
 it('requires both global feature flag and recorded legal approval for discovery',()=>{expect(consumerDiscoveryAllowed({featureFlag:false,discoveryEnabled:true,legalReference:'LEGAL-1',jurisdictionApproval:true})).toBe(false);expect(consumerDiscoveryAllowed({featureFlag:true,discoveryEnabled:true,legalReference:'LEGAL-1',jurisdictionApproval:true})).toBe(true);});
 it('rejects invalid or excessive loyalty redemption',()=>{expect(canRedeemPoints(100,50)).toBe(true);expect(canRedeemPoints(10,11)).toBe(false);expect(canRedeemPoints(10,0)).toBe(false);});
});
