'use client';

import { useId, useState } from 'react';
import { Loader2, PenLine, Quote, Send } from 'lucide-react';
import { toast } from 'sonner';
import type { InviteViewModel } from '@/lib/invite';

type WishItem = { id: string; guestName: string; message: string; createdAt: string; pending?: boolean };

function shortDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata'
  }).format(new Date(value));
}

function initials(name: string) {
  return name
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function WishesWall({ data }: { data: InviteViewModel }) {
  const p = data.template.palette;
  const formId = useId();
  const [wishes, setWishes] = useState<WishItem[]>(data.wishes);
  const [name, setName] = useState(data.guest?.name ?? '');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [thanks, setThanks] = useState(false);
  const visible = showAll ? wishes : wishes.slice(0, 6);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || message.trim().length < 2) {
      toast.error('Add your name and a few words.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/wishes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shareSlug: data.invitation.shareSlug,
          guestToken: data.guest?.token,
          guestName: name,
          message
        })
      });
      const payload = (await res.json()) as { error?: string; wish?: WishItem };
      if (!res.ok) throw new Error(payload.error || 'Could not post your wish.');
      if (payload.wish) {
        setWishes((current) => [
          {
            id: payload.wish!.id,
            guestName: payload.wish!.guestName,
            message: payload.wish!.message,
            createdAt: payload.wish!.createdAt,
            pending: true
          },
          ...current
        ]);
      }
      setMessage('');
      setThanks(true);
      setFormOpen(false);
      toast.success('Your wish is with the hosts');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not post your wish.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-xl">
          <p className="invite-mono" style={{ color: p.accent }}>Blessings & memories</p>
          <h2 className="invite-display mt-3 text-[clamp(2.2rem,5vw,3.8rem)] leading-[0.96]">
            Leave a little love.
          </h2>
          <p className="invite-body mt-4 text-[13px] leading-relaxed" style={{ color: p.muted }}>
            A blessing, a memory, a terrible joke — the words guests leave here become the part of
            the invitation the hosts keep forever.
          </p>
        </div>
        {!formOpen && !thanks ? (
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="invite-button invite-button-outline self-start md:self-auto"
          >
            <PenLine className="h-3.5 w-3.5" aria-hidden />
            Write a wish
          </button>
        ) : null}
      </div>

      {thanks ? (
        <div
          className="mt-8 flex flex-col items-start justify-between gap-4 border p-5 sm:flex-row sm:items-center"
          style={{ borderColor: `${p.accent}44`, background: `${p.glow}55` }}
        >
          <div>
            <p className="invite-mono" style={{ color: p.accent }}>Wish received</p>
            <p className="invite-display mt-1 text-2xl">Thank you for adding to the story.</p>
            <p className="mt-1 text-[11px]" style={{ color: p.muted }}>
              The hosts will see it before it appears on the wall.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setThanks(false)}
            className="text-[10px] underline underline-offset-4"
            style={{ color: p.muted }}
          >
            Write another
          </button>
        </div>
      ) : null}

      {formOpen ? (
        <form
          onSubmit={submit}
          className="mt-8 border p-5 md:p-6"
          style={{ borderColor: `${p.ink}26`, background: p.surface }}
        >
          <div className="grid gap-4 md:grid-cols-[0.8fr_1.2fr] md:items-start">
            <div>
              <label htmlFor={`${formId}-name`} className="invite-mono mb-2 block" style={{ color: p.muted }}>
                Your name
              </label>
              <input
                id={`${formId}-name`}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="invite-input"
                placeholder="Who is this from?"
                required
                maxLength={80}
              />
            </div>
            <div>
              <label htmlFor={`${formId}-wish`} className="invite-mono mb-2 block" style={{ color: p.muted }}>
                Your wish
              </label>
              <textarea
                id={`${formId}-wish`}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                className="invite-input"
                placeholder="May your home always be full of laughter…"
                rows={3}
                required
                maxLength={600}
              />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-[10px]" style={{ color: p.muted }}>
              Up to 600 characters. Be kind — this is a keepsake.
            </p>
            <button
              type="submit"
              disabled={loading}
              className="invite-button"
              style={{ background: p.accent, borderColor: p.accent, color: '#FFF9F0' }}
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Send className="h-3.5 w-3.5" aria-hidden />}
              {loading ? 'Sending…' : 'Send wish'}
            </button>
          </div>
        </form>
      ) : null}

      {wishes.length ? (
        <>
          <div className="mt-9 columns-1 gap-4 md:columns-2 lg:columns-3">
            {visible.map((wish, index) => {
              const accent = index % 3 === 1;
              return (
                <figure
                  key={wish.id}
                  className="mb-4 break-inside-avoid border p-5"
                  style={{
                    borderColor: `${p.ink}${wish.pending ? '55' : '1f'}`,
                    background: wish.pending
                      ? `${p.glow}66`
                      : accent
                        ? `${p.glow}55`
                        : p.surface
                  }}
                >
                  <Quote className="h-4 w-4" aria-hidden style={{ color: p.accent2, opacity: 0.85 }} />
                  <blockquote
                    className="mt-3 whitespace-pre-line font-display text-[16px] leading-[1.45] tracking-[-0.01em]"
                    style={{ color: p.ink }}
                  >
                    {wish.message}
                  </blockquote>
                  <figcaption className="mt-4 flex items-center gap-2.5 border-t pt-3" style={{ borderColor: `${p.ink}16`, color: p.muted }}>
                    <span
                      className="grid h-7 w-7 place-items-center rounded-full border font-mono text-[8px]"
                      style={{ borderColor: `${p.ink}22`, background: p.bg }}
                    >
                      {initials(wish.guestName)}
                    </span>
                    <span className="flex-1">
                      <span className="block font-mono text-[9px] uppercase tracking-[0.1em]" style={{ color: p.ink }}>
                        {wish.guestName}
                      </span>
                      <span className="mt-0.5 block text-[9px]">
                        {wish.pending ? 'Awaiting host approval' : shortDate(wish.createdAt)}
                      </span>
                    </span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
          {wishes.length > 6 ? (
            <div className="mt-2 text-center">
              <button
                type="button"
                onClick={() => setShowAll((value) => !value)}
                className="border-b pb-1 font-mono text-[9px] uppercase tracking-[0.16em]"
                style={{ borderColor: `${p.ink}44`, color: p.ink }}
              >
                {showAll ? 'Show fewer wishes' : `Read all ${wishes.length} wishes`}
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <div
          className="mt-9 border border-dashed p-8 text-center"
          style={{ borderColor: `${p.ink}33`, background: `${p.surface}80` }}
        >
          <Quote className="mx-auto h-6 w-6" aria-hidden style={{ color: p.accent2 }} />
          <p className="invite-display mt-3 text-2xl">The first page is still blank.</p>
          <p className="mt-2 text-[11px]" style={{ color: p.muted }}>
            Be the first to leave a blessing for {data.event.hosts[0] ?? 'the hosts'}.
          </p>
        </div>
      )}
    </div>
  );
}
