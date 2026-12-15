/* OD-31 (2026-12-14): all three plans carry one price — list price, a discount, and the
   final selling price computed from them. The numbers live once in site.json (`plans.price`,
   the English source dictionary); every language dictionary reads them through `withSharedData`
   in src/i18n.tsx, never from a component. Changing `mrpPaise` or `discountPct` changes every
   card, the plan note, the FAQ answer and the story visual in all seven languages together (R-1). */
export type PricePlans = {
  price: { mrpPaise: number; discountPct: number };
  currencySymbol: string;
};

/* Final price in paise, rounded to the nearest rupee:
   168800 paise (the list price) with 23 % off → 129,976 paise → the 1,300 final. */
export const finalPaiseOf = (plans: PricePlans) => {
  const { mrpPaise, discountPct } = plans.price;
  return Math.round((mrpPaise * (100 - discountPct)) / 100 / 100) * 100;
};

/* Indian digit grouping ("1,300"), no currency symbol — same digits in every language. */
export const rupees = (paise: number) => (paise / 100).toLocaleString('en-IN');

/* With the currency symbol from the dictionary's plans.currencySymbol (shared from site.json);
   built at runtime so no price literal is hard-coded anywhere. */
export const inr = (paise: number, plans: PricePlans) => `${plans.currencySymbol}${rupees(paise)}`;

/* Fills the copy templates that carry a price ({final}, {mrp}, {discount}). */
export function fillPrice(text: string, plans: PricePlans) {
  return text
    .replace(/\{final\}/g, inr(finalPaiseOf(plans), plans))
    .replace(/\{mrp\}/g, inr(plans.price.mrpPaise, plans))
    .replace(/\{discount\}/g, String(plans.price.discountPct));
}
