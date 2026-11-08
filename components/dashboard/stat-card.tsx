import { cn } from '@/lib/utils';

export function StatCard({
  label,
  value,
  detail,
  icon,
  tone = 'paper',
  className
}: {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: 'paper' | 'ink' | 'vermilion' | 'sage' | 'marigold';
  className?: string;
}) {
  const tones = {
    paper: 'border-line bg-paper-light text-ink',
    ink: 'border-ink bg-ink text-paper-light',
    vermilion: 'border-vermilion bg-vermilion text-[#fffaf2]',
    sage: 'border-[#bdc4af] bg-[#e9ebdf] text-[#37402e]',
    marigold: 'border-[#dfc393] bg-[#f6e3b8] text-[#453113]'
  } as const;
  return (
    <div className={cn('relative flex min-h-[132px] flex-col justify-between border p-4 md:p-5', tones[tone], className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[8px] uppercase tracking-[0.16em] opacity-65">{label}</p>
        {icon ? <span className="opacity-55">{icon}</span> : null}
      </div>
      <div className="mt-6">
        <p className="font-display text-[clamp(2.1rem,4vw,2.8rem)] leading-none tracking-[-0.055em] tabular-nums">{value}</p>
        {detail ? <p className="mt-2 text-[10px] leading-relaxed opacity-60">{detail}</p> : null}
      </div>
    </div>
  );
}

export function MiniStat({
  label,
  value,
  className
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('border-l border-line pl-3 first:border-l-0 first:pl-0', className)}>
      <p className="font-display text-2xl leading-none tabular-nums tracking-[-0.04em]">{value}</p>
      <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">{label}</p>
    </div>
  );
}
