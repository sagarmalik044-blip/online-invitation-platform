import Link from 'next/link';
import { Check } from 'lucide-react';
import { PLANS } from '@/lib/plans';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

export function PricingCards({ className, source = 'pricing' }: { className?: string; source?: string }) {
  return (
    <div className={cn('grid gap-5 lg:grid-cols-3 lg:gap-0 lg:border lg:border-line', className)}>
      {PLANS.map((plan) => {
        const dark = plan.highlighted;
        return (
          <div
            key={plan.id}
            className={cn(
              'relative flex flex-col border p-6 md:p-8 lg:border-0 lg:border-r lg:last:border-r-0',
              dark ? 'border-ink bg-ink text-paper-light' : 'border-line bg-paper-light text-ink'
            )}
          >
            {plan.highlighted ? (
              <span className="absolute -top-3 left-6 bg-marigold px-3 py-1 font-mono text-[8px] uppercase tracking-[0.16em] text-ink">
                Most chosen
              </span>
            ) : null}
            <div className="flex items-start justify-between">
              <div>
                <h3 className={cn('font-display text-3xl tracking-[-0.04em]', dark && 'text-paper-light')}>{plan.name}</h3>
                <p className={cn('mt-1 font-devanagari text-sm', dark ? 'text-paper/55' : 'text-ink-faint')}>{plan.hindi}</p>
              </div>
              <span className={cn('font-mono text-[8px] uppercase tracking-[0.14em]', dark ? 'text-paper/45' : 'text-ink-faint')}>
                {String(PLANS.indexOf(plan) + 1).padStart(2, '0')}
              </span>
            </div>
            <p className={cn('mt-4 text-[12px] leading-relaxed', dark ? 'text-paper/65' : 'text-ink-soft')}>{plan.tagline}</p>

            <div className={cn('mt-7 border-t pt-6', dark ? 'border-paper/15' : 'border-line')}>
              <div className="flex items-baseline gap-2">
                <span className={cn('font-display text-[2.6rem] leading-none tracking-[-0.05em]', dark && 'text-paper-light')}>
                  {plan.priceCents === 0 ? 'Free' : formatCurrency(plan.priceCents)}
                </span>
                {plan.priceCents > 0 ? (
                  <span className={cn('font-mono text-[8px] uppercase tracking-[0.12em]', dark ? 'text-paper/50' : 'text-ink-faint')}>
                    / event
                  </span>
                ) : null}
              </div>
              <p className={cn('mt-1.5 font-mono text-[8px] uppercase tracking-[0.12em]', dark ? 'text-paper/45' : 'text-ink-faint')}>
                {plan.priceCents === 0 ? 'No card needed' : 'One-time · no subscription'}
              </p>
            </div>

            <p className={cn('mt-5 text-[11px] leading-relaxed', dark ? 'text-paper/60' : 'text-ink-soft')}>
              {plan.guestLimit >= 3000 ? 'Up to 3,000 guests' : `Up to ${plan.guestLimit} guests`} · {plan.watermark ? 'A quiet Katha watermark' : 'No watermark'}
            </p>

            <ul className={cn('mt-6 flex-1 space-y-3 border-t pt-6 text-[11px] leading-snug', dark ? 'border-paper/15' : 'border-line')}>
              {plan.features.map((feature) => (
                <li key={feature} className="flex gap-2.5">
                  <Check
                    aria-hidden
                    className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', dark ? 'text-marigold' : 'text-vermilion')}
                  />
                  <span className={dark ? 'text-paper/75' : 'text-ink-soft'}>{feature}</span>
                </li>
              ))}
            </ul>

            <Link
              href={`/signup?plan=${plan.id}&source=${source}`}
              className={cn(
                'btn mt-7 w-full',
                dark ? 'btn-vermilion' : plan.id === 'ATELIER' ? 'btn-outline' : 'btn-paper'
              )}
            >
              {plan.cta}
            </Link>
          </div>
        );
      })}
    </div>
  );
}
