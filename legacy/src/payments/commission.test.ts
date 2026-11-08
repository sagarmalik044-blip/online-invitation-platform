import { describe, it, expect } from 'vitest';
import { computeTemplateSale, computeGiftCut } from '@/src/payments/commission';
import { suggestStyle, fraudScore, moderateText } from '@/src/ai/engine';
import { generateInviteToken, hashToken } from '@/src/lib/tokens';

describe('ledger separation', () => {
  it('influencer cut only on template sales', () => {
    const s = computeTemplateSale({ grossCents: 10000, influencerCommissionPct: 10 });
    expect(s.influencerCutCents).toBe(1000);
    expect(s.platformCutCents).toBe(9000);
  });
  it('gift ledger has no influencer cut', () => {
    const g = computeGiftCut(10000) as Record<string, unknown>;
    expect(g).not.toHaveProperty('influencerCutCents');
    expect(g.platformCutCents).toBe(500);
  });
});

describe('invite tokens', () => {
  it('hashes round-trip', () => {
    const { token, tokenHash } = generateInviteToken();
    expect(hashToken(token)).toBe(tokenHash);
  });
});

describe('ai engine', () => {
  it('suggests Hindu style', () => {
    expect(suggestStyle('WEDDING', 'HINDU').palette).toBe('hindu-maroon-gold');
  });
  it('flags fraud velocity', () => {
    expect(fraudScore({ ordersLastHour: 20, couponUses: 6, amountCents: 100 }).flag).toBe(true);
  });
  it('moderates blocked terms', () => {
    expect(moderateText('hello hate world').ok).toBe(false);
  });
});
