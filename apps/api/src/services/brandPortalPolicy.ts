export type BrandCampaignStatus = 'DRAFT'|'SUBMITTED'|'APPROVED'|'ACTIVE'|'PAUSED'|'COMPLETED'|'REJECTED';
const allowed: Record<BrandCampaignStatus, BrandCampaignStatus[]> = {
  DRAFT: ['SUBMITTED'], SUBMITTED: ['APPROVED','REJECTED'], APPROVED: ['ACTIVE','PAUSED'],
  ACTIVE: ['PAUSED','COMPLETED'], PAUSED: ['ACTIVE','COMPLETED'], COMPLETED: [], REJECTED: []
};
export function assertBrandCampaignTransition(from: BrandCampaignStatus, to: BrandCampaignStatus, legalApprovalReference?: string): void {
  if (!allowed[from]?.includes(to)) throw new Error('Invalid brand campaign transition');
  if (to === 'APPROVED' && (!legalApprovalReference || legalApprovalReference.trim().length < 4))
    throw new Error('Legal approval reference required');
  if (to === 'ACTIVE' && !legalApprovalReference?.trim())
    throw new Error('Legal approval reference required before campaign activation');
}
export function validateBrandClaim(input: { requestedBenefit: number; evidence: string[]; claimReference: string }): void {
  if (!Number.isFinite(input.requestedBenefit) || input.requestedBenefit < 0) throw new Error('Invalid requested benefit');
  if (!input.claimReference.trim() || input.claimReference.trim().length > 80) throw new Error('Invalid claim reference');
  if (!Array.isArray(input.evidence) || input.evidence.length < 1 || input.evidence.length > 10) throw new Error('One to ten evidence references are required');
  for (const ref of input.evidence) {
    if (typeof ref !== 'string' || ref.length > 500 || !/^(https:\/\/|s3:\/\/|gs:\/\/)/i.test(ref)) throw new Error('Evidence reference must use an approved secure URI scheme');
  }
}
