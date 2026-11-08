'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Archive,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  Loader2,
  MoreHorizontal,
  PencilLine,
  Send,
  Trash2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function EventActions({
  eventId,
  status,
  shareSlug,
  inviteUrl,
  published
}: {
  eventId: string;
  status: string;
  shareSlug: string | null;
  inviteUrl: string;
  published: boolean;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  async function publish() {
    setPublishing(true);
    try {
      const response = await fetch(`/api/events/${eventId}/publish`, { method: 'POST' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not publish this invitation.');
      toast.success('Invitation published. The link is live.');
      startTransition(() => router.refresh());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not publish the invitation.');
    } finally {
      setPublishing(false);
    }
  }

  async function copyLink() {
    const url = shareSlug ? `${window.location.origin}/i/${shareSlug}` : inviteUrl;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Invitation link copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy the link.');
    }
    setMenuOpen(false);
  }

  async function archive() {
    if (!window.confirm('Archive this event? The public link will stop working until you publish it again.')) return;
    setMenuOpen(false);
    try {
      const response = await fetch(`/api/events/${eventId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ARCHIVED' })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not archive the event.');
      toast.success('Event archived');
      startTransition(() => router.refresh());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not archive the event.');
    }
  }

  async function remove() {
    if (!window.confirm('Delete this event permanently? Guest lists, RSVPs, wishes and messages will be removed. This cannot be undone.')) return;
    setMenuOpen(false);
    try {
      const response = await fetch(`/api/events/${eventId}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not delete the event.');
      toast.success('Event deleted');
      router.push('/dashboard/events');
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete the event.');
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {published ? (
        <Link href={`/i/${shareSlug}`} target="_blank" className="btn btn-outline btn-sm h-9 min-h-0">
          <ExternalLink className="h-3.5 w-3.5" /> Live invite
        </Link>
      ) : (
        <Link href={`/i/${shareSlug}?preview=1`} target="_blank" className="btn btn-outline btn-sm h-9 min-h-0">
          <Eye className="h-3.5 w-3.5" /> Preview
        </Link>
      )}
      <Link href={`/studio/${eventId}`} className="btn btn-outline btn-sm h-9 min-h-0">
        <PencilLine className="h-3.5 w-3.5" /> Edit
      </Link>
      {status !== 'PUBLISHED' ? (
        <Button
          type="button"
          variant="vermilion"
          size="sm"
          className="h-9 min-h-0"
          onClick={publish}
          loading={publishing || pending}
        >
          {publishing || pending ? null : <Send className="h-3.5 w-3.5" />}
          Publish
        </Button>
      ) : (
        <Button type="button" variant="vermilion" size="sm" className="h-9 min-h-0" onClick={copyLink}>
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy link'}
        </Button>
      )}

      <div ref={menuRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((value) => !value)}
          className="grid h-9 w-9 place-items-center border border-line bg-paper-light text-ink-soft transition-colors hover:border-ink/40"
          aria-label="More event actions"
          aria-expanded={menuOpen}
        >
          {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
        </button>
        {menuOpen ? (
          <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-56 border border-line bg-paper-light p-1.5 shadow-paper">
            <button type="button" onClick={copyLink} className="dash-link w-full text-[12px]">
              <Copy className="h-3.5 w-3.5" /> Copy invitation link
            </button>
            <Link
              href={`/i/${shareSlug}?preview=1`}
              target="_blank"
              onClick={() => setMenuOpen(false)}
              className="dash-link text-[12px]"
            >
              <Eye className="h-3.5 w-3.5" /> Preview as host
            </Link>
            <Link
              href={`/dashboard/events/${eventId}/settings`}
              onClick={() => setMenuOpen(false)}
              className="dash-link text-[12px]"
            >
              <PencilLine className="h-3.5 w-3.5" /> Event settings
            </Link>
            {status !== 'ARCHIVED' ? (
              <button type="button" onClick={archive} className="dash-link w-full text-[12px]">
                <Archive className="h-3.5 w-3.5" /> Archive event
              </button>
            ) : null}
            <div className="my-1 h-px bg-line" />
            <button
              type="button"
              onClick={remove}
              className={cn('dash-link w-full text-[12px] text-vermilion')}
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete event
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
