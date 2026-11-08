'use client';

import { useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { OccasionId, Template } from '@/lib/templates';
import { TemplateCard } from './template-card';

const FILTERS: Array<{ id: 'all' | OccasionId; label: string }> = [
  { id: 'all', label: 'All designs' },
  { id: 'wedding', label: 'Wedding' },
  { id: 'nikah', label: 'Nikah' },
  { id: 'engagement', label: 'Engagement' },
  { id: 'birthday', label: 'Birthday' },
  { id: 'anniversary', label: 'Anniversary' },
  { id: 'baby-shower', label: 'Baby shower' },
  { id: 'housewarming', label: 'Housewarming' },
  { id: 'corporate', label: 'Corporate' }
];

export function TemplateGallery({ templates }: { templates: Template[] }) {
  const [filter, setFilter] = useState<'all' | OccasionId>('all');
  const [featuredOnly, setFeaturedOnly] = useState(false);

  const visible = useMemo(() => {
    return templates.filter((template) => {
      if (filter !== 'all' && template.occasion !== filter) return false;
      if (featuredOnly && !template.featured) return false;
      return true;
    });
  }, [templates, filter, featuredOnly]);

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 border-y border-line py-4 lg:flex-row lg:items-center">
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-pressed={filter === item.id}
              className={`shrink-0 border px-3 py-2 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors ${
                filter === item.id
                  ? 'border-ink bg-ink text-paper-light'
                  : 'border-line bg-transparent text-ink-soft hover:border-ink/40'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-mono text-[9px] uppercase tracking-[0.13em] text-ink-faint">
            {String(visible.length).padStart(2, '0')} {visible.length === 1 ? 'design' : 'designs'}
          </span>
          <label className="flex cursor-pointer items-center gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-ink-soft">
            <input
              type="checkbox"
              checked={featuredOnly}
              onChange={(event) => setFeaturedOnly(event.target.checked)}
              className="checkbox"
            />
            <SlidersHorizontal aria-hidden className="h-3 w-3" />
            Signature only
          </label>
        </div>
      </div>

      {visible.length ? (
        <div className="mt-8 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((template) => (
            <TemplateCard key={template.slug} template={template} index={templates.indexOf(template)} />
          ))}
        </div>
      ) : (
        <div className="mt-8 border border-line bg-paper-light px-6 py-16 text-center">
          <p className="font-display text-2xl">No design in this corner yet.</p>
          <p className="mx-auto mt-2 max-w-sm text-[12px] leading-relaxed text-ink-soft">
            Every Katha template can be adapted for a different occasion inside the studio. Start
            with any design and make it yours.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setFeaturedOnly(false);
            }}
            className="mt-5 border-b border-ink pb-1 font-mono text-[9px] uppercase tracking-[0.14em]"
          >
            Show all designs
          </button>
        </div>
      )}
    </div>
  );
}
