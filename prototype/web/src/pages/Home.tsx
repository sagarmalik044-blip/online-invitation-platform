import type { ComponentType } from 'react';
import { config } from '../app/i18n';
import { Journey } from '../sections/Journey';
import { Intro } from '../sections/Intro';
import { Featured } from '../sections/Featured';
import { Footer } from '../sections/Footer';
import { KeepScrolling } from '../sections/KeepScrolling';

/**
 * Home sections in the order the config lists them. Keys without a component yet
 * (capabilities, stepInto, closingCta: next run) render nothing.
 */
const SECTIONS: Record<string, ComponentType> = {
  journey: Journey,
  intro: Intro,
  featured: Featured,
};

export function Home() {
  return (
    <>
      {config.home.sections.map((key) => {
        const S = SECTIONS[key];
        return S ? <S key={key} /> : null;
      })}
      <Footer />
      <KeepScrolling />
    </>
  );
}
