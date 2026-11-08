'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Heart,
  Loader2,
  MessageSquareQuote,
  Search,
  Sparkles,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { cn, initials, toCsv } from '@/lib/utils';

type Wish = {
  id: string;
  guestName: string;
  message: string;
  mediaUrl: string | null;
  approved: boolean;
  createdAt: string;
};

const FILTERS = [
  { value: 'ALL', label: 'All wishes' },
  { value: 'APPROVED', label: 'On the wall' },
  { value: 'HIDDEN', label: 'Hidden' }
] as const;

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(new Date(value));
}

export function WishesModeration({
  eventId,
  eventTitle,
  shareSlug,
  wishes: initialWishes,
  allowWishes
}: {
  eventId: string;
  eventTitle: string;
  shareSlug: string;
  wishes: Wish[];
  allowWishes: boolean;
}) {
  const [wishes, setWishes] = useState(initialWishes);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['value']>('ALL');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const approved = wishes.filter((wish) => wish.approved);
  const hidden = wishes.filter((wish) => !wish.approved);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return wishes.filter((wish) => {
      const matchesFilter =
        filter === 'ALL' ||
        (filter === 'APPROVED' ? wish.approved : !wish.approved);
      const matchesQuery =
        !needle ||
        wish.guestName.toLowerCase().includes(needle) ||
        wish.message.toLowerCase().includes(needle);
      return matchesFilter && matchesQuery;
    });
  }, [wishes, filter, query]);

  const featured = approved[0];

  async function toggleWish(wish: Wish) {
    setBusyId(wish.id);
    const nextApproved = !wish.approved;
    setWishes((current) =>
      current.map((item) => (item.id === wish.id ? { ...item, approved: nextApproved } : item))
    );
    try {
      const response = await fetch(`/api/events/${eventId}/wishes/${wish.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved: nextApproved })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not update the wish.');
      toast.success(nextApproved ? 'Wish is back on the wall' : 'Wish hidden from the wall');
    } catch (error) {
      setWishes((current) =>
        current.map((item) => (item.id === wish.id ? { ...item, approved: wish.approved } : item))
      );
      toast.error(error instanceof Error ? error.message : 'Could not update the wish.');
    } finally {
      setBusyId(null);
    }
  }

  async function removeWish(wish: Wish) {
    if (!window.confirm(`Delete the wish from ${wish.guestName}? This cannot be undone.`)) return;
    setBusyId(wish.id);
    try {
      const response = await fetch(`/api/events/${eventId}/wishes/${wish.id}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not delete the wish.');
      setWishes((current) => current.filter((item) => item.id !== wish.id));
      toast.success('Wish deleted');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete the wish.');
    } finally {
      setBusyId(null);
    }
  }

  async function copyWish(wish: Wish) {
    try {
      await navigator.clipboard.writeText(`“${wish.message}” — ${wish.guestName}`);
      toast.success('Wish copied');
    } catch {
      toast.error('Could not copy the wish.');
    }
  }

  function exportWishes() {
    if (!wishes.length) {
      toast.error('There are no wishes to export yet.');
      return;
    }
    const blob = new Blob(
      [
        `\ufeff${toCsv(
          wishes.map((wish) => ({
            Guest: wish.guestName,
            Wish: wish.message,
            Visible: wish.approved ? 'Yes' : 'No',
            Date: new Date(wish.createdAt).toLocaleString('en-IN')
          }))
        )}`
      ],
      { type: 'text/csv;charset=utf-8;' }
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `katha-${eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-wishes.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast.success('Wishes exported');
  }

  return (
    <div>
      <div className="border-b border-line px-4 py-5 md:px-7 md:py-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-vermilion">The wish wall</p>
            <h2 className="mt-2 font-display text-[clamp(1.8rem,3.4vw,2.8rem)] leading-[0.96] tracking-[-0.045em]">
              Words worth keeping.
            </h2>
            <p className="mt-2 max-w-xl text-[12px] leading-relaxed text-ink-soft">
              Blessings, jokes and the things people forget to say out loud. Every wish arrives here
              first — you decide what appears on the invitation.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportWishes} className="btn btn-outline btn-sm h-9 min-h-0">
              <Download className="h-3.5 w-3.5" /> Export
            </button>
            {shareSlug ? (
              <Link href={`/i/${shareSlug}#wishes`} target="_blank" className="btn btn-vermilion btn-sm h-9 min-h-0">
                <Eye className="h-3.5 w-3.5" /> View wall
              </Link>
            ) : null}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 sm:max-w-xl">
          {[
            ['Total wishes', wishes.length],
            ['On the wall', approved.length],
            ['Hidden', hidden.length]
          ].map(([label, value]) => (
            <div key={String(label)} className="border border-line bg-paper-light px-3.5 py-3">
              <p className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">{label}</p>
              <p className="mt-1.5 font-display text-2xl leading-none tabular-nums">{value}</p>
            </div>
          ))}
        </div>

        {!allowWishes ? (
          <div className="mt-4 flex flex-col gap-3 border border-[#d8c9a7] bg-[#f6ecd2] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-relaxed text-[#6b5733]">
              The wish wall is currently switched off, so guests can’t leave a wish.
            </p>
            <Link href={`/studio/${eventId}`} className="font-mono text-[8px] uppercase tracking-[0.11em] text-[#8a5b16] underline underline-offset-4">
              Turn it on in the studio →
            </Link>
          </div>
        ) : null}
      </div>

      {featured ? (
        <div className="border-b border-line bg-[#e9e4d6] px-4 py-7 md:px-7 md:py-9">
          <div className="mx-auto max-w-4xl text-center">
            <MessageSquareQuote className="mx-auto h-6 w-6 text-vermilion/50" />
            <blockquote className="mt-4 font-display text-[clamp(1.5rem,3.4vw,2.5rem)] leading-[1.18] tracking-[-0.035em]">
              “{featured.message}”
            </blockquote>
            <p className="mt-4 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-faint">
              {featured.guestName} · {formatDate(featured.createdAt)}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:px-7">
        <div className="flex items-center gap-1" role="tablist" aria-label="Filter wishes">
          {FILTERS.map((item) => {
            const count = item.value === 'ALL' ? wishes.length : item.value === 'APPROVED' ? approved.length : hidden.length;
            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={filter === item.value}
                onClick={() => setFilter(item.value)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[2px] px-3 py-2 font-mono text-[8px] uppercase tracking-[0.1em] transition-colors',
                  filter === item.value ? 'bg-ink text-paper-light' : 'text-ink-faint hover:bg-ink/[0.05] hover:text-ink'
                )}
              >
                {item.label} <span className="tabular-nums opacity-60">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full sm:w-[250px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search names or words…"
            aria-label="Search wishes"
            className="input h-9 min-h-0 bg-paper pl-9 pr-3 text-[12px]"
          />
        </div>
      </div>

      <div className="px-4 py-5 md:px-7">
        {filtered.length ? (
          <div className="columns-1 gap-3 sm:columns-2 xl:columns-3 [&>*]:mb-3">
            {filtered.map((wish) => (
              <article
                key={wish.id}
                className={cn(
                  'break-inside-avoid border bg-paper-light p-4 transition-colors',
                  wish.approved ? 'border-line' : 'border-dashed border-ink-faint/40 bg-paper-deep/25'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper-deep font-mono text-[9px] text-ink-soft">
                      {initials(wish.guestName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] font-medium leading-snug">{wish.guestName}</p>
                      <p className="font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">{formatDate(wish.createdAt)}</p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[6.5px] uppercase tracking-[0.1em]',
                      wish.approved
                        ? 'border-sage/30 bg-sage/10 text-[#53604a]'
                        : 'border-ink-faint/30 bg-paper text-ink-faint'
                    )}
                  >
                    {wish.approved ? <Eye className="h-2.5 w-2.5" /> : <EyeOff className="h-2.5 w-2.5" />}
                    {wish.approved ? 'On wall' : 'Hidden'}
                  </span>
                </div>
                <blockquote className="mt-4 text-[13px] leading-[1.7] text-ink-soft">
                  “{wish.message}”
                </blockquote>
                {wish.mediaUrl ? (
                  <a href={wish.mediaUrl} target="_blank" rel="noreferrer" className="mt-3 block font-mono text-[7px] uppercase tracking-[0.1em] text-vermilion underline underline-offset-2">
                    View attached media
                  </a>
                ) : null}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                  <button
                    type="button"
                    onClick={() => void copyWish(wish)}
                    className="inline-flex items-center gap-1.5 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint transition-colors hover:text-ink"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void toggleWish(wish)}
                      disabled={busyId === wish.id}
                      className={cn(
                        'inline-flex h-7 items-center gap-1 border px-2 font-mono text-[7px] uppercase tracking-[0.08em] transition-colors disabled:opacity-50',
                        wish.approved
                          ? 'border-line text-ink-soft hover:border-ink/30'
                          : 'border-sage/40 bg-sage/10 text-[#53604a] hover:bg-sage/20'
                      )}
                    >
                      {busyId === wish.id ? (
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      ) : wish.approved ? (
                        <EyeOff className="h-2.5 w-2.5" />
                      ) : (
                        <Check className="h-2.5 w-2.5" />
                      )}
                      {wish.approved ? 'Hide' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeWish(wish)}
                      disabled={busyId === wish.id}
                      className="grid h-7 w-7 place-items-center text-ink-faint transition-colors hover:bg-vermilion/10 hover:text-vermilion disabled:opacity-50"
                      aria-label={`Delete wish from ${wish.guestName}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex min-h-[320px] flex-col items-center justify-center border border-dashed border-line bg-paper-light/60 px-6 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full border border-line text-vermilion">
              <Heart className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-display text-2xl">
              {wishes.length ? 'Nothing in this view.' : 'The wall is waiting.'}
            </h3>
            <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-ink-faint">
              {wishes.length
                ? 'Try another filter or clear the search.'
                : 'Wishes arrive with the RSVPs. Share the invitation and the first blessing will find its way here.'}
            </p>
            {shareSlug ? (
              <Link href={`/i/${shareSlug}#wishes`} target="_blank" className="btn btn-outline btn-sm mt-4">
                <Sparkles className="h-3 w-3" /> Open the invitation
              </Link>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
