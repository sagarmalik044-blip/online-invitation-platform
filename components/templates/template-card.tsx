import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { Template } from '@/lib/templates';
import { cn } from '@/lib/utils';
import { TemplateArt } from '@/components/art/template-art';

export function TemplateCover({
  template,
  className,
  showStamp = true,
  showText = true
}: {
  template: Template;
  className?: string;
  showStamp?: boolean;
  showText?: boolean;
}) {
  const p = template.palette;
  const centered = template.displayStyle === 'serif';
  return (
    <div
      className={cn('relative isolate overflow-hidden', className)}
      style={{ background: p.bg, color: p.ink }}
    >
      <TemplateArt template={template} className="absolute inset-0 h-full w-full" />
      {showText ? (
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-[48%]"
          style={{
            background: `linear-gradient(to top, ${p.bg} 18%, ${p.bg} 44%, transparent 100%)`
          }}
        />
      ) : null}
      {showStamp ? (
        <div className="absolute inset-x-0 top-0 z-10 flex items-start justify-between p-4 md:p-5">
          <span
            className="font-mono text-[8px] uppercase tracking-[0.2em]"
            style={{ color: p.muted }}
          >
            Katha · No. {String(template.slug.length).padStart(2, '0')}
          </span>
          {template.badge ? (
            <span
              className="border px-2 py-1 font-mono text-[7px] uppercase tracking-[0.16em]"
              style={{ borderColor: `${p.ink}33`, color: p.accent }}
            >
              {template.badge}
            </span>
          ) : null}
        </div>
      ) : null}
      {showText ? (
        <div
          className={cn(
            'absolute inset-x-0 bottom-0 z-10 flex flex-col px-5 pb-5 md:px-6 md:pb-6',
            centered ? 'items-center text-center' : 'items-start text-left'
          )}
        >
          <p
            className="font-mono text-[7px] uppercase tracking-[0.22em] md:text-[8px]"
            style={{ color: p.muted }}
          >
            {template.preview.eyebrow}
          </p>
          <h3
            className={cn(
              'mt-2 leading-[0.92] tracking-[-0.045em]',
              template.displayStyle === 'serif'
                ? 'font-display text-[clamp(1.7rem,4vw,2.5rem)]'
                : 'font-sans text-[clamp(1.5rem,3.4vw,2.1rem)] font-semibold tracking-[-0.05em]'
            )}
            style={{ color: p.ink }}
          >
            {template.preview.title}
          </h3>
          <div
            className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[7px] uppercase tracking-[0.16em] md:text-[8px]"
            style={{ color: p.muted }}
          >
            <span>{template.preview.date}</span>
            <span aria-hidden style={{ color: p.accent }}>✦</span>
            <span>{template.preview.venue}</span>
          </div>
          {centered ? (
            <span
              aria-hidden
              className="mt-4 h-px w-10"
              style={{ background: p.accent, opacity: 0.75 }}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function TemplateCard({
  template,
  index = 0,
  className
}: {
  template: Template;
  index?: number;
  className?: string;
}) {
  return (
    <Link
      href={`/templates/${template.slug}`}
      className={cn('group block', className)}
    >
      <div className="relative overflow-hidden border border-line bg-paper-light p-2 transition-all duration-500 group-hover:-translate-y-1 group-hover:border-ink/40 group-hover:shadow-paper">
        <TemplateCover template={template} className="aspect-[4/5] w-full" />
        <span
          aria-hidden
          className="absolute right-4 top-4 z-20 grid h-9 w-9 translate-y-1 place-items-center rounded-full border border-ink/20 bg-paper-light/90 text-ink opacity-0 backdrop-blur transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100"
        >
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-4 flex items-start justify-between gap-4 border-t border-line pt-3">
        <div>
          <div className="flex items-baseline gap-2">
            <h3 className="font-display text-[20px] leading-none tracking-[-0.035em]">{template.name}</h3>
            {template.nativeName ? (
              <span className="font-devanagari text-[12px] text-ink-faint">{template.nativeName}</span>
            ) : null}
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-faint">{template.mood}</p>
        </div>
        <span className="shrink-0 font-mono text-[9px] tracking-[0.12em] text-ink-faint">
          K{String(index + 1).padStart(2, '0')}
        </span>
      </div>
    </Link>
  );
}
