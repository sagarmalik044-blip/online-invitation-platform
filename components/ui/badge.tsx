import { cn } from '@/lib/utils';

const tones = {
  neutral: 'border-line bg-paper-deep/50 text-ink-soft',
  red: 'border-vermilion/30 bg-vermilion/8 text-vermilion',
  green: 'border-sage/40 bg-sage/10 text-[#53604A]',
  gold: 'border-marigold/40 bg-marigold/10 text-[#8A5B16]',
  indigo: 'border-indigo/25 bg-indigo/8 text-indigo',
  dark: 'border-ink bg-ink text-paper-light'
} as const;

export type BadgeTone = keyof typeof tones;

export function Badge({
  children,
  tone = 'neutral',
  className
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1 font-mono text-[9px] uppercase leading-none tracking-[0.12em]',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; tone: BadgeTone; dot: string }> = {
    ATTENDING: { label: 'Attending', tone: 'green', dot: '#68785A' },
    DECLINED: { label: 'Declined', tone: 'red', dot: '#B83A2B' },
    MAYBE: { label: 'Maybe', tone: 'gold', dot: '#D89A3C' },
    PENDING: { label: 'Invited', tone: 'neutral', dot: '#A99B87' },
    OPENED: { label: 'Opened', tone: 'indigo', dot: '#28375C' },
    PUBLISHED: { label: 'Published', tone: 'green', dot: '#68785A' },
    DRAFT: { label: 'Draft', tone: 'neutral', dot: '#A99B87' },
    ARCHIVED: { label: 'Archived', tone: 'neutral', dot: '#A99B87' },
    PAID: { label: 'Paid', tone: 'green', dot: '#68785A' },
    CREATED: { label: 'Pending', tone: 'gold', dot: '#D89A3C' },
    FAILED: { label: 'Failed', tone: 'red', dot: '#B83A2B' },
    DEMO: { label: 'Demo', tone: 'gold', dot: '#D89A3C' },
    SENT: { label: 'Sent', tone: 'green', dot: '#68785A' }
  };
  const item = map[status] ?? { label: status.replaceAll('_', ' '), tone: 'neutral' as BadgeTone, dot: '#A99B87' };
  return (
    <Badge tone={item.tone}>
      <span className="status-dot" style={{ background: item.dot }} />
      {item.label}
    </Badge>
  );
}
