import { describe, expect, it } from 'vitest';
import { FAQ_ITEMS } from '@/lib/faq';
import { PLANS, PLAN_PRICES, getPlan, guestLimitFor, planRank } from '@/lib/plans';
import { OCCASIONS, TEMPLATES } from '@/lib/templates';

describe('plans', () => {
  it('keeps the plan catalogue and price map in sync', () => {
    expect(PLANS.map((plan) => plan.id)).toEqual(['FREE', 'UTSAV', 'ATELIER']);
    for (const plan of PLANS) {
      expect(PLAN_PRICES[plan.id]).toBe(plan.priceCents);
    }
  });

  it('uses one-time INR prices, not per-guest pricing', () => {
    expect(PLAN_PRICES.FREE).toBe(0);
    expect(PLAN_PRICES.UTSAV).toBe(199_900);
    expect(PLAN_PRICES.ATELIER).toBe(499_900);
    expect(PLANS.map((plan) => plan.guestLimit)).toEqual([25, 300, 3000]);
  });

  it('only watermarks the free plan', () => {
    expect(PLANS.find((plan) => plan.id === 'FREE')?.watermark).toBe(true);
    expect(PLANS.filter((plan) => plan.id !== 'FREE').every((plan) => !plan.watermark)).toBe(true);
  });

  it('includes the shipped core tools on every plan', () => {
    for (const plan of PLANS) {
      const features = plan.features.join(' ').toLowerCase();
      expect(features).toMatch(/guest lens|everything in/);
      expect(features).toMatch(/rsvp|everything in/);
      expect(features).toMatch(/wish|everything in/);
      expect(features).toMatch(/gift|everything in/);
      expect(features).toMatch(/check-in|everything in/);
      expect(features).toMatch(/ai atelier|everything in/);
    }
  });

  it('resolves plans and unknown ids safely', () => {
    expect(getPlan('ATELIER').name).toBe('Atelier');
    expect(getPlan('NOT_A_PLAN').id).toBe('FREE');
    expect(planRank('FREE')).toBe(0);
    expect(planRank('UTSAV')).toBe(1);
    expect(planRank('ATELIER')).toBe(2);
    expect(planRank('NOT_A_PLAN')).toBe(-1);
    expect(guestLimitFor('UTSAV')).toBe(300);
    expect(guestLimitFor('NOT_A_PLAN')).toBe(25);
  });

  it('never advertises features that are not shipped', () => {
    const copy = [
      ...PLANS.flatMap((plan) => [plan.tagline, ...plan.features]),
      ...FAQ_ITEMS.map((item) => item.answer),
      ...OCCASIONS.flatMap((occasion) => [occasion.line, occasion.description]),
      ...TEMPLATES.flatMap((template) => [template.description, template.story])
    ].join('\n');

    const unshipped = [
      /\broom lists?\b/i,
      /\btransport\b/i,
      /\bseating plan\b/i,
      /\bCSV upload\b/i,
      /upload.{0,24}CSV/i,
      /\bcamera.{0,24}QR\b/i,
      /\bQR.{0,24}camera\b/i,
      /\bevent manager\b/i,
      /\bdesign concierge\b/i,
      /\bsub-?events?\b/i,
      /\bregistr(y|ies)\b/i,
      /\bvenue logistics\b/i,
      /\bpost-event\b/i,
      /\bphoto reel\b/i,
      /\bold photographs\b/i
    ];

    for (const pattern of unshipped) {
      expect(copy, `unshipped claim matched ${pattern}`).not.toMatch(pattern);
    }
  });

  it('labels custom domains as future work wherever they appear', () => {
    const customDomainLines = PLANS.flatMap((plan) => plan.features).filter((feature) =>
      /custom domain/i.test(feature)
    );
    expect(customDomainLines.length).toBeGreaterThan(0);
    for (const line of customDomainLines) {
      expect(line).toMatch(/coming soon/i);
    }
  });
});
