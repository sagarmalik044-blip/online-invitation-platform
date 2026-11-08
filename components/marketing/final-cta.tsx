import { BrandLink } from '@/components/ui/button-link';
import { PetalField, OrnamentDivider } from '@/components/art/template-art';
import { ArrowUpRight } from 'lucide-react';

export function FinalCta() {
  return (
    <section className="relative overflow-hidden bg-ink text-paper-light">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.06]">
        <div className="absolute left-1/2 top-0 h-[560px] w-[780px] -translate-x-1/2 rounded-b-[390px] border border-paper" />
        <div className="absolute left-1/2 top-10 h-[600px] w-[660px] -translate-x-1/2 rounded-b-[330px] border border-paper" />
      </div>
      <PetalField color="#E7A23A" opacity={0.35} />
      <div className="shell relative z-10 flex flex-col items-center py-20 text-center md:py-28">
        <span className="font-devanagari text-3xl text-marigold">कथा</span>
        <p className="mt-6 font-mono text-[9px] uppercase tracking-[0.24em] text-paper/45">
          Every celebration has a story
        </p>
        <h2 className="mt-5 max-w-4xl font-display text-[clamp(3rem,8vw,7rem)] leading-[0.88] tracking-[-0.055em]">
          Give yours a<br />
          <span className="italic-accent text-marigold">better link.</span>
        </h2>
        <p className="mt-6 max-w-md text-[13px] leading-relaxed text-paper/55">
          Start free with 25 guests. Make it yours in an afternoon. Change it right up to the
          pheras, the cake, or the first toast.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <BrandLink href="/signup" variant="vermilion" size="lg">
            Create your invitation <ArrowUpRight className="h-4 w-4" />
          </BrandLink>
          <BrandLink
            href="/i/aarav-weds-meher-demo"
            variant="outline"
            size="lg"
            className="border-paper/25 text-paper-light hover:bg-paper-light hover:text-ink"
          >
            Walk through a live invite
          </BrandLink>
        </div>
        <div className="mt-12 w-40">
          <OrnamentDivider color="#E7A23A" />
        </div>
        <p className="mt-6 font-mono text-[8px] uppercase tracking-[0.16em] text-paper/30">
          No credit card · No guest downloads · Made in India
        </p>
      </div>
    </section>
  );
}
