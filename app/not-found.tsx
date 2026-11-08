import Link from 'next/link';
import { Wordmark } from '@/components/brand/wordmark';
import { BrandLink } from '@/components/ui/button-link';

export default function NotFound() {
  return (
    <main id="main" className="relative flex min-h-screen flex-col overflow-hidden">
      <div className="shell flex h-24 items-center">
        <Wordmark showTagline />
      </div>
      <div className="shell relative flex flex-1 items-center py-16">
        <div className="grid w-full gap-12 lg:grid-cols-[1fr_0.8fr] lg:items-center">
          <div>
            <p className="eyebrow">404 · A page missing from the story</p>
            <h1 className="mt-6 text-[clamp(4rem,12vw,10rem)] leading-[0.8] tracking-[-0.06em]">
              This page
              <br />
              <span className="italic-accent text-vermilion">left the party.</span>
            </h1>
            <p className="mt-7 max-w-md text-sm leading-relaxed text-ink-soft">
              The link may have changed, the invitation may still be a draft, or someone spilled
              chai on the guest list. Let’s get you somewhere useful.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <BrandLink href="/" variant="vermilion">
                Back to Katha
              </BrandLink>
              <BrandLink href="/templates" variant="outline">
                Browse templates
              </BrandLink>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-sm">
            <div className="arch relative aspect-[3/4] overflow-hidden border border-line bg-paper-light">
              <div className="absolute inset-0 jaali-grid opacity-30" />
              <div className="absolute inset-x-0 top-0 flex justify-center pt-10">
                <span className="font-devanagari text-7xl text-vermilion/70">क्ष</span>
              </div>
              <div className="absolute inset-x-8 bottom-10 text-center">
                <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-faint">A small detour</p>
                <p className="mt-3 font-display text-3xl leading-tight">Every story has a wrong turn.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="shell border-t border-line py-6">
        <Link href="/faq" className="link-underline font-mono text-[10px] uppercase tracking-[0.16em] text-ink-soft">
          Need help? Read the FAQ
        </Link>
      </div>
    </main>
  );
}
