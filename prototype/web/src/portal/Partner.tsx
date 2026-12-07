import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import en from './content/en.json';
import hi from './content/hi.json';
import config from './config.json';
import catalogue from '../data/catalogue.json';
import marketEn from '../content/market/en.json';
import marketHi from '../content/market/hi.json';
import { QrCode, qrModules } from '../invite/QrCode';
import { PKEYS, cleanCode, readClicks, readPartner, readSales, readSignups, saleState, savePartner, type Partner, type Sale } from './attribution';

type Lang = 'en' | 'hi';
export type PortalWords = typeof en;
const WORDS: Record<Lang, PortalWords> = { en, hi: hi as PortalWords };
const MARKET = { en: marketEn, hi: marketHi as typeof marketEn };
const Ctx = createContext<{ w: PortalWords; lang: Lang }>({ w: en, lang: 'en' });
const useW = () => useContext(Ctx);
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const UPI = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCT = /^[0-9]{6,20}$/;
const linkFor = (code: string) => fill(config.linkBase, { code });
const tryFor = (code: string, to = '') => fill(config.tryBase, { code }) + (to ? `?to=${encodeURIComponent(to)}` : '');
const readSession = () => {
  try {
    return localStorage.getItem(PKEYS.session) === '1';
  } catch {
    return false;
  }
};
const setSession = (on: boolean) => {
  try {
    if (on) localStorage.setItem(PKEYS.session, '1');
    else localStorage.removeItem(PKEYS.session);
  } catch {
    /* blocked storage: the session lasts this page only */
  }
};
const dateText = (ms: number, lang: Lang) => new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(ms));

/** a new partner's code: the letters of the first name and a few random characters (config `code`) */
function makeCode(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? '';
  const letters = (first.normalize('NFKD').replace(/[^A-Za-z]/g, '').toUpperCase() || 'PARTNER').slice(0, config.code.letters);
  const extra = Array.from(crypto.getRandomValues(new Uint8Array(config.code.extra)), (b) => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[b % 32]).join('');
  return cleanCode(letters + extra);
}

/** copy a text and say so for a moment */
function CopyButton({ text, label }: { text: string; label: string }) {
  const { w } = useW();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="st-btn st-btn--small"
      aria-label={`${w.copy}: ${label}`}
      onClick={() => {
        void navigator.clipboard?.writeText(text).catch(() => {});
        setDone(true);
        window.setTimeout(() => setDone(false), 1600);
      }}
    >
      {done ? w.copied : w.copy}
    </button>
  );
}

/** the portal's frame: the brand, the language switch, the way back to the site, the prototype note */
function Shell({ lang, setLang, children, right }: { lang: Lang; setLang: (l: Lang) => void; children: ReactNode; right?: ReactNode }) {
  const w = WORDS[lang];
  return (
    <Ctx.Provider value={{ w, lang }}>
      <div className={`st lang-${lang} pt`}>
        <header className="st-top">
          <div className="st-brand">
            <span className="st-logo" aria-hidden="true" />
            <span className="st-brand-name">{w.appName}</span>
          </div>
          <div className="st-actions">
            {right}
            <a className="st-btn st-btn--top" href={config.siteUrl}>
              {w.toSite}
            </a>
            <button type="button" className="st-btn st-btn--top" lang={lang === 'en' ? 'hi' : 'en'} onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
              {w.uiSwitch}
            </button>
          </div>
        </header>
        <p className="st-proto">{fill(w.protoNote, { host: config.productHost })}</p>
        <main className="st-account pt-main">{children}</main>
      </div>
    </Ctx.Provider>
  );
}

function Err({ id, text }: { id: string; text: string | null }) {
  if (!text) return null;
  return (
    <p id={id} className="st-error" role="alert">
      {text}
    </p>
  );
}

/**
 * Instant sign-up (WIREFRAMES §20; L-12, L-14, FR-INF-01): email with a password or a sign-in link (Facebook in the
 * product), the name, optional social handles, the partner terms and, in the product, a bot check; the code, link and
 * QR come at once. No approval and no documents.
 */
