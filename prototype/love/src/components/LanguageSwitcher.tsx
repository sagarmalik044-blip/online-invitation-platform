import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { LANGUAGES, preloadLang, useLang, type LangCode } from '../i18n';
import { fill } from '../lib/text';

const GLOW_KEY = 'ih.lang-glow';

/* OD-10 / OD-10a — the sticky language switcher that lives in the sticky header on every
   screen. Shows the current language endonym; opens a dialog with a listbox of the seven
   launch languages in their own script; one click switches the dictionary with no reload and
   sets documentElement.lang; the choice is remembered in localStorage.

   Keyboard: Enter/Space or ArrowDown on the button opens the list and moves focus into it;
   ArrowUp/ArrowDown cycle the options, Home/End jump, Enter/Space chooses, Tab/Shift+Tab stay
   inside the dialog (focus trap over the close button + the seven options), Escape or the
   close button closes and returns focus to the button; a click outside also closes.

   OD-10a glow: the button glows briefly once at the start of a visit (sessionStorage), and
   never under prefers-reduced-motion. */
export default function LanguageSwitcher() {
  const { lang, c, setLang } = useLang();
  const ui = c.switcher;
  const [open, setOpen] = useState(false);
  const [glow, setGlow] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogId = useId();
  const titleId = `${dialogId}-title`;
  const listId = `${dialogId}-list`;
  const current = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0]!;

  // OD-10a: glow once per visit; skipped under reduced motion.
  useEffect(() => {
    let first = true;
    try {
      if (sessionStorage.getItem(GLOW_KEY)) first = false;
      else sessionStorage.setItem(GLOW_KEY, '1');
    } catch {
      /* storage blocked: glow once per page load */
    }
    if (!first || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setGlow(true);
  }, []);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  const choose = useCallback(
    (code: LangCode) => {
      setOpen(false);
      void setLang(code);
      btnRef.current?.focus();
    },
    [setLang],
  );

  useEffect(() => {
    if (!open) return;
    const el = popRef.current;
    const selected = el?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]');
    (selected ?? el?.querySelector<HTMLElement>('[role="option"]'))?.focus();

    const onDocKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close(true);
      }
    };
    const onDocPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!popRef.current?.contains(t) && !btnRef.current?.contains(t)) close(false);
    };
    document.addEventListener('keydown', onDocKey, true);
    document.addEventListener('pointerdown', onDocPointer);
    return () => {
      document.removeEventListener('keydown', onDocKey, true);
      document.removeEventListener('pointerdown', onDocPointer);
    };
  }, [open, close]);

  const onPopKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(popRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    if (!items.length) return;
    const active = document.activeElement as HTMLElement | null;
    const i = active ? items.indexOf(active) : -1;
    if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (i >= 0) {
        e.preventDefault();
        const code = items[i]?.dataset.code as LangCode | undefined;
        if (code) choose(code);
      }
    } else if (e.key === 'Tab') {
      // focus trap: the close button + the seven options, in DOM order
      e.preventDefault();
      const list = [closeRef.current, ...items].filter((x): x is HTMLElement => !!x);
      const pos = active ? list.indexOf(active) : -1;
      const next = e.shiftKey ? (pos <= 0 ? list.length - 1 : pos - 1) : pos === -1 || pos === list.length - 1 ? 0 : pos + 1;
      list[next]?.focus();
    }
  };

  return (
    <div className="lang">
      <button
        ref={btnRef}
        type="button"
        className={`lang-btn lang-btn-header${glow ? ' is-glow' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={dialogId}
        aria-label={fill(ui.label, { name: current.endonym })}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        onAnimationEnd={() => setGlow(false)}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3Z" />
        </svg>
        <span className="lang-btn-name font-poppins" lang={lang}>{current.endonym}</span>
        <svg className="lang-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          ref={popRef}
          id={dialogId}
          className="lang-pop"
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          onKeyDown={onPopKey}
        >
          <div className="lang-pop-head">
            <p id={titleId} className="lang-pop-title font-montserrat">{ui.list}</p>
            <button ref={closeRef} type="button" className="lang-close" aria-label={ui.close} onClick={() => close(true)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <ul id={listId} className="lang-listbox" role="listbox" aria-label={ui.list}>
            {LANGUAGES.map((l) => (
              <li
                key={l.code}
                role="option"
                tabIndex={-1}
                aria-selected={l.code === lang}
                data-code={l.code}
                lang={l.code}
                className={`lang-option font-poppins${l.code === lang ? ' is-current' : ''}`}
                onClick={() => choose(l.code)}
                onPointerEnter={() => preloadLang(l.code)}
                onFocus={() => preloadLang(l.code)}
              >
                <span className="lang-option-endonym">{l.endonym}</span>
                {l.code === lang && (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m5 12 5 5L20 7" />
                  </svg>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
