import { useEffect, useState } from 'react';
import { useLang } from '../i18n';

/* below 1024 the footer columns are collapsible rows; on desktop they are always open
   (a closed <details> does not render its children, whatever the child's own display) */
function useDesktop() {
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)');
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

export default function Footer() {
  const { c: dict } = useLang();
  const d = dict.footer;
  const brand = dict.brand;
  const desktop = useDesktop();
  return (
    <footer id="footer" className="site-footer">
      <div className="wrap wrap-7xl footer-top">
        <div className="footer-brand">
          <div className="footer-mark">
            <img src="/art/logo.svg" alt="" width={40} height={40} />
            <span className="font-cormorant">{d.wordmark}</span>
          </div>
          <p className="font-poppins">{brand.description}</p>
          <p className="footer-contact-label font-montserrat">{d.contactLabel}</p>
          <p className="footer-contact font-poppins">{d.contact}</p>
          <p className="footer-contact-label font-montserrat footer-channels-title">{d.channelsTitle}</p>
          <div className="footer-channels">
            {d.channels.map((c) => (
              <span key={c} className="footer-channel font-poppins">{c}</span>
            ))}
          </div>
          <p className="footer-channels-note font-poppins">{d.channelsNote}</p>
        </div>

        <div className="footer-cols">
          {d.columns.map((col) => (
            <details key={col.title} className="footer-col" open={desktop}>
              <summary className="footer-title font-montserrat">
                <span>{col.title}</span>
                <svg className="footer-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              </summary>
              {col.links.map(([label, href]) => {
                if (!label || !href) return null;
                return <a key={label} className="font-poppins" href={href}>{label}</a>;
              })}
            </details>
          ))}
        </div>
      </div>

      <div className="wrap wrap-7xl footer-small">
        <p className="font-poppins">{d.small}</p>
      </div>
    </footer>
  );
}