function Signup({ onDone, toLogin }: { onDone: (p: Partner) => void; toLogin: () => void }) {
  const { w } = useW();
  const uid = useId();
  const [useLink, setUseLink] = useState(false);
  const [others, setOthers] = useState<string[]>(['']);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get('name') ?? '').trim();
    const email = String(f.get('email') ?? '').trim();
    const password = String(f.get('password') ?? '');
    const next: Record<string, string> = {};
    if (!name) next.name = w.errName;
    if (!EMAIL.test(email)) next.email = w.errEmail;
    else if (readPartner()?.email.toLowerCase() === email.toLowerCase()) next.email = w.errTaken;
    if (!useLink && password.length < config.passwordMin) next.password = fill(w.errPassword, { n: config.passwordMin });
    const links = others.map((o) => o.trim()).filter(Boolean);
    if (links.some((l) => !/^https:\/\/[^\s]+\.[^\s]+$/.test(l))) next.other = w.errLink;
    if (!f.get('agree')) next.agree = w.errAgree;
    setErrs(next);
    // in the order the fields stand on the page
    const first = ['email', 'password', 'name', 'other', 'agree'].find((k) => next[k]);
    if (first) {
      e.currentTarget.querySelector<HTMLElement>(`[data-f="${first}"]`)?.focus();
      return;
    }
    const p: Partner = {
      name,
      email,
      signIn: useLink ? 'link' : 'password',
      handles: { instagram: String(f.get('instagram') ?? '').trim(), facebook: String(f.get('facebookH') ?? '').trim(), youtube: String(f.get('youtube') ?? '').trim(), other: links },
      code: makeCode(name),
      agreement: { version: config.agreementVersion, at: Date.now() },
      at: Date.now(),
    };
    savePartner(p);
    onDone(p);
  };
  const field = (key: string, label: string, input: ReactNode, hint?: string) => (
    <div className={`st-field${errs[key] ? ' has-error' : ''}`}>
      <label htmlFor={`${uid}-${key}`}>{label}</label>
      {input}
      {hint && (
        <p id={`${uid}-${key}-h`} className="st-hint">
          {hint}
        </p>
      )}
      <Err id={`${uid}-${key}-e`} text={errs[key] ?? null} />
    </div>
  );
  const described = (key: string, hint = false) => [hint ? `${uid}-${key}-h` : '', errs[key] ? `${uid}-${key}-e` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <section className="st-card st-account-card" aria-labelledby={`${uid}-t`}>
      <h1 id={`${uid}-t`} className="st-h2">
        {w.signupTitle}
      </h1>
      <p className="st-hint">{w.signupLead}</p>
      <button type="button" className="st-btn pt-fb" disabled aria-describedby={`${uid}-fb`}>
        {w.facebook}
      </button>
      <p id={`${uid}-fb`} className="st-hint">
        {w.facebookNote}
      </p>
      <p className="pt-or" aria-hidden="true">
        {w.or}
      </p>
      <form className="st-form" noValidate onSubmit={submit}>
        {field('email', w.email, <input id={`${uid}-email`} data-f="email" name="email" type="email" autoComplete="email" maxLength={120} aria-invalid={!!errs.email || undefined} aria-describedby={described('email')} />)}
        {!useLink &&
          field(
            'password',
            w.password,
            <input id={`${uid}-password`} data-f="password" name="password" type="password" autoComplete="new-password" maxLength={128} aria-invalid={!!errs.password || undefined} aria-describedby={described('password', true)} />,
            fill(w.passwordHint, { n: config.passwordMin }),
          )}
        <label className="st-check">
          <input type="checkbox" checked={useLink} onChange={(e) => setUseLink(e.target.checked)} />
          <span>{w.useLink}</span>
        </label>
        {field('name', w.name, <input id={`${uid}-name`} data-f="name" name="name" type="text" autoComplete="name" maxLength={80} aria-invalid={!!errs.name || undefined} aria-describedby={described('name')} />)}
        <fieldset className="st-fieldset">
          <legend>{w.handles}</legend>
          <div className="st-grid2">
            {(['instagram', 'facebookH', 'youtube'] as const).map((k) => (
              <div key={k} className="st-field">
                <label htmlFor={`${uid}-${k}`}>{w[k]}</label>
                <input id={`${uid}-${k}`} name={k} type="text" maxLength={120} autoComplete="off" />
              </div>
            ))}
          </div>
          {others.map((o, i) => (
            <div key={i} className={`st-field${errs.other ? ' has-error' : ''}`}>
              <label htmlFor={`${uid}-other-${i}`}>{w.other}</label>
              <div className="pt-row">
                <input
                  id={`${uid}-other-${i}`}
                  data-f={i === 0 ? 'other' : undefined}
                  type="url"
                  inputMode="url"
                  maxLength={300}
                  value={o}
                  placeholder="https://"
                  aria-invalid={!!errs.other || undefined}
                  aria-describedby={errs.other ? `${uid}-other-e` : undefined}
                  onChange={(e) => setOthers((x) => x.map((y, j) => (j === i ? e.target.value : y)))}
                />
                {others.length > 1 && (
                  <button type="button" className="st-btn st-btn--small st-btn--quiet" aria-label={w.removeOther} onClick={() => setOthers((x) => x.filter((_, j) => j !== i))}>
                    ×
                  </button>
                )}
              </div>
            </div>
          ))}
          <Err id={`${uid}-other-e`} text={errs.other ?? null} />
          {others.length < 5 && (
            <button type="button" className="st-btn st-btn--small" onClick={() => setOthers((x) => [...x, ''])}>
              {w.addOther}
            </button>
          )}
        </fieldset>
        <label className={`st-check${errs.agree ? ' has-error' : ''}`}>
          <input type="checkbox" name="agree" data-f="agree" aria-invalid={!!errs.agree || undefined} aria-describedby={[`${uid}-terms`, errs.agree ? `${uid}-agree-e` : ''].filter(Boolean).join(' ')} />
          <span>{fill(w.agree, { v: config.agreementVersion })}</span>
        </label>
        <p id={`${uid}-terms`} className="st-hint">
          {w.termsNote}
        </p>
        <Err id={`${uid}-agree-e`} text={errs.agree ?? null} />
        <p className="st-note">{w.botNote}</p>
        <button type="submit" className="st-btn st-btn--primary">
          {w.getCode}
        </button>
      </form>
      <p>
        <button type="button" className="st-link" onClick={toLogin}>
          {w.haveAccount}
        </button>
      </p>
    </section>
  );
}

