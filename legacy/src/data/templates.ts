// Static catalog fallback (DB is source of truth; this seeds + renders when DB empty).
export const TEMPLATES = [
  { slug: 'hindu-royal-mandap', title: 'Royal Mandap — Hindu Wedding', occasion: 'WEDDING', tradition: 'HINDU', priceCents: 499900, trending: true },
  { slug: 'nikah-emerald-dome', title: 'Emerald Dome — Nikah', occasion: 'WEDDING', tradition: 'MUSLIM_NIKAH', priceCents: 499900, trending: true },
  { slug: 'ivory-chapel-christian', title: 'Ivory Chapel — Christian Wedding', occasion: 'WEDDING', tradition: 'CHRISTIAN', priceCents: 449900, trending: false },
  { slug: 'anand-karaj-saffron', title: 'Saffron Darbar — Anand Karaj', occasion: 'WEDDING', tradition: 'SIKH_ANAND_KARAJ', priceCents: 449900, trending: false },
  { slug: 'south-temple-bells', title: 'Temple Bells — South Indian', occasion: 'WEDDING', tradition: 'SOUTH_INDIAN', priceCents: 399900, trending: true },
  { slug: 'bengal-alpana', title: 'Alpana Dreams — Bengali', occasion: 'WEDDING', tradition: 'BENGALI', priceCents: 399900, trending: false }
];
