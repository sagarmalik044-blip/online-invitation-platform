import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  align = 'left',
  className
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: { label: string; href: string };
  align?: 'left' | 'center';
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-7 md:flex-row md:items-end md:justify-between',
        align === 'center' && 'md:flex-col md:items-center md:text-center',
        className
      )}
    >
      <div className={cn('max-w-3xl', align === 'center' && 'mx-auto')}>
        {eyebrow ? <p className="eyebrow mb-5">{eyebrow}</p> : null}
        <h2 className="text-[clamp(2.2rem,5vw,4.4rem)] leading-[0.94] text-ink">{title}</h2>
      </div>
      <div
        className={cn(
          'flex shrink-0 flex-col items-start gap-5 md:max-w-xs md:items-end',
          align === 'center' && 'md:items-center'
        )}
      >
        {description ? (
          <p className="max-w-sm text-[14px] leading-relaxed text-ink-soft md:text-right">{description}</p>
        ) : null}
        {action ? (
          <Link
            href={action.href}
            className="link-underline inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ink"
          >
            {action.label}
            <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </div>
    </div>
  );
}