/** the code, the link and its QR, with copy and share (WIREFRAMES §20, second screen; FR-INF-05) */
function Share({ partner }: { partner: Partner }) {
  const { w } = useW();
  const link = linkFor(partner.code);
  const downloadQr = async () => {
    const { n, d } = await qrModules(link);
    const size = n + 8;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${size} ${size}" width="${size * 10}" height="${size * 10}" shape-rendering="crispEdges"><rect x="-4" y="-4" width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `invitationhub-${partner.code}.svg`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="pt-share">
      <dl className="st-checkout pt-codes">
        <div>
          <dt>{w.code}</dt>
          <dd>
            <strong className="pt-code">{partner.code}</strong> <CopyButton text={partner.code} label={w.code} />
          </dd>
        </div>
        <div>
          <dt>{w.link}</dt>
          <dd>
            <span className="pt-link">{link}</span> <CopyButton text={link} label={w.link} />
          </dd>
        </div>
      </dl>
      <div className="pt-qr-row">
        <QrCode text={link} label={w.qr} className="pt-qr" />
        <div className="st-btns">
          <button type="button" className="st-btn" onClick={() => void downloadQr()}>
            {w.downloadQr}
          </button>
          <a className="st-btn st-btn--wa" href={`https://wa.me/?text=${encodeURIComponent(fill(w.shareText, { link }))}`} target="_blank" rel="noopener noreferrer">
            {w.shareWa}
          </a>
          <a className="st-btn st-btn--quiet" href={tryFor(partner.code)}>
            {w.tryLink}
          </a>
        </div>
      </div>
    </div>
  );
}

function Welcome({ partner, onNext }: { partner: Partner; onNext: () => void }) {
  const { w } = useW();
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus(), []);
  return (
    <section className="st-card st-account-card" aria-labelledby="pt-welcome">
      <h1 id="pt-welcome" ref={head} tabIndex={-1} className="st-h2">
        {fill(w.welcome, { name: partner.name.split(' ')[0] ?? partner.name })}
      </h1>
      <p className="st-hint">{w.welcomeLead}</p>
      <Share partner={partner} />
      <p className="st-note">{w.kycLater}</p>
      <button type="button" className="st-btn st-btn--primary" onClick={onNext}>
        {w.toDash}
      </button>
    </section>
  );
}

