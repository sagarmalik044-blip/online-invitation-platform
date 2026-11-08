import { cn } from '@/lib/utils';

export function Marquee({
  items,
  className,
  dark = false,
  duration = 34
}: {
  items: string[];
  className?: string;
  dark?: boolean;
  duration?: number;
}) {
  const content = (
    <div className="flex shrink-0 items-center">
      {items.map((item, index) => (
        <span key={`${item}-${index}`} className="flex items-center">
          <span className="whitespace-nowrap px-6 font-mono text-[10px] uppercase tracking-[0.2em] md:px-8">
            {item}
          </span>
          <span aria-hidden className="text-marigold">
            ✦
          </span>
        </span>
      ))}
    </div>
  );

  return (
    <div
      className={cn(
        'relative overflow-hidden border-y py-3',
        dark ? 'border-paper/15 bg-ink text-paper' : 'border-line bg-paper-deep/40 text-ink-soft',
        className
      )}
    >
      <div
        className="marquee-track"
        style={{ animationDuration: `${duration}s` }}
        aria-label={items.join(' · ')}
      >
        {content}
        <div aria-hidden>{content}</div>
      </div>
    </div>
  );
}
