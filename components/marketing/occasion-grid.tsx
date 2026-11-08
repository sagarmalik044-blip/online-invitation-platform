import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { OCCASIONS } from '@/lib/templates';
import { OccasionGlyph } from './occasion-glyph';

export function OccasionGrid() {
  return (
    <div className="border-l border-t border-line">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4">
        {OCCASIONS.map((occasion, index) => (
          <Link
            key={occasion.slug}
            href={`/occasions/${occasion.slug}`}
            className="group relative flex min-h-[220px] flex-col justify-between border-b border-r border-line bg-paper-light p-6 transition-colors duration-300 hover:bg-paper-deep/50"
          >
            <div className="flex items-start justify-between">
              <OccasionGlyph
                occasion={occasion.slug}
                className="h-12 w-12 text-ink-faint transition-colors duration-300 group-hover:text-vermilion"
              />
              <span className="font-mono text-[9px] tracking-[0.12em] text-ink-faint">
                {String(index + 1).padStart(2, '0')}
              </span>
            </div>
            <div className="mt-10">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-display text-[24px] leading-none tracking-[-0.04em]">{occasion.name}</h3>
                <span className="font-devanagari text-sm text-ink-faint">{occasion.nativeName}</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
                  {occasion.templateName}
                </p>
                <ArrowUpRight
                  aria-hidden
                  className="h-3.5 w-3.5 -translate-x-1 text-vermilion opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100"
                />
              </div>
              <span
                aria-hidden
                className="mt-4 block h-px w-0 bg-vermilion transition-all duration-500 group-hover:w-full"
              />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
