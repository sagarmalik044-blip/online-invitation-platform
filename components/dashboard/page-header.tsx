import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-5 border-b border-line px-4 py-7 sm:flex-row sm:items-end sm:justify-between md:px-7 md:py-9', className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-vermilion">{eyebrow}</p>
        ) : null}
        <h1 className="mt-2 font-display text-[clamp(2rem,3.8vw,3.15rem)] leading-[0.98] tracking-[-0.045em]">
          {title}
        </h1>
        {description ? (
          <p className="mt-3 max-w-2xl text-[12px] leading-[1.75] text-ink-soft md:text-[13px]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function TextLink({
  href,
  children,
  className
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'group inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-soft transition-colors hover:text-vermilion',
        className
      )}
    >
      {children}
      <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </Link>
  );
}
