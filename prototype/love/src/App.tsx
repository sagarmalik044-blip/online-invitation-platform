import Header from './components/Header';
import Hero from './components/Hero';
import Templates from './components/Templates';
import Inside from './components/Inside';
import Languages from './components/Languages';
import Shagun from './components/Shagun';
import Story from './components/Story';
import Plans from './components/Plans';
import Atelier from './components/Atelier';
import Reviews from './components/Reviews';
import Comparison from './components/Comparison';
import Faq from './components/Faq';
import Footer from './components/Footer';
import site from './content/site.json';
import { useEffect } from 'react';

/* One page, no router (OD-32): the marketing page stands alone. Every path renders it —
   an old invitation link included; in-page links are plain `#section` anchors. */
export default function App() {
  useEffect(() => {
    document.title = site.brand.metaTitle;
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
