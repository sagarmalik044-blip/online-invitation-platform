'use client';
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { HinduWeddingExperience } from '@/src/3d/HinduWeddingExperience';

gsap.registerPlugin(ScrollTrigger);

// Core 3D scroll engine: Lenis smooth scroll + GSAP ScrollTrigger drives R3F camera.
export function ScrollEngine({ sections }: { sections: { title: string; body: string }[] }) {
  const [progress, setProgress] = useState(0);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const lenis = new Lenis({ smoothWheel: true });
    const raf = (t: number) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: container.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 1,
        onUpdate: (self) => setProgress(self.progress)
      });
    }, container);
    return () => { ctx.revert(); lenis.destroy(); };
  }, []);

  return (
    <div ref={container} className="relative">
      <div className="sticky top-0 h-screen">
        <HinduWeddingExperience progress={progress} />
        <div className="absolute inset-0 pointer-events-none flex items-end p-8">
          <p className="text-luxury-ivory/80 text-sm">Scroll-driven 3D · progress {Math.round(progress * 100)}%</p>
        </div>
      </div>
      {sections.map((s, i) => (
        <section key={i} className="min-h-screen flex items-center justify-center p-10">
          <div className="max-w-xl bg-black/50 backdrop-blur p-8 rounded-2xl border border-luxury-gold/30">
            <h2 className="font-serif text-3xl text-luxury-gold">{s.title}</h2>
            <p className="text-luxury-ivory mt-3">{s.body}</p>
          </div>
        </section>
      ))}
    </div>
  );
}
