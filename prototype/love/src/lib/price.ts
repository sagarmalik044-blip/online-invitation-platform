import site from '../content/site.json';

/* OD-31 (2026-12-14): all three plans carry one price — list price, a discount, and the
   final selling price computed from them. The numbers live in site.json (`plans.price`),
   never in a component: changing `mrpPaise` or `discountPct` changes every card, the plan
   note, the FAQ answer and the story visual together (R-1). */
const price = site.plans.price;

export const mrpPaise = price.mrpPaise;
export const discountPct = price.discountPct;

/* Final price in paise, rounded to the nearest rupee:
   168800 paise (the list price) with 23 % off → 129,976 paise → the 1,300 final. */
export const finalPaise = Math.round((mrpPaise * (100 - discountPct)) / 100 / 100) * 100;

/* Indian digit grouping ("1,300"), no currency symbol. */
export const rupees = (paise: number) => (paise / 100).toLocaleString('en-IN');

/* With the currency symbol from site.json (plans.currencySymbol); built at runtime so no
   price literal is hard-coded anywhere. */
export const inr = (paise: number) => `${site.plans.currencySymbol}${rupees(paise)}`;

/* Fills the copy templates that carry a price ({final}, {mrp}, {discount}). */
export function fillPrice(text: string) {
  return text
    .replace(/\{final\}/g, inr(finalPaise))
    .replace(/\{mrp\}/g, inr(mrpPaise))
    .replace(/\{discount\}/g, String(discountPct));
}
