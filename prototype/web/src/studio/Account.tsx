import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { KEYS, readJSON, removeKey, writeJSON } from '../invite/storage';
import { PACKS, type Lang, type Memory, type Pack } from '../invite/model';
import { artUrl } from '../invite/Art';
import config from './config.json';
import { Dialog, STUDIO_WORDS, t, when, WordsCtx, useWords } from './ui';

/** the host signed in to buy (prototype: a name and an email kept in this browser; no password, nothing sent) */
export interface Account {
  name: string;
  email: string;
  at: number;
}
/** a bought template (FR-MKT-08: with its version and what one purchase covers, OD-01) */
export interface Entitlement {
  slug: string;
  template: string;
  version: number;
  ref: string;
  at: number;
}
export const readAccount = () => readJSON<Account | null>(KEYS.account, null);
export const readEntitlements = () => readJSON<Entitlement[]>(KEYS.entitlements, []);
/** whether the host bought this template (the studio publishes only then, FR-MKT-09) */
export const owns = (templateId: string) => readEntitlements().some((e) => e.template === templateId);
export const packBySlug = (slug: string): Pack | null => Object.values(PACKS).find((p) => p.marketSlug === slug) ?? null;
export const buyUrl = (pack: Pack) => config.account.buyUrl.replace('{slug}', encodeURIComponent(pack.marketSlug));

const refCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 6)
    .toUpperCase();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** the page frame of the host's pages around the studio: the brand, "My templates", the language switch */
function Shell({ children, title }: { children: (ui: Lang) => ReactNode; title: (w: (typeof STUDIO_WORDS)['en']) => string }) {
  const [ui, setUi] = useState<Lang>(() => readJSON<Lang>(KEYS.uiLang, 'en'));
  const w = STUDIO_WORDS[ui];
  useEffect(() => {
    document.documentElement.lang = ui;
    document.title = `${title(w)} · ${w.appName}`;
  }, [ui, w, title]);
  return (
    <WordsCtx.Provider value={w}>
      <div className={`st lang-${ui}`}>
        <header className="st-top">
          <div className="st-brand">
            <span className="st-logo" aria-hidden="true" />
            <span className="st-brand-name">{w.appName}</span>
          </div>
          <div className="st-actions">
            <a className="st-btn st-btn--top" href={config.account.homeUrl}>
              {w.myTemplates}
            </a>
            <button
              type="button"
              className="st-btn st-btn--top"
              lang={ui === 'en' ? 'hi' : 'en'}
              onClick={() => {
                const next: Lang = ui === 'en' ? 'hi' : 'en';
                setUi(next);
                writeJSON(KEYS.uiLang, next);
              }}
            >
              {w.uiSwitch}
            </button>
          </div>
        </header>
        <p className="st-proto">{w.protoNote}</p>
        <main className="st-account">{children(ui)}</main>
      </div>
    </WordsCtx.Provider>
  );
}

/** sign in to buy (UJ-01 step 5); in the product: email with a password or a magic link, or Facebook, with a bot check */
function SignIn({ onDone }: { onDone: (a: Account) => void }) {
  const w = useWords();
  const [err, setErr] = useState<string | null>(null);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get('name') || '').trim();
    const email = String(f.get('email') || '').trim();
    if (!name) return setErr(w.signNameNeeded);
    if (!EMAIL_RE.test(email)) return setErr(w.signEmailBad);
    const a: Account = { name, email, at: Date.now() };
    writeJSON(KEYS.account, a);
    onDone(a);
  };
  return (
    <section className="st-card st-account-card" aria-labelledby="st-sign-t">
      <h1 id="st-sign-t" className="st-h2">
        {w.signTitle}
      </h1>
      <p className="st-hint">{w.signHelp}</p>
      <form className="st-form" onSubmit={submit} noValidate>
        <label className="st-field">
          <span>{w.signName}</span>
          <input name="name" type="text" autoComplete="name" maxLength={80} required />
        </label>
        <label className="st-field">
          <span>{w.signEmail}</span>
          <input name="email" type="email" autoComplete="email" maxLength={120} required />
        </label>
        {err && (
          <p className="st-error" role="alert">
            {err}
          </p>
        )}
        <p className="st-note">{w.signProto}</p>
        <button type="submit" className="st-btn st-btn--primary">
          {w.signContinue}
        </button>
      </form>
    </section>
  );
}

