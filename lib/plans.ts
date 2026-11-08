export type PlanId = 'FREE' | 'UTSAV' | 'ATELIER';

export type Plan = {
  id: PlanId;
  name: string;
  hindi: string;
  priceCents: number;
  tagline: string;
  guestLimit: number;
  watermark: boolean;
  features: string[];
  cta: string;
  highlighted?: boolean;
};

/**
 * Plans are intentionally simple: the invitation and host tools are the same
 * on every plan. The paid tiers add reach (guest allowance), remove the
 * watermark and add support. Keep this list in sync with the comparison table
 * on /pricing — tests assert that no unshipped feature is advertised here.
 */
export const PLANS: Plan[] = [
  {
    id: 'FREE',
    name: 'Katha Free',
    hindi: 'शुरुआत',
    priceCents: 0,
    tagline: 'For the first draft of your story.',
    guestLimit: 25,
    watermark: true,
    cta: 'Start free',
    features: [
      'One living invitation link',
      '8 editorial templates',
      'Guest Lens personal links',
      'RSVP, meals & plus-ones',
      'Wishes wall + gifting',
      'QR guest passes & check-in desk',
      'Paste guest list + CSV export',
      'WhatsApp sharing',
      'AI Atelier invite scan',
      'A quiet Katha watermark'
    ]
  },
  {
    id: 'UTSAV',
    name: 'Utsav',
    hindi: 'उत्सव',
    priceCents: 199_900,
    tagline: 'For the celebration everyone talks about.',
    guestLimit: 300,
    watermark: false,
    highlighted: true,
    cta: 'Choose Utsav',
    features: [
      'Everything in Free, watermark-free',
      'Up to 300 guests',
      'Priority WhatsApp support',
      'Custom domain (coming soon)'
    ]
  },
  {
    id: 'ATELIER',
    name: 'Atelier',
    hindi: 'अनमोल',
    priceCents: 499_900,
    tagline: 'For the planners, the perfectionists, the big day.',
    guestLimit: 3000,
    watermark: false,
    cta: 'Choose Atelier',
    features: [
      'Everything in Utsav',
      'Up to 3,000 guests',
      'Priority WhatsApp support',
      'Custom domain (coming soon)',
      'A design review on request'
    ]
  }
];

export function getPlan(id: string): Plan {
  return PLANS.find((plan) => plan.id === id) ?? PLANS[0];
}

export function planRank(id: string) {
  return PLANS.findIndex((plan) => plan.id === id);
}

export function guestLimitFor(id: string) {
  return getPlan(id).guestLimit;
}

export const PLAN_PRICES: Record<PlanId, number> = {
  FREE: 0,
  UTSAV: 199_900,
  ATELIER: 499_900
};
