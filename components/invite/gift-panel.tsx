'use client';

import { useState } from 'react';
import { Gift, Heart, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { InviteViewModel } from '@/lib/invite';
import { loadRazorpayCheckout } from '@/lib/razorpay-client';

const PRESETS = [501, 1100, 2100, 5100];

export function GiftPanel({ data }: { data: InviteViewModel }) {
  const p = data.template.palette;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(2100);
  const [custom, setCustom] = useState('');
  const [name, setName] = useState(data.guest?.name ?? '');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<{ demo: boolean } | null>(null);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    const rupees = custom ? Number(custom) : amount;
    if (!rupees || rupees < 100) {
      setError('Choose a gift of at least ₹100.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/gifts/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shareSlug: data.invitation.shareSlug,
          guestName: name || data.guest?.name || 'A well-wisher',
          amountCents: Math.round(rupees * 100),
          message: note
        })
      });
      const payload = (await res.json()) as {
        error?: string;
        demo?: boolean;
        keyId?: string;
        order?: { id: string; amount: number; currency: string };
        giftId?: string;
      };
      if (!res.ok) throw new Error(payload.error || 'Could not start the gift.');

      if (payload.demo) {
        setSuccess({ demo: true });
        toast.success('Demo gift recorded — no money moved');
        return;
      }

      if (!payload.order || !payload.keyId) throw new Error('Payment could not be started.');
      const ready = await loadRazorpayCheckout();
      if (!ready || !window.Razorpay) throw new Error('Could not load Razorpay checkout.');

      const checkout = new window.Razorpay({
        key: payload.keyId,
        amount: payload.order.amount,
        currency: payload.order.currency,
        name: 'Katha',
        description: `A gift for ${data.event.title}`,
        order_id: payload.order.id,
        prefill: { name: name || data.guest?.name || '', contact: '' },
        notes: { giftId: payload.giftId ?? '' },
        theme: { color: p.accent },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verify = await fetch('/api/gifts/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
                giftId: payload.giftId
              })
            });
            if (!verify.ok) throw new Error('Payment verification failed.');
            setSuccess({ demo: false });
            toast.success('Your gift has reached the hosts');
          } catch {
            toast.error('Payment received, but verification is delayed. The hosts will see it shortly.');
          }
        },
        modal: {
          ondismiss: () => setLoading(false)
        }
      });
      checkout.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the gift.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative overflow-hidden p-6 md:p-10" style={{ background: p.deep, color: p.bg }}>
      <div
        aria-hidden
        className="absolute -right-16 -top-24 h-72 w-72 rounded-full border"
        style={{ borderColor: `${p.accent2}44` }}
      />
      <div
        aria-hidden
        className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full"
        style={{ background: p.accent, opacity: 0.18 }}
      />
      <div className="relative z-10 grid gap-8 md:grid-cols-[1.1fr_0.9fr] md:items-center">
        <div>
          <span className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em]" style={{ color: p.accent2 }}>
            <Gift className="h-3.5 w-3.5" aria-hidden />
            Gifting, if you wish
          </span>
          <h3 className="invite-display mt-4 text-[clamp(1.9rem,4vw,3rem)] leading-[1.02]">
            Some guests bring flowers. Some bring a little something more.
          </h3>
          <p className="invite-body mt-4 max-w-md text-[13px] leading-relaxed" style={{ color: `${p.bg}C9` }}>
            Your presence is the gift. But if you would like to contribute to the couple’s next
            chapter, you can send a token of love securely here.
          </p>
        </div>

        <div className="border p-5 md:p-6" style={{ borderColor: `${p.bg}26`, background: `${p.bg}08` }}>
          {success ? (
            <div className="py-4 text-center">
              <span
                className="mx-auto grid h-12 w-12 place-items-center rounded-full"
                style={{ background: p.accent2, color: p.deep }}
              >
                <Heart className="h-5 w-5" aria-hidden />
              </span>
              <p className="invite-display mt-4 text-2xl">With gratitude.</p>
              <p className="mt-2 text-[11px] leading-relaxed" style={{ color: `${p.bg}B8` }}>
                {success.demo
                  ? 'This was a demo gift. No money moved and no receipt was issued.'
                  : 'Your gift has been recorded. The hosts will receive a confirmation.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSuccess(null);
                  setOpen(false);
                }}
                className="mt-5 border px-4 py-2 font-mono text-[9px] uppercase tracking-[0.15em]"
                style={{ borderColor: `${p.bg}44` }}
              >
                Close
              </button>
            </div>
          ) : !open ? (
            <>
              <p className="font-mono text-[9px] uppercase tracking-[0.16em]" style={{ color: `${p.bg}99` }}>
                Send a token of love
              </p>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="mt-4 flex w-full items-center justify-between gap-3 border px-4 py-4 text-left transition-colors"
                style={{ borderColor: `${p.bg}3A` }}
              >
                <span className="flex items-center gap-3">
                  <Heart className="h-4 w-4" aria-hidden style={{ color: p.accent2 }} />
                  <span className="font-display text-lg">Open the gift envelope</span>
                </span>
                <span aria-hidden style={{ color: p.accent2 }}>→</span>
              </button>
              <p className="mt-3 text-[10px] leading-relaxed" style={{ color: `${p.bg}80` }}>
                Secure payments · A 5% platform fee applies · No account needed
              </p>
            </>
          ) : (
            <form onSubmit={submit}>
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-[9px] uppercase tracking-[0.16em]" style={{ color: p.accent2 }}>
                  A gift for {data.event.hosts[0] ?? 'the hosts'}
                </p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="text-[10px] underline underline-offset-2"
                  style={{ color: `${p.bg}99` }}
                >
                  Cancel
                </button>
              </div>

              <div className="mt-4 grid grid-cols-4 gap-2">
                {PRESETS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setAmount(value);
                      setCustom('');
                    }}
                    aria-pressed={amount === value && !custom}
                    className="border py-2 font-mono text-[10px] tracking-[0.04em] transition-colors"
                    style={{
                      borderColor: amount === value && !custom ? p.accent2 : `${p.bg}33`,
                      background: amount === value && !custom ? `${p.accent2}22` : 'transparent'
                    }}
                  >
                    ₹{value.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>

              <div className="mt-3 grid gap-3">
                <label className="block">
                  <span className="sr-only">Custom amount in rupees</span>
                  <input
                    value={custom}
                    onChange={(event) => setCustom(event.target.value.replace(/[^\d]/g, ''))}
                    inputMode="numeric"
                    placeholder="Or enter another amount (₹)"
                    className="w-full border-b bg-transparent px-0 py-2 text-sm placeholder:text-current/40 focus:outline-none"
                    style={{ borderColor: `${p.bg}44`, color: p.bg }}
                  />
                </label>
                <label className="block">
                  <span className="sr-only">Your name</span>
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Your name"
                    required
                    className="w-full border-b bg-transparent px-0 py-2 text-sm placeholder:text-current/40 focus:outline-none"
                    style={{ borderColor: `${p.bg}44`, color: p.bg }}
                  />
                </label>
                <label className="block">
                  <span className="sr-only">A note</span>
                  <input
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="A note for the hosts (optional)"
                    maxLength={300}
                    className="w-full border-b bg-transparent px-0 py-2 text-sm placeholder:text-current/40 focus:outline-none"
                    style={{ borderColor: `${p.bg}44`, color: p.bg }}
                  />
                </label>
              </div>

              {error ? <p className="mt-3 text-[11px]" style={{ color: p.accent2 }}>{error}</p> : null}

              <button
                type="submit"
                disabled={loading}
                className="mt-5 flex w-full items-center justify-center gap-2 px-4 py-3 font-mono text-[10px] uppercase tracking-[0.16em] disabled:opacity-60"
                style={{ background: p.accent2, color: p.deep }}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Gift className="h-4 w-4" aria-hidden />}
                {loading ? 'Opening…' : 'Continue to payment'}
              </button>
              <p className="mt-2 text-center text-[9px] leading-relaxed" style={{ color: `${p.bg}73` }}>
                Demo mode records the gesture without charging. Connect Razorpay in settings to go live.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
