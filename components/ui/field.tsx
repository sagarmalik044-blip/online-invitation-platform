import { cn } from '@/lib/utils';

export function Label({
  children,
  htmlFor,
  hint,
  className
}: {
  children: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('field-label', className)}>
      <label htmlFor={htmlFor}>{children}</label>
      {hint ? <span className="normal-case tracking-normal text-[10px] text-ink-faint">{hint}</span> : null}
    </div>
  );
}

export function FieldError({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-1.5 text-[11px] leading-relaxed text-vermilion">
      {children}
    </p>
  );
}

export function FieldHint({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <p className="mt-1.5 text-[11px] leading-relaxed text-ink-faint">{children}</p>;
}
