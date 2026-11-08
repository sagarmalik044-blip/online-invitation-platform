import Link from 'next/link';
import { cn } from '@/lib/utils';

export function Panel({
  title,
  eyebrow,
  action,
  children,
  className,
  bodyClassName,
  flush
}: {
  title?: React.ReactNode;
  eyebrow?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  flush?: boolean;
}) {
  return (
    <section className={cn('border border-line bg-paper-light', className)}>
      {title || action ? (
        <div className="flex items-start justify-between gap-4 border-b border-line px-4 py-4 md:px-5">
          <div>
            {eyebrow ? (
              <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-ink-faint">{eyebrow}</p>
            ) : null}
            {title ? (
              <h2 className={cn('font-display text-xl leading-tight tracking-[-0.03em]', eyebrow && 'mt-1.5')}>
                {title}
              </h2>
            ) : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className={cn(!flush && 'p-4 md:p-5', bodyClassName)}>{children}</div>
    </section>
  );
}

export function PanelLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="font-mono text-[8px] uppercase tracking-[0.13em] text-ink-faint transition-colors hover:text-vermilion"
    >
      {children}
    </Link>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[240px] flex-col items-center justify-center px-6 py-12 text-center">
      {icon ? (
        <span className="grid h-12 w-12 place-items-center border border-line text-ink-faint">{icon}</span>
      ) : null}
      <h3 className="mt-5 font-display text-2xl leading-tight">{title}</h3>
      <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-ink-faint">{body}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('h-1.5 w-full overflow-hidden bg-paper-deep', className)}>
      <div
        className="h-full bg-vermilion transition-[width] duration-700"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}