/** the template's own picture and name */
function TemplateCard({ pack, children }: { pack: Pack; children?: ReactNode }) {
  const art = artUrl(pack, 'heroPalace');
  return (
    <div className="st-tpl-card">
      {art && <img src={art} alt="" />}
      <div>
        <strong className="st-tpl-name">{pack.name}</strong>
        {children}
      </div>
    </div>
  );
}

/**
 * Buying a template (UJ-01 steps 5 to 9, FR-MKT-07): sign in, the checkout with what one purchase covers (OD-01), the
 * price line from admin (no number until prices are connected), the tax line, a coupon field, and a clearly marked
 * test payment; then the template is in "My templates" and the studio opens. A template already bought is not
 * charged again (UJ-01.F6). In the product: a server quote, the gateway's payment page, a verified webhook, the
 * entitlement and a GST invoice by email.
 */
export function BuyFlow({ slug }: { slug: string }) {
  const pack = packBySlug(slug);
  const [account, setAccount] = useState<Account | null>(readAccount);
  const [bought, setBought] = useState<Entitlement | null>(null);
  const owned = pack ? readEntitlements().find((e) => e.template === pack.id) : undefined;
  const pay = () => {
    if (!pack) return;
    const ent: Entitlement = { slug, template: pack.id, version: 1, ref: `${config.account.refPrefix}-${refCode()}`, at: Date.now() };
    writeJSON(KEYS.entitlements, [...readEntitlements(), ent]);
    setBought(ent);
  };
  return (
    <Shell title={(w) => w.buyTitle}>
      {(ui) => {
        const w = STUDIO_WORDS[ui];
        if (!pack)
          return (
            <section className="st-card st-account-card">
              <h1 className="st-h2">{w.buyMissing}</h1>
              <a className="st-btn st-btn--primary" href={config.account.templatesUrl}>
                {w.seeTemplates}
              </a>
            </section>
          );
        if (!account) return <SignIn onDone={setAccount} />;
        if (bought)
          return (
            <section className="st-card st-account-card" aria-labelledby="st-bought-t">
              <h1 id="st-bought-t" className="st-h2">
                {w.boughtTitle}
              </h1>
              <TemplateCard pack={pack}>
                <p className="st-tag st-tag--replied">{t(w.boughtRef, { ref: bought.ref })}</p>
              </TemplateCard>
              <p className="st-hint">{w.boughtNext}</p>
              <p className="st-btns">
                <a className="st-btn st-btn--primary" href={config.account.editorUrl}>
                  {w.customiseNow}
                </a>
                <a className="st-btn" href={config.account.homeUrl}>
                  {w.myTemplates}
                </a>
              </p>
            </section>
          );
        if (owned)
          return (
            <section className="st-card st-account-card">
              <h1 className="st-h2">{w.alreadyOwn}</h1>
              <TemplateCard pack={pack}>
                <p className="st-muted">{t(w.boughtOn, { when: when(owned.at, ui), ref: owned.ref })}</p>
              </TemplateCard>
              <p className="st-btns">
                <a className="st-btn st-btn--primary" href={config.account.editorUrl}>
                  {w.customiseNow}
                </a>
                <a className="st-btn" href={config.account.homeUrl}>
                  {w.myTemplates}
                </a>
              </p>
            </section>
          );
        return (
          <section className="st-card st-account-card" aria-labelledby="st-co-t">
            <h1 id="st-co-t" className="st-h2">
              {w.buyTitle}
            </h1>
            <p className="st-muted">{t(w.signedInAs, { name: account.name })}</p>
            <TemplateCard pack={pack} />
            <dl className="st-checkout">
              <div>
                <dt>{w.coCovers}</dt>
                <dd>{w.coCoversV}</dd>
              </div>
              <div>
                <dt>{w.coPrice}</dt>
                <dd>{w.coPriceV}</dd>
              </div>
              <div>
                <dt>{w.coTax}</dt>
                <dd>{w.coTaxV}</dd>
              </div>
            </dl>
            <label className="st-field">
              <span>{w.coCoupon}</span>
              <input type="text" disabled aria-describedby="st-buy-coupon" />
            </label>
            <p id="st-buy-coupon" className="st-hint">
              {w.coCouponNote}
            </p>
            <p className="st-note">{w.buyTest}</p>
            <p className="st-btns">
              <a className="st-btn" href={config.account.templatesUrl}>
                {w.cancel}
              </a>
              <button type="button" className="st-btn st-btn--primary" onClick={pay}>
                {w.coPay}
              </button>
            </p>
          </section>
        );
      }}
    </Shell>
  );
}

