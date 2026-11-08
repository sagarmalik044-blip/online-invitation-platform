// Commission engine — STRICT ledger separation.
// Rule 1: influencer commission applies ONLY to TemplateSaleLedger.
// Rule 2: gifting takes platform-only cut in GiftLedger (no influencer field exists).
// Rule 3: ads/offers affect pricing, never create payouts.
export const PLATFORM_GIFT_CUT_PCT = 5;

export interface TemplateSaleInput {
  grossCents: number;
  influencerCommissionPct?: number; // set only if valid referral code attributed
}

export function computeTemplateSale(input: TemplateSaleInput) {
  const pct = input.influencerCommissionPct ?? 0;
  if (pct < 0 || pct > 50) throw new Error('Invalid influencer pct (0-50)');
  const influencerCutCents = Math.round((input.grossCents * pct) / 100);
  const platformCutCents = input.grossCents - influencerCutCents;
  return { influencerCutCents, platformCutCents, ledger: 'TEMPLATE_SALE' as const };
}

export function computeGiftCut(grossCents: number) {
  if (grossCents <= 0) throw new Error('Gift amount must be positive');
  const platformCutCents = Math.round((grossCents * PLATFORM_GIFT_CUT_PCT) / 100);
  // Deliberately NO influencerCut — type system + schema enforce this.
  return { platformCutCents, hostReceivesCents: grossCents - platformCutCents, ledger: 'GIFTING' as const };
}
