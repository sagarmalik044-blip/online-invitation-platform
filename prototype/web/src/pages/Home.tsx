import type { ComponentType } from 'react';
import { config } from '../app/i18n';
import { Journey } from '../sections/Journey';
import { Intro } from '../sections/Intro';
import { Featured } from '../sections/Featured';
import { Capabilities } from '../sections/Capabilities';
import { HowItWorks } from '../sections/HowItWorks';
import { Collections } from '../sections/Collections';
import { Customise } from '../sections/Customise';
import { Personalise } from '../sections/Personalise';
import { Gifts } from '../sections/Gifts';
import { Gallery } from '../sections/Gallery';
import { Ai } from '../sections/Ai';
import { Testimonials } from '../sections/Testimonials';
import { StepInto } from '../sections/StepInto';
import { Faq } from '../sections/Faq';
import { ClosingCta } from '../sections/ClosingCta';
import { Footer } from '../sections/Footer';
import { KeepScrolling } from '../sections/KeepScrolling';
import '../sections/home.css';

/**
 * Home sections in the order the config lists them (`home.sections`). Keys without a component yet
 * render nothing.
 */
const SECTIONS: Record<string, ComponentType> = {
  journey: Journey,
  intro: Intro,
  featured: Featured,
  capabilities: Capabilities,
  how: HowItWorks,
  collections: Collections,
  customise: Customise,
  ai: Ai,
  personalise: Personalise,
  gifts: Gifts,
  gallery: Gallery,
  testimonials: Testimonials,
  faq: Faq,
  stepInto: StepInto,
  closingCta: ClosingCta,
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