/** a deletion request (UJ-12 step 2): carried out when its grace period ends, unless cancelled */
interface Deletion {
  requestedAt: number;
  dueAt: number;
}
/**
 * Everything this browser keeps for the host, as one file (UJ-12 step 1: profile, events, guests, replies, shagun
 * list, photo list). Photos are listed without the pictures themselves. In the product: an export job and a link
 * that expires.
 */
function myData() {
  const data: Record<string, unknown> = {};
  for (const k of Object.keys(localStorage).sort()) {
    if (!k.startsWith('ih.')) continue;
    const raw = localStorage.getItem(k) ?? '';
    let v: unknown = raw;
    try {
      v = JSON.parse(raw);
    } catch {
      /* kept as text */
    }
    if (k.startsWith('ih.memories.') && Array.isArray(v)) v = (v as Memory[]).map(({ data: pic, ...rest }) => ({ ...rest, pictureBytes: pic.length }));
    data[k] = v;
  }
  return { exportedAt: new Date().toISOString(), source: 'InvitationHub prototype (this browser only)', data };
}
/**
 * Carries out a deletion whose grace period has ended: every key this browser keeps for the host goes, except the
 * purchase records, kept without the person (UJ-12: financial records retained as the law needs, pseudonymised).
 */
function carryOutDeletion() {
  const keep = readEntitlements().map(({ ref, at, template, version }) => ({ ref, at, template, version }));
  for (const k of Object.keys(localStorage)) if (k.startsWith('ih.') && k !== KEYS.retained) removeKey(k);
  if (keep.length) writeJSON(KEYS.retained, [...readJSON<unknown[]>(KEYS.retained, []), ...keep]);
}

