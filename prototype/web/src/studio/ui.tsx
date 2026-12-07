import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import en from './content/en.json';
import hi from './content/hi.json';
import languages from '../config/languages.json';
import { fill, LANG_INFO, locale, type Lang } from '../invite/model';

export type StudioWords = typeof en;
/**
 * The studio's words per interface language. English and Hindi ship with the page; the other launch languages are
 * fetched when chosen (`loadStudioWords`), and read English until then (B7).
 */
export const STUDIO_WORDS: Record<Lang, StudioWords> = { en, hi: hi as StudioWords, mr: en, gu: en, bn: en, ta: en, te: en };
const LOADERS: Partial<Record<Lang, () => Promise<{ default: unknown }>>> = {
  mr: () => import('./content/mr.json'),
  gu: () => import('./content/gu.json'),
  bn: () => import('./content/bn.json'),
  ta: () => import('./content/ta.json'),
  te: () => import('./content/te.json'),
};
const loaded = new Set<Lang>(['en', 'hi']);
export async function loadStudioWords(lang: Lang): Promise<void> {
  const load = LOADERS[lang];
  if (!load || loaded.has(lang)) return;
  try {
    STUDIO_WORDS[lang] = { ...en, ...((await load()).default as Partial<StudioWords>) };
    loaded.add(lang);
  } catch {
    /* offline: the studio reads English */
  }
}
/** the languages the studio's interface offers (src/config/languages.json) */
export const UI_LANGS = languages.languages.filter((l) => l.studio).map((l) => l.code as Lang);

/** the interface language: every studio language by its own name; the words load before the switch (B7) */
export function UiLangSelect({ ui, label, onChange }: { ui: Lang; label: string; onChange: (l: Lang) => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  return (
    <span className="st-uilang">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        className="st-btn st-btn--top"
        value={ui}
        disabled={busy}
        onChange={(e) => {
          const next = e.target.value as Lang;
          setBusy(true);
          void loadStudioWords(next).then(() => {
            setBusy(false);
            onChange(next);
          });
        }}
      >
        {UI_LANGS.map((l) => (
          <option key={l} value={l} lang={l}>
            {LANG_INFO[l].endonym}
          </option>
        ))}
      </select>
    </span>
  );
}

/** the studio's words in its current language, and `t` for words with placeholders */
export const WordsCtx = createContext<StudioWords>(en);
export const useWords = () => useContext(WordsCtx);
export const t = (s: string, vals: Record<string, string | number> = {}) => fill(s, vals);

/** a labelled form field with an optional hint and error (the label names the control for screen readers) */
export function Field({
  label,
  hint,
  error,
  children,
  wide = false,
  count,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: (id: string, describedBy: string | undefined) => ReactNode;
  wide?: boolean;
  /** "12/40": shown beside the label, not read out with it */
  count?: string;
}) {
  const id = useId();
  const hintId = hint ? `${id}-h` : undefined;
  const errId = error ? `${id}-e` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`st-field${wide ? ' st-field--wide' : ''}${error ? ' has-error' : ''}`}>
      <span className="st-label-row">
        <label htmlFor={id}>{label}</label>
        {count && (
          <span className="st-chars" aria-hidden="true">
            {count}
          </span>
        )}
      </span>
      {children(id, describedBy)}
      {hint && (
        <p id={hintId} className="st-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} className="st-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** a text input bound to a value; `placeholder` shows the other language's words while empty */
export function Text({
  label,
  value,
  onChange,
  hint,
  error,
  placeholder,
  max = 120,
  type = 'text',
  multiline = false,
  wide = false,
  inputMode,
  autoComplete,
  onBlur,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  hint?: string;
  error?: string | null;
  placeholder?: string;
  max?: number;
  type?: string;
  multiline?: boolean;
  wide?: boolean;
  inputMode?: 'text' | 'tel' | 'email' | 'numeric' | 'url';
  autoComplete?: string;
}) {
  return (
    <Field label={label} hint={hint} error={error} wide={wide} count={type === 'text' && value.length > 0 ? `${value.length}/${max}` : undefined}>
      {(id, d) =>
        multiline ? (
          <textarea id={id} aria-describedby={d} value={value} placeholder={placeholder} maxLength={max} rows={3} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input
            id={id}
            aria-describedby={d}
            aria-invalid={error ? true : undefined}
            type={type}
            value={value}
            placeholder={placeholder}
            maxLength={max}
            inputMode={inputMode}
            autoComplete={autoComplete ?? 'off'}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
          />
        )
      }
    </Field>
  );
}

/** A modal dialog on the native `<dialog>` element: it keeps focus inside, Escape closes it. */
export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const w = useWords();
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`st-dialog${wide ? ' st-dialog--wide' : ''}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="st-dialog-head">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="st-btn st-btn--quiet" onClick={onClose}>
          {w.close}
        </button>
      </div>
      <div className="st-dialog-body">{children}</div>
    </dialog>
  );
}

/** a collapsible group of fields */
export function Group({ title, open = false, children, count }: { title: string; open?: boolean; children: ReactNode; count?: number }) {
  return (
    <details className="st-group" open={open}>
      <summary>
        <span>{title}</span>
        {count != null && <span className="st-count">{count}</span>}
      </summary>
      <div className="st-group-body">{children}</div>
    </details>
  );
}

/** "3 sec", "2 min", "1 hr" in the studio's language */
export function ago(ms: number, lang: Lang) {
  const s = Math.max(1, Math.round(ms / 1000));
  const f = (v: number, unit: 'second' | 'minute' | 'hour') => new Intl.NumberFormat(locale(lang), { style: 'unit', unit, unitDisplay: 'short' }).format(v);
  if (s < 60) return f(s, 'second');
  if (s < 3600) return f(Math.round(s / 60), 'minute');
  return f(Math.round(s / 3600), 'hour');
}

/** date and time for the host's lists (India time) */
export const when = (ms: number, lang: Lang) =>
  new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(ms));
