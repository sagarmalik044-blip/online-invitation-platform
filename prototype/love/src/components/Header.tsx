import { useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n';
import { fill } from '../lib/text';
import LanguageSwitcher from './LanguageSwitcher';

export default function Header() {
  const { c } = useLang();
  const a11y = c.header.aria;
  const brandHome = fill(a11y.home, { brand: c.brand.name });
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const first = panelRef.current?.querySelector<HTMLAnchorElement>('a');
    first?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="site-header">
      <div className="wrap wrap-7xl header-inner">
        <a className="brand" href="#top" aria-label={brandHome}>
          <img className="brand-mark" src="/art/logo.svg" alt="" width={40} height={40} />
          <span className="brand-word font-cormorant">{c.brand.wordmark}</span>
        </a>

        {/* nav + sticky language switcher (OD-10 / OD-10a) + mobile menu button */}
        <div className="header-end">
          <nav className="site-nav" aria-label={a11y.primaryNav}>
            {c.nav.map((item) => (
              <a key={item.href} href={item.href}>
                {item.label}
              </a>
            ))}
          </nav>

          <LanguageSwitcher />

          <button
            ref={btnRef}
            type="button"
            className="menu-btn"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? a11y.closeMenu : a11y.openMenu}
            onClick={() => setOpen((v) => !v)}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
            </svg>
          </button>
        </div>
      </div>

      <div id="mobile-menu" ref={panelRef} className="menu-sheet" hidden={!open}>
        <nav aria-label={a11y.menu}>
          {c.nav.map((item) => (
            <a key={item.href} href={item.href} onClick={() => setOpen(false)}>
              {item.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
