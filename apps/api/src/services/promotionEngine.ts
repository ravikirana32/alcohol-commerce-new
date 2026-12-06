export type PromotionRule = {
  code: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  maxDiscountMinor?: number | null;
  minSubtotalMinor: number;
  eligibleProductIds?: string[];
  eligibleCategoryIds?: string[];
  channel?: 'RETAIL' | 'BAR_BOTTLE' | 'BAR_PACKAGED' | 'BAR_PEG' | 'ALL';
  startsAt: Date;
  endsAt: Date;
  daysOfWeek?: number[] | null;
  timezone?: string;
  maxRedemptions?: number | null;
  redemptionCount?: number;
  status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
};
export type PromotionLine = { productId: string; categoryId?: string | null; quantity: number; unitPriceMinor: number };
export function calculatePromotion(rule: PromotionRule, lines: PromotionLine[], now = new Date(), channel: PromotionRule['channel'] = 'RETAIL') {
  if (rule.status !== 'ACTIVE') throw new Error('Promotion is not active');
  if (!Number.isSafeInteger(rule.minSubtotalMinor) || rule.minSubtotalMinor < 0) throw new Error('Promotion minimum subtotal is invalid');
  if (rule.maxDiscountMinor != null && (!Number.isSafeInteger(rule.maxDiscountMinor) || rule.maxDiscountMinor < 0)) throw new Error('Promotion maximum discount is invalid');
  if (rule.maxRedemptions != null && (!Number.isSafeInteger(rule.maxRedemptions) || rule.maxRedemptions <= 0 || !Number.isSafeInteger(rule.redemptionCount ?? 0) || (rule.redemptionCount ?? 0) < 0)) throw new Error('Promotion redemption limit is invalid');
  if (!(rule.startsAt instanceof Date) || !(rule.endsAt instanceof Date) || !Number.isFinite(rule.startsAt.getTime()) || !Number.isFinite(rule.endsAt.getTime()) || rule.endsAt <= rule.startsAt) throw new Error('Promotion schedule is invalid');
  if (now < rule.startsAt || now >= rule.endsAt) throw new Error('Promotion is outside its active schedule');
  if (rule.daysOfWeek?.length) {
    if (rule.daysOfWeek.some(day => !Number.isInteger(day) || day < 0 || day > 6) || new Set(rule.daysOfWeek).size !== rule.daysOfWeek.length) throw new Error('Promotion weekdays are invalid');
    let weekday: string;
    try { weekday = new Intl.DateTimeFormat('en-US', { timeZone: rule.timezone ?? 'Asia/Kolkata', weekday: 'short' }).format(now); }
    catch { throw new Error('Promotion timezone is invalid'); }
    const weekdayIndex = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(weekday);
    if (weekdayIndex < 0 || !rule.daysOfWeek.includes(weekdayIndex)) throw new Error('Promotion is not active today');
  }
  if (rule.maxRedemptions != null && (rule.redemptionCount ?? 0) >= rule.maxRedemptions) throw new Error('Promotion redemption limit reached');
  if (!lines.length || lines.some(line => !line.productId || !Number.isSafeInteger(line.quantity) || line.quantity <= 0 || !Number.isSafeInteger(line.unitPriceMinor) || line.unitPriceMinor < 0)) throw new Error('Promotion lines are invalid');
  if (rule.channel && rule.channel !== 'ALL' && rule.channel !== channel) throw new Error('Promotion is not valid for this sales channel');
  const hasProductScope = Boolean(rule.eligibleProductIds?.length);
  const hasCategoryScope = Boolean(rule.eligibleCategoryIds?.length);
  const eligible = lines.filter(line => (!hasProductScope && !hasCategoryScope) || (hasProductScope && rule.eligibleProductIds!.includes(line.productId)) || (hasCategoryScope && line.categoryId != null && rule.eligibleCategoryIds!.includes(line.categoryId)));
  const eligibleSubtotalMinor = eligible.reduce((sum, line) => sum + line.quantity * line.unitPriceMinor, 0);
  if (!Number.isSafeInteger(eligibleSubtotalMinor)) throw new Error('Promotion subtotal exceeds supported precision');
  const subtotalMinor = lines.reduce((sum, line) => sum + line.quantity * line.unitPriceMinor, 0);
  if (!Number.isSafeInteger(subtotalMinor)) throw new Error('Subtotal exceeds supported precision');
  if (eligibleSubtotalMinor < rule.minSubtotalMinor) throw new Error('Minimum eligible subtotal not met');
  if (!Number.isSafeInteger(rule.discountValue) || rule.discountValue <= 0) throw new Error('Promotion discount value must be a positive integer');
  if (rule.discountType !== 'PERCENT' && rule.discountType !== 'FIXED') throw new Error('Promotion discount type is invalid');
  let discountMinor = rule.discountType === 'PERCENT' ? Math.floor(eligibleSubtotalMinor * rule.discountValue / 10000) : Math.min(eligibleSubtotalMinor, Math.round(rule.discountValue));
  if (rule.discountType === 'PERCENT' && (!Number.isSafeInteger(rule.discountValue) || rule.discountValue > 10000)) throw new Error('Percentage discount must be between 1 and 10000 basis points');
  if (rule.maxDiscountMinor != null) discountMinor = Math.min(discountMinor, rule.maxDiscountMinor);
  discountMinor = Math.min(discountMinor, eligibleSubtotalMinor, subtotalMinor);
  return { code: rule.code, subtotalMinor, eligibleSubtotalMinor, discountMinor, payableMinor: subtotalMinor - discountMinor, eligibleLineCount: eligible.length };
}
