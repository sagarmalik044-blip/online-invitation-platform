import Header from './components/Header';
import Hero from './components/Hero';
import Templates from './components/Templates';
import Inside from './components/Inside';
import Languages from './components/Languages';
import Shagun from './components/Shagun';
import Story from './components/Story';
import Guide from './components/Guide';
import Capabilities from './components/Capabilities';
import Customise from './components/Customise';
import Personalise from './components/Personalise';
import Gifts from './components/Gifts';
import Gallery from './components/Gallery';
import Plans from './components/Plans';
import Atelier from './components/Atelier';
import Reviews from './components/Reviews';
import Comparison from './components/Comparison';
import Faq from './components/Faq';
import Footer from './components/Footer';
import { useEffect } from 'react';

/* One page, no router (OD-32): the marketing page stands alone. Every path renders it —
   an old invitation link included; in-page links are plain `#section` anchors.
   Title and meta description follow the active language in LangProvider (src/i18n.tsx).
   LOVE-11 (OD-36) adds the detailed guide and its restored LOVE-style blocks between the
   pinned story and the plans: guide, capabilities, customise, personalise, gifts, gallery. */
export default function App() {
  useEffect(() => {
    const hash = window.location.hash;
    if (hash) {
      window.requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, []);

  return (
    <>
      <Header />
      <main id="top">
        <Hero />
        <Templates />
        <Inside />
        <Languages />
        <Shagun />
        <Story />
        <Guide />
        <Capabilities />
        <Customise />
        <Personalise />
        <Gifts />
        <Gallery />
        <Plans />
        <Atelier />
        <Reviews />
        <Comparison />
        <Faq />
      </main>
      <Footer />
    </>
  );
}