/** the host's data: download it, or ask for the account to be deleted after a grace period (UJ-12) */
function YourData({ account, ui }: { account: Account; ui: Lang }) {
  const w = STUDIO_WORDS[ui];
  const [deletion, setDeletion] = useState<Deletion | null>(() => readJSON<Deletion | null>(KEYS.deletion, null));
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(myData(), null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'invitationhub-my-data.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const request = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const typed = String(new FormData(e.currentTarget).get('email') || '').trim().toLowerCase();
    // the email typed again stands in for signing in again (re-authentication) before a deletion
    if (typed !== account.email.toLowerCase()) return setErr(w.delEmailWrong);
    const now = Date.now();
    const d: Deletion = { requestedAt: now, dueAt: now + config.account.deleteGraceDays * 24 * 3600 * 1000 };
    writeJSON(KEYS.deletion, d);
    setDeletion(d);
    setAsking(false);
  };
  return (
    <section className="st-yourdata" aria-labelledby="st-data-t">
      <h2 id="st-data-t" className="st-h3">
        {w.dataTitle}
      </h2>
      <p className="st-hint">{w.dataHelp}</p>
      <p className="st-btns">
        <button type="button" className="st-btn" onClick={download}>
          {w.dataDownload}
        </button>
        {!deletion && (
          <button type="button" className="st-btn st-btn--quiet" onClick={() => setAsking(true)}>
            {w.delAccount}
          </button>
        )}
      </p>
      {deletion && (
        <p className="st-warn" role="status">
          {t(w.delScheduled, { when: when(deletion.dueAt, ui) })}{' '}
          <button
            type="button"
            className="st-btn st-btn--small"
            onClick={() => {
              removeKey(KEYS.deletion);
              setDeletion(null);
            }}
          >
            {w.delCancel}
          </button>
        </p>
      )}
      {asking && (
        <Dialog title={w.delTitle} onClose={() => setAsking(false)}>
          <p>{t(w.delExplain, { d: config.account.deleteGraceDays })}</p>
          <p className="st-hint">{w.delKept}</p>
          <form onSubmit={request} noValidate>
            <label className="st-field">
              <span>{w.delEmail}</span>
              <input name="email" type="email" autoComplete="email" />
            </label>
            {err && (
              <p className="st-error" role="alert">
                {err}
              </p>
            )}
            <div className="st-dialog-foot">
              <button type="button" className="st-btn" onClick={() => setAsking(false)}>
                {w.cancel}
              </button>
              <button type="submit" className="st-btn st-btn--primary">
                {w.delConfirm}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}

/** "My templates" (FR-MKT-08): what the host bought, with its version and licence scope, and the way into the studio */
export function HostHome() {
  // a deletion whose grace period has ended is carried out when the host's pages open (UJ-12 step 2)
  const [deleted] = useState(() => {
    const d = readJSON<Deletion | null>(KEYS.deletion, null);
    if (d && Date.now() >= d.dueAt) {
      carryOutDeletion();
      return true;
    }
    return false;
  });
  const [account, setAccount] = useState<Account | null>(readAccount);
  const list = readEntitlements();
  return (
    <Shell title={(w) => w.myTemplates}>
      {(ui) => {
        const w = STUDIO_WORDS[ui];
        if (!account)
          return (
            <>
              {deleted && (
                <p className="st-note" role="status">
                  {w.delDone}
                </p>
              )}
              <SignIn onDone={setAccount} />
            </>
          );
        return (
          <section className="st-card st-account-card st-account-card--wide" aria-labelledby="st-home-t">
            <div className="st-page-head">
              <div>
                <h1 id="st-home-t" className="st-h2">
                  {w.myTemplates}
                </h1>
                <p className="st-muted">{t(w.signedInAs, { name: account.name })}</p>
              </div>
              <button
                type="button"
                className="st-btn st-btn--quiet"
                onClick={() => {
                  removeKey(KEYS.account);
                  setAccount(null);
                }}
              >
                {w.signOut}
              </button>
            </div>
            {list.length === 0 ? (
              <>
                <p className="st-empty">{w.noTemplates}</p>
                <a className="st-btn st-btn--primary" href={config.account.templatesUrl}>
                  {w.seeTemplates}
                </a>
              </>
            ) : (
              <ul className="st-owned">
                {list.map((e) => {
                  const pack = PACKS[e.template];
                  if (!pack) return null;
                  return (
                    <li key={e.ref}>
                      <TemplateCard pack={pack}>
                        <p className="st-muted">{t(w.ownedLine, { v: e.version })}</p>
                        <p className="st-muted st-small">{t(w.boughtOn, { when: when(e.at, ui), ref: e.ref })}</p>
                        <a className="st-btn st-btn--primary" href={config.account.editorUrl}>
                          {w.customiseNow}
                        </a>
                      </TemplateCard>
                    </li>
                  );
                })}
              </ul>
            )}
            <YourData account={account} ui={ui} />
          </section>
        );
      }}
    </Shell>
  );
}