/** log in (WIREFRAMES §13 realm; ADR-014: email with a password or a sign-in link, Facebook in the product) */
function Login({ onDone, toSignup }: { onDone: () => void; toSignup: () => void }) {
  const { w } = useW();
  const uid = useId();
  const [err, setErr] = useState<string | null>(null);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
    if (!EMAIL.test(email)) return setErr(w.errEmail);
    if (readPartner()?.email.toLowerCase() !== email.toLowerCase()) return setErr(w.noPartner);
    setSession(true);
    onDone();
  };
  return (
    <section className="st-card st-account-card" aria-labelledby={`${uid}-t`}>
      <h1 id={`${uid}-t`} className="st-h2">
        {w.loginTitle}
      </h1>
      <p className="st-hint">{w.loginLead}</p>
      <form className="st-form" noValidate onSubmit={submit}>
        <div className={`st-field${err ? ' has-error' : ''}`}>
          <label htmlFor={`${uid}-email`}>{w.email}</label>
          <input id={`${uid}-email`} name="email" type="email" autoComplete="email" maxLength={120} aria-invalid={!!err || undefined} aria-describedby={err ? `${uid}-e` : undefined} />
          <Err id={`${uid}-e`} text={err} />
        </div>
        <button type="submit" className="st-btn st-btn--primary">
          {w.login}
        </button>
      </form>
      <p>
        <button type="button" className="st-link" onClick={toSignup}>
          {w.signupLink}
        </button>
      </p>
    </section>
  );
}

const TABS = ['overview', 'links', 'campaigns', 'kit', 'earnings', 'payouts', 'profile'] as const;
type Tab = (typeof TABS)[number];

/** the partner's own records: clicks, visitors, sign-ups, purchases and commission states (FR-INF-06) */
function useStats(code: string) {
  return useMemo(() => {
    const clicks = readClicks().filter((c) => c.code === code);
    const sales = readSales().filter((s) => s.code === code);
    const counted = sales.filter((s) => !s.self);
    const visitors = new Set(clicks.map((c) => c.visitor)).size;
    return {
      clicks: clicks.length,
      visitors,
      signups: readSignups().filter((s) => s.code === code).length,
      purchases: counted.length,
      conversion: visitors ? `${Math.round((counted.length / visitors) * 1000) / 10} %` : '—',
      pending: sales.filter((s) => saleState(s) === 'pending').length,
      approved: sales.filter((s) => saleState(s) === 'approved').length,
      none: sales.filter((s) => saleState(s) === 'none').length,
      sales,
    };
  }, [code]);
}

function productName(s: Sale, w: PortalWords, lang: Lang) {
  if (s.product.kind === 'photos') return w.productPhotos;
  const items = MARKET[lang].catalogue.items as Record<string, { name: string } | undefined>;
  return fill(w.productTemplate, { name: items[s.product.slug]?.name ?? s.product.slug });
}

