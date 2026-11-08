'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { FieldHint, Label } from '@/components/ui/field';
import { Badge } from '@/components/ui/badge';
import type { ScanResult } from '@/lib/validation';
import { eventTypeLabel } from '@/lib/templates';
import { formatEventDate, formatEventTime } from '@/lib/format';

export function AiScanDialog({
  open,
  onClose,
  timezone,
  onApply
}: {
  open: boolean;
  onClose: () => void;
  timezone: string;
  onApply: (result: ScanResult) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [imageName, setImageName] = useState('');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);

  function reset() {
    setText('');
    setImage(null);
    setImageName('');
    setError('');
    setResult(null);
    setProvider(null);
    setDemo(false);
  }

  function close() {
    if (scanning) return;
    onClose();
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose an image file — JPG, PNG or WebP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error('That image is over 4 MB. Try a smaller photo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImage(reader.result);
        setImageName(file.name);
        setResult(null);
      }
    };
    reader.onerror = () => toast.error('Could not read that image. Try another one.');
    reader.readAsDataURL(file);
  }

  async function scan() {
    if (!text.trim() && !image) {
      setError('Paste the invitation text or upload a photo first.');
      return;
    }
    setError('');
    setScanning(true);
    try {
      const response = await fetch('/api/ai/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim(), image: image ?? undefined })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Could not read that invitation.');
      setResult(payload.result as ScanResult);
      setProvider(payload.provider ?? null);
      setDemo(Boolean(payload.demo));
      toast.success('Invitation read. Check the details below.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not read that invitation.';
      setError(message);
      toast.error(message);
    } finally {
      setScanning(false);
    }
  }

  function apply() {
    if (!result) return;
    onApply(result);
    toast.success('Details added to your invitation.', {
      description: 'Everything is editable — check names, dates and venues before publishing.'
    });
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="AI Atelier"
      description="Paste a WhatsApp invitation or upload a photograph. Katha reads the details and drafts the words — you keep the final say."
      size="lg"
    >
      <div className="space-y-5">
        <div className="flex items-center gap-2 border border-line bg-paper px-3 py-2.5">
          <Sparkles className="h-4 w-4 shrink-0 text-vermilion" />
          <p className="text-[11px] leading-relaxed text-ink-soft">
            Works with English and Hinglish invitations. Names, dates and venues are extracted; nothing is
            invented.
          </p>
          <Badge tone={demo ? 'gold' : 'green'} className="ml-auto shrink-0">
            {demo ? 'Offline parser' : 'AI live'}
          </Badge>
        </div>

        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_220px]">
          <div>
            <Label htmlFor="ai-text" hint={`${text.length}/6000`}>
              Invitation text
            </Label>
            <textarea
              id="ai-text"
              value={text}
              onChange={(event) => {
                setText(event.target.value.slice(0, 6000));
                setResult(null);
                setError('');
              }}
              className="input min-h-[160px] resize-y text-[13px] leading-relaxed"
              placeholder={`You are invited to the wedding of\nAarav & Meher\n14 December 2026, 7 pm\nRambagh Palace, Jaipur`}
            />
          </div>

          <div>
            <Label htmlFor="ai-image" hint="Optional">
              Invitation photo
            </Label>
            <input
              ref={fileRef}
              id="ai-image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => handleFile(event.target.files?.[0])}
            />
            {image ? (
              <div className="relative overflow-hidden border border-line bg-paper">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="Invitation to scan" className="h-[160px] w-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setImage(null);
                    setImageName('');
                    if (fileRef.current) fileRef.current.value = '';
                  }}
                  className="absolute right-2 top-2 grid h-7 w-7 place-items-center border border-line bg-paper-light/90 text-ink-soft hover:text-vermilion"
                  aria-label="Remove image"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex h-[160px] w-full flex-col items-center justify-center gap-2 border border-dashed border-line bg-paper text-center transition-colors hover:border-ink/40 hover:bg-paper-deep/40"
              >
                <ImagePlus className="h-5 w-5 text-ink-faint" />
                <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-soft">
                  Upload a photo
                </span>
                <span className="text-[9px] text-ink-faint">JPG, PNG or WebP · under 4 MB</span>
              </button>
            )}
            {imageName ? (
              <p className="mt-1.5 truncate font-mono text-[7px] uppercase tracking-[0.08em] text-ink-faint">
                {imageName}
              </p>
            ) : null}
            <FieldHint>Cropped or angled photos are fine — we read the whole frame.</FieldHint>
          </div>
        </div>

        {error ? <p className="border border-vermilion/30 bg-vermilion/[0.04] px-3 py-2 text-[11px] text-vermilion">{error}</p> : null}

        {result ? (
          <div className="border border-line bg-paper-light">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-faint">
                What Katha read
              </p>
              <div className="flex items-center gap-2">
                <Badge tone={result.confidence === 'high' ? 'green' : result.confidence === 'medium' ? 'gold' : 'neutral'}>
                  {result.confidence} confidence
                </Badge>
                {provider ? (
                  <span className="font-mono text-[7px] uppercase tracking-[0.08em] text-ink-faint">{provider}</span>
                ) : null}
              </div>
            </div>
            <dl className="grid gap-x-6 gap-y-3 px-4 py-4 sm:grid-cols-2">
              <div>
                <dt className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">Title</dt>
                <dd className="mt-0.5 text-[12px] font-medium">{result.title || '—'}</dd>
              </div>
              <div>
                <dt className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">Occasion</dt>
                <dd className="mt-0.5 text-[12px]">{eventTypeLabel(result.type)}</dd>
              </div>
              <div>
                <dt className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">Hosts</dt>
                <dd className="mt-0.5 text-[12px]">{result.hosts.length ? result.hosts.join(', ') : '—'}</dd>
              </div>
              <div>
                <dt className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">When</dt>
                <dd className="mt-0.5 text-[12px]">
                  {result.startsAt
                    ? `${formatEventDate(result.startsAt, timezone)} · ${formatEventTime(result.startsAt, timezone)}`
                    : 'Not found'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="font-mono text-[7px] uppercase tracking-[0.12em] text-ink-faint">Where</dt>
                <dd className="mt-0.5 text-[12px]">
                  {[result.venueName, result.address, result.city].filter(Boolean).join(', ') || 'Not found'}
                </dd>
              </div>
            </dl>
            {result.notes.length ? (
              <ul className="border-t border-line px-4 py-3">
                {result.notes.map((note) => (
                  <li key={note} className="flex items-start gap-1.5 py-0.5 text-[10px] leading-relaxed text-ink-faint">
                    <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-marigold" />
                    {note}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <button
            type="button"
            onClick={reset}
            className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint underline underline-offset-2 transition-colors hover:text-vermilion"
          >
            Clear and start again
          </button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={close} disabled={scanning}>
              Cancel
            </Button>
            {result ? (
              <Button variant="vermilion" onClick={apply}>
                <Wand2 className="h-3.5 w-3.5" /> Use these details
              </Button>
            ) : (
              <Button variant="vermilion" onClick={scan} loading={scanning} disabled={!text.trim() && !image}>
                {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {scanning ? 'Reading…' : 'Read invitation'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
