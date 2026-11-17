import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { gsap } from 'gsap';
import { config, fill, localePath, useLang } from '../app/i18n';
import { TLink } from './TLink';
import { useTier } from '../app/useTier';

/**
 * Language switcher (FR-EXP-07): a button "Language: <endonym>. Change language" opening a list.
 * English and Hindi are real locale links; the other launch languages are listed by endonym and marked
 * as not yet in the prototype. Arrow keys move, Enter activates, Escape closes and returns focus.
 * Glows twice at the start of a visit, then stays still (off on the static tier).
 */
export function LanguageSwitcher() {
  const { lang, c, bare } = useLang();
  const { tier } = useTier();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const current = config.languages.find((l) => l.code === lang);
  const [glow] = useState(() => {
    try {
      if (sessionStorage.getItem('ih.glow')) return false;
      sessionStorage.setItem('ih.glow', '1');
    } catch {
      /* ignore */
    }
    return true;
  });

  useEffect(() => {
    if (!open) return;
    const el = list.current;
    if (el && tier !== 'static') gsap.fromTo(el, { opacity: 0, scale: 0.96, y: -6 }, { opacity: 1, scale: 1, y: 0, duration: 0.24, ease: 'power3.out' });
    const first = el?.querySelector<HTMLElement>('[aria-current="true"]') ?? el?.querySelector<HTMLElement>('[role="menuitem"]');
    first?.focus();
    const onDoc = (e: PointerEvent) => {
      if (!el?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDoc);
    return () => document.removeEventListener('pointerdown', onDoc);
  }, [open, tier]);

  const onKey = (e: KeyboardEvent) => {
    const items = Array.from(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      btn.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    } else if ((e.key === 'Enter' || e.key === ' ') && (document.activeElement as HTMLElement)?.getAttribute('aria-disabled') === 'true') {
      e.preventDefault();
    }
  };

  if (!config.features.languageSwitcher) return null;
  return (
    <div className="lang">
      <button
        ref={btn}
        type="button"
        className={`pill pill-ghost lang-btn${glow && config.features.languageGlow && tier !== 'static' ? ' lang-glow' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={fill(c.a11y.language, { name: current?.endonym ?? lang })}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3Z" />
        </svg>
        <span lang={lang}>{current?.endonym}</span>
      </button>
      {open && (
        <div ref={list} id={id} className="lang-list" role="menu" aria-label={c.a11y.languageList} onKeyDown={onKey} data-surface="light" data-surface-local="">
          {config.languages.map((l) =>
            l.available ? (
              <TLink
                key={l.code}
                to={localePath(l.code, bare)}
                role="menuitem"
                lang={l.code}
                className="lang-item"
                aria-current={l.code === lang ? 'true' : undefined}
                onClick={() => setOpen(false)}
              >
                <span>{l.endonym}</span>
                {l.code === lang && (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="m5 12 5 5L20 7" />
                  </svg>
                )}
              </TLink>
            ) : (
              <span key={l.code} role="menuitem" tabIndex={-1} aria-disabled="true" className="lang-item">
                <span lang={l.code}>{l.endonym}</span>
                <small>{c.a11y.notYet}</small>
              </span>
            ),
          )}
        </div>
      )}
    </div>
  );
}