/** the payout request and the verification before the first one (WIREFRAMES §14 and §21; L-12, FR-INF-04) */
function Payouts({ partner }: { partner: Partner }) {
  const { w } = useW();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [by, setBy] = useState<'upi' | 'bank'>('upi');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<string | null>(null);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const pan = String(f.get('pan') ?? '').trim().toUpperCase();
    const next: Record<string, string> = {};
    if (!PAN.test(pan)) next.pan = w.errPan;
    if (by === 'upi' && !UPI.test(String(f.get('upi') ?? '').trim())) next.upi = w.errUpi;
    if (by === 'bank') {
      const a = String(f.get('acct') ?? '').replace(/\s/g, '');
      if (!ACCT.test(a)) next.acct = w.errAcct;
      else if (a !== String(f.get('acct2') ?? '').replace(/\s/g, '')) next.acct2 = w.errAcct2;
      if (!IFSC.test(String(f.get('ifsc') ?? '').trim().toUpperCase())) next.ifsc = w.errIfsc;
    }
    setErrs(next);
    const first = ['pan', 'upi', 'acct', 'acct2', 'ifsc'].find((k) => next[k]);
    if (first) {
      e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    // nothing is kept: the form is cleared and only the masked PAN is shown (FR-INF-09)
    e.currentTarget.reset();
    setSent(`XXXXX${pan.slice(5)}`);
  };
  const input = (name: string, label: string, props: Record<string, unknown> = {}) => (
    <div className={`st-field${errs[name] ? ' has-error' : ''}`}>
      <label htmlFor={`${uid}-${name}`}>{label}</label>
      <input id={`${uid}-${name}`} name={name} type="text" autoComplete="off" spellCheck={false} aria-invalid={!!errs[name] || undefined} aria-describedby={errs[name] ? `${uid}-${name}-e` : undefined} {...props} />
      <Err id={`${uid}-${name}-e`} text={errs[name] ?? null} />
    </div>
  );
  return (
    <div className="pt-pay">
      <dl className="st-checkout">
        <div>
          <dt>{w.payable}</dt>
          <dd>{w.noRate}</dd>
        </div>
        <div>
          <dt>{w.tds}</dt>
          <dd>{w.fromAdmin}</dd>
        </div>
        <div>
          <dt>{w.fee}</dt>
          <dd>{w.fromAdmin}</dd>
        </div>
        <div>
          <dt>{w.receive}</dt>
          <dd>{w.noRate}</dd>
        </div>
      </dl>
      <p className="st-hint">{w.minPayout}</p>
      <button type="button" className="st-btn st-btn--primary" disabled aria-describedby={`${uid}-off`}>
        {w.request}
      </button>
      <p id={`${uid}-off`} className="st-hint">
        {w.requestOff}
      </p>
      <h3 className="st-h4">{w.historyTitle}</h3>
      <p className="st-empty">{w.historyEmpty}</p>
      {!open ? (
        <button type="button" className="st-btn" onClick={() => setOpen(true)}>
          {w.verifyOpen}
        </button>
      ) : (
        <section className="st-card pt-verify" aria-labelledby={`${uid}-vt`}>
          <h3 id={`${uid}-vt`} className="st-h3">
            {w.verifyTitle}
          </h3>
          <p className="st-hint">{w.verifyWhy}</p>
          <form className="st-form" noValidate onSubmit={submit}>
            {input('pan', w.pan, { maxLength: 10, autoCapitalize: 'characters' })}
            <fieldset className="st-fieldset">
              <legend>{w.payBy}</legend>
              <div className="st-seg">
                {(['upi', 'bank'] as const).map((k) => (
                  <label key={k} className="st-radio">
                    <input type="radio" name="by" value={k} checked={by === k} onChange={() => setBy(k)} />
                    <span>{w[k]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {by === 'upi' ? (
              input('upi', w.upi, { maxLength: 120, inputMode: 'email' })
            ) : (
              <>
                {input('acct', w.acct, { maxLength: 24, inputMode: 'numeric' })}
                {input('acct2', w.acct2, { maxLength: 24, inputMode: 'numeric' })}
                {input('ifsc', w.ifsc, { maxLength: 11, autoCapitalize: 'characters' })}
              </>
            )}
            <p className="st-note">{w.verifyProto}</p>
            <button type="submit" className="st-btn st-btn--primary">
              {w.verify}
            </button>
          </form>
          <p className="st-good" role="status">
            {sent ? fill(w.verifySent, { pan: sent }) : ''}
          </p>
          <h4 className="st-h4">{w.statesTitle}</h4>
          <ul className="pt-states">
            <li className="pt-state pt-state--ok">{w.stateOk}</li>
            <li className="pt-state pt-state--warn">{fill(w.stateMismatch, { email: partner.email })}</li>
            <li className="pt-state pt-state--bad">{w.stateRejected}</li>
          </ul>
        </section>
      )}
    </div>
  );
}

/** the partner's dashboard (WIREFRAMES §13; FR-INF-05, 06, 10, 11) */
function Dashboard({ partner, onLogout }: { partner: Partner; onLogout: () => void }) {
  const { w, lang } = useW();
  const [tab, setTab] = useState<Tab>('overview');
  const [saved, setSaved] = useState(false);
  const [deep, setDeep] = useState('');
  const s = useStats(partner.code);
  const market = MARKET[lang];
  const items = market.catalogue.items as Record<string, { name: string } | undefined>;
  const pages = [
    { to: '', label: w.deepHome },
    { to: '/templates', label: w.deepTemplates },
    ...catalogue.items.map((it) => ({ to: `/templates/${it.slug}`, label: items[it.slug]?.name ?? it.slug })),
  ];
  const deepLink = deep ? `${linkFor(partner.code)}?to=${encodeURIComponent(deep)}` : linkFor(partner.code);
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.indexOf(tab);
    const n = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i - 1 + TABS.length) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
    if (n < 0) return;
    e.preventDefault();
    setTab(TABS[n]!);
    document.getElementById(`pt-tab-${TABS[n]}`)?.focus();
  };
  const tiles: [string, string | number][] = [
    [w.tiles.clicks, s.clicks],
    [w.tiles.visitors, s.visitors],
    [w.tiles.signups, s.signups],
    [w.tiles.purchases, s.purchases],
    [w.tiles.conversion, s.conversion],
    [w.tiles.pending, s.pending],
    [w.tiles.approved, s.approved],
    [w.tiles.none, s.none],
  ];
  return (
    <section className="st-card st-account-card st-account-card--wide" aria-labelledby="pt-hello">
      <div className="st-page-head">
        <div>
          <h1 id="pt-hello" className="st-h2">
            {fill(w.hello, { name: partner.name })}
          </h1>
          <p className="st-muted">{w.tier}</p>
          <p className="st-muted">{w.verifyLater}</p>
        </div>
        <button type="button" className="st-btn st-btn--quiet" onClick={onLogout}>
          {w.logout}
        </button>
      </div>
      <nav className="st-tabs" role="tablist" aria-label={w.appName}>
        {TABS.map((k) => (
          <button
            key={k}
            id={`pt-tab-${k}`}
            type="button"
            role="tab"
            aria-selected={tab === k}
            aria-controls={`pt-panel-${k}`}
            tabIndex={tab === k ? 0 : -1}
            className="st-tab"
            onClick={() => setTab(k)}
            onKeyDown={onTabKey}
          >
            {w.tabs[k]}
          </button>
        ))}
      </nav>
      <div id={`pt-panel-${tab}`} role="tabpanel" aria-labelledby={`pt-tab-${tab}`} className="pt-panel" tabIndex={0}>
        {tab === 'overview' && (
          <>
            <ul className="pt-tiles">
              {tiles.map(([label, v]) => (
                <li key={label}>
                  <span className="pt-tile-v">{v}</span>
                  <span className="pt-tile-l">{label}</span>
                </li>
              ))}
            </ul>
            <p className="st-hint">{w.tilesNote}</p>
          </>
        )}
        {tab === 'links' && (
          <>
            <Share partner={partner} />
            <h2 className="st-h3">{w.deepTitle}</h2>
            <div className="st-field">
              <label htmlFor="pt-deep">{w.deepPage}</label>
              <select id="pt-deep" value={deep} onChange={(e) => setDeep(e.target.value)}>
                {pages.map((p) => (
                  <option key={p.to} value={p.to}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="pt-row">
              <span className="pt-link">{deepLink}</span> <CopyButton text={deepLink} label={w.deepTitle} />
              <a className="st-btn st-btn--small st-btn--quiet" href={tryFor(partner.code, deep)}>
                {w.tryLink}
              </a>
            </p>
            <QrCode text={deepLink} label={w.qr} className="pt-qr pt-qr--small" />
            <p className="st-note">{w.disclose}</p>
          </>
        )}
        {tab === 'campaigns' && <p className="st-empty">{w.campaignsEmpty}</p>}
        {tab === 'kit' && (
          <>
            <p className="st-hint">{w.kitLead}</p>
            <ul className="pt-captions">
              {w.captions.map((c) => {
                const text = fill(c, { link: linkFor(partner.code) });
                return (
                  <li key={c}>
                    <p>{text}</p>
                    <CopyButton text={text} label={w.tabs.kit} />
                  </li>
                );
              })}
            </ul>
            <p className="st-empty">{w.kitAssets}</p>
          </>
        )}
        {tab === 'earnings' && (
          <>
            {s.sales.length === 0 ? (
              <p className="st-empty">{w.earnEmpty}</p>
            ) : (
              <div className="st-table-wrap" role="region" aria-label={w.tabs.earnings} tabIndex={0}>
                <table className="st-table">
                  <thead>
                    <tr>
                      {(['date', 'product', 'base', 'rate', 'commission', 'status'] as const).map((k) => (
                        <th key={k} scope="col">
                          {w.earnHead[k]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.sales.map((x) => (
                      <tr key={x.order}>
                        <td>{dateText(x.at, lang)}</td>
                        <td>{productName(x, w, lang)}</td>
                        <td>{w.noRate}</td>
                        <td>{fill(w.rateAdmin, { v: partner.agreement.version })}</td>
                        <td>{w.noRate}</td>
                        <td>{w.status[saleState(x)]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <h2 className="st-h3">{w.rulesTitle}</h2>
            <ul className="pt-rules">
              {w.rules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </>
        )}
        {tab === 'payouts' && <Payouts partner={partner} />}
        {tab === 'profile' && (
          <form
            className="st-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              savePartner({ ...partner, handles: { ...partner.handles, instagram: String(f.get('instagram') ?? '').trim(), facebook: String(f.get('facebookH') ?? '').trim(), youtube: String(f.get('youtube') ?? '').trim() } });
              setSaved(true);
            }}
          >
            <h2 className="st-h3">{w.profileTitle}</h2>
            <div className="st-grid2">
              {(['instagram', 'facebookH', 'youtube'] as const).map((k) => (
                <div key={k} className="st-field">
                  <label htmlFor={`pt-p-${k}`}>{w[k]}</label>
                  <input id={`pt-p-${k}`} name={k} type="text" maxLength={120} defaultValue={k === 'facebookH' ? partner.handles.facebook : partner.handles[k]} onInput={() => setSaved(false)} />
                </div>
              ))}
            </div>
            <button type="submit" className="st-btn st-btn--primary">
              {w.save}
            </button>
            <p className="st-good" role="status">
              {saved ? w.saved : ''}
            </p>
            <p className="st-muted">{fill(w.agreementLine, { v: partner.agreement.version, when: dateText(partner.agreement.at, lang) })}</p>
            <p className="st-note">{w.mfaNote}</p>
            <p className="st-hint">{w.deleteNote}</p>
          </form>
        )}
      </div>
    </section>
  );
}

/**
 * The partners' portal (B11; in the product `partners.invitationhub.site`, OD-11): sign-up (`?signup=1`), log in,
 * the welcome with the code, link and QR, and the dashboard. Its own realm: its own keys in this browser
 * (FR-AUTH-08), apart from the hosts'.
 */
export function PartnerPortal() {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      return (localStorage.getItem(PKEYS.lang) as Lang) === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });
  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(PKEYS.lang, l);
    } catch {
      /* the choice lasts this page only */
    }
  };
  const [partner, setPartner] = useState<Partner | null>(readPartner);
  // a logged-in partner sees the dashboard, even from the sign-up link; otherwise the sign-up link signs up
  const [view, setView] = useState<'signup' | 'login' | 'welcome' | 'dash'>(() =>
    readPartner() && readSession() ? 'dash' : new URLSearchParams(window.location.search).get('signup') === '1' ? 'signup' : 'login',
  );
  const w = WORDS[lang];
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${view === 'signup' ? w.signupTitle : view === 'login' ? w.loginTitle : w.tabs.overview} · ${w.appName}`;
  }, [lang, view, w]);
  return (
    <Shell lang={lang} setLang={setLang}>
      {view === 'signup' && (
        <Signup
          onDone={(p) => {
            setPartner(p);
            setSession(true);
            setView('welcome');
          }}
          toLogin={() => setView('login')}
        />
      )}
      {view === 'login' && (
        <Login
          onDone={() => {
            setPartner(readPartner());
            setView('dash');
          }}
          toSignup={() => setView('signup')}
        />
      )}
      {view === 'welcome' && partner && <Welcome partner={partner} onNext={() => setView('dash')} />}
      {view === 'dash' && partner && (
        <Dashboard
          partner={partner}
          onLogout={() => {
            setSession(false);
            setView('login');
          }}
        />
      )}
    </Shell>
  );
}
