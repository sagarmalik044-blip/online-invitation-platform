import Link from 'next/link';
import { cn } from '@/lib/utils';

export function Wordmark({
  href = '/',
  tone = 'ink',
  showTagline = false,
  className
}: {
  href?: string;
  tone?: 'ink' | 'paper';
  showTagline?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label="Katha home"
      className={cn('group inline-flex items-center gap-2.5', className)}
    >
      <span
        aria-hidden
        className={cn(
          'relative grid h-9 w-9 shrink-0 place-items-center border font-devanagari text-[16px] leading-none transition-transform duration-500 group-hover:-rotate-3',
          tone === 'ink'
            ? 'border-ink/70 bg-vermilion text-paper-light'
            : 'border-paper/50 bg-paper-light text-vermilion'
        )}
      >
        क
        <span
          className={cn(
            'absolute -bottom-1 -right-1 h-2 w-2 border',
            tone === 'ink' ? 'border-ink/70 bg-marigold' : 'border-paper/50 bg-marigold'
          )}
        />
      </span>
      <span className="flex flex-col">
        <span
          className={cn(
            'font-display text-[27px] leading-none tracking-[-0.055em]',
            tone === 'ink' ? 'text-ink' : 'text-paper-light'
          )}
        >
          katha<span className="text-vermilion">.</span>
        </span>
        {showTagline ? (
          <span
            className={cn(
              'mt-1 font-mono text-[8px] uppercase tracking-[0.22em]',
              tone === 'ink' ? 'text-ink-faint' : 'text-paper/60'
            )}
          >
            Every celebration has a story
          </span>
        ) : null}
      </span>
    </Link>
  );
}

export function DevanagariMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('font-devanagari leading-none text-vermilion/25', className)}
    >
      कथा
    </span>
  );
}
