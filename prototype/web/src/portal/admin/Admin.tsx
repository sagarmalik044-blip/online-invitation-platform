import { createContext, useContext, useEffect, useId, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import en from './content/en.json';
import hi from './content/hi.json';
import config from './config.json';
import sample from './sample.json';
import catalogue from '../../data/catalogue.json';
import marketEn from '../../content/market/en.json';
import marketHi from '../../content/market/hi.json';
import {
  AKEYS,
  act,
  csvCell,
  discountPct,
  freshState,
  loadState,
  priceOf,
  roleOf,
  saveState,
  strikeThrough,
  uid,
  type AdminState,
  type Approval,
  type ApprovalKind,
  type CaseStatus,
  type Offer,
  type OfferType,
  type TplStage,
  type TplVersion,
} from './store';

type Lang = 'en' | 'hi';
type W = typeof en;
const WORDS: Record<Lang, W> = { en, hi: hi as W };
const MARKET = { en: marketEn, hi: marketHi as typeof marketEn };
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
const last = <T,>(a: T[]): T | undefined => a[a.length - 1];
const DAY = 86400000;

type Run = (action: string, target: string, change: (n: AdminState) => void, before?: string, after?: string, why?: string) => void;
type Ctx = { w: W; lang: Lang; as: string; s: AdminState; run: Run };
const C = createContext<Ctx | null>(null);
const useA = () => useContext(C)!;

const money = (n: number, lang: Lang) => new Intl.NumberFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
const when = (ms: number, lang: Lang) => (ms ? new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(ms)) : '—');
const tplName = (slug: string, lang: Lang) => (MARKET[lang].catalogue.items as Record<string, { name: string } | undefined>)[slug]?.name ?? slug;
const staffName = (w: W, id: string) => (w.staff as Record<string, string>)[id] ?? id;
const download = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

function Err({ id, text }: { id: string; text: string }) {
  if (!text) return null;
  return (
    <p id={id} className="st-error" role="alert">
      {text}
    </p>
  );
}

/** a reason field: every change that needs one says why (UJ-10 step 5) */
function Reason({ id, value, onChange, err, label }: { id: string; value: string; onChange: (v: string) => void; err: string; label?: string }) {
  const { w } = useA();
  return (
    <div className={`st-field${err ? ' has-error' : ''}`}>
      <label htmlFor={id}>{label ?? w.why}</label>
      <input id={id} type="text" maxLength={200} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!err || undefined} aria-describedby={err ? `${id}-e` : undefined} />
      <Err id={`${id}-e`} text={err} />
    </div>
  );
}

// ---------------------------------------------------------------- approvals (maker-checker)

function approvalText(a: Approval, w: W, lang: Lang) {
  if (a.kind === 'price' && a.price) return fill(w.ap.price, { name: tplName(a.price.slug, lang), price: money(priceOf(a.price), lang), why: a.price.why });
  if (a.kind === 'offer' && a.offer) return fill(w.ap.offer, { name: tplName(a.offer.slug, lang), type: w.offerTypes[a.offer.type], v: a.offer.type === 'pct' ? `${a.offer.value} %` : money(a.offer.value, lang) });
  if (a.kind === 'gateway' && a.gateway) return fill(w.ap.gateway, { method: (w.methods as Record<string, string>)[a.gateway.method] ?? a.gateway.method, to: sample.gateways.providers.find((p) => p.id === a.gateway!.to)?.name ?? a.gateway.to });
  if (a.kind === 'refund' && a.refund) return fill(w.ap.refund, { ref: a.refund.ref, email: a.refund.email });
  return a.target;
}

/** what an approval does once a second person approves it */
function applyApproval(n: AdminState, a: Approval) {
  if (a.kind === 'price' && a.price) {
    const { slug, ...p } = a.price;
    const list = (n.prices[slug] ??= []);
    list.push({ n: list.length + 1, ...p, from: Math.max(p.from, Date.now()) });
  }
  if (a.kind === 'offer' && a.offer) n.offers.push({ ...a.offer, state: 'live' });
  if (a.kind === 'gateway' && a.gateway) {
    const from = n.gateways.methods[a.gateway.method] ?? '';
    n.gateways.methods[a.gateway.method] = a.gateway.to;
    n.gateways.log.unshift({ at: Date.now(), text: 'switch', v: { method: a.gateway.method, from, to: a.gateway.to } });
  }
  if (a.kind === 'refund' && a.refund) n.orders[a.refund.ref] = 'refunded';
}

function Approvals({ kinds }: { kinds: ApprovalKind[] }) {
  const { w, lang, s, as, run } = useA();
  const list = s.approvals.filter((a) => a.state === 'pending' && kinds.includes(a.kind));
  const decide = (a: Approval, ok: boolean) =>
    run(ok ? 'approve' : 'reject', approvalText(a, w, lang), (n) => {
      const x = n.approvals.find((y) => y.id === a.id)!;
      x.state = ok ? 'approved' : 'rejected';
      x.decidedBy = as;
      if (ok) applyApproval(n, x);
    }, 'pending', ok ? 'approved' : 'rejected');
  return (
    <section className="ad-approvals" aria-labelledby={`ad-ap-${kinds.join('-')}`}>
      <h3 id={`ad-ap-${kinds.join('-')}`} className="st-h4">
        {w.ap.title}
      </h3>
      {list.length === 0 ? (
        <p className="st-empty">{w.ap.none}</p>
      ) : (
        <ul className="ad-list">
          {list.map((a) => {
            const needRole = a.kind === 'refund' ? 'finance' : 'admin';
            const own = a.by === as;
            const wrongRole = roleOf(as) !== needRole;
            const why = own ? w.ap.notOwn : wrongRole ? fill(w.ap.needRole, { role: w.roles[needRole] }) : '';
            return (
              <li key={a.id}>
                <p>
                  <strong>{approvalText(a, w, lang)}</strong>
                  <br />
                  <span className="st-muted">{fill(w.ap.by, { who: staffName(w, a.by), when: when(a.at, lang) })}</span>
                </p>
                <div className="st-btns">
                  <button type="button" className="st-btn st-btn--small st-btn--primary" disabled={!!why} aria-describedby={why ? `ad-ap-why-${a.id}` : undefined} onClick={() => decide(a, true)}>
                    {w.ap.approve}
                  </button>
                  <button type="button" className="st-btn st-btn--small" disabled={!!why} onClick={() => decide(a, false)}>
                    {w.ap.reject}
                  </button>
                </div>
                {why && (
                  <p id={`ad-ap-why-${a.id}`} className="st-hint">
                    {why}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- dashboard (WIREFRAMES §10)

function Dashboard() {
  const { w, lang, s } = useA();
  const now = Date.now();
  const upi = s.gateways.providers.find((p) => p.id === s.gateways.methods.upi);
  const tiles: [string, string | number][] = [
    [w.dash.openCases, Object.values(s.cases).filter((c) => c.status === 'open' || c.status === 'watch').length],
    [w.dash.pending, s.approvals.filter((a) => a.state === 'pending').length],
    [w.dash.live, Object.values(s.templates).filter((t) => t.versions.some((v) => v.stage === 'published')).length],
    [w.dash.flagsOn, s.flags.filter((f) => last(f.versions)?.on).length],
    [w.dash.upi, upi ? `${upi.name} · ${upi.success ?? '—'} %` : '—'],
    [w.dash.today, s.audit.filter((r) => now - r.at < DAY).length],
  ];
  return (
    <>
      <ul className="pt-tiles">
        {tiles.map(([label, v]) => (
          <li key={label}>
            <span className="pt-tile-v">{v}</span>
            <span className="pt-tile-l">{label}</span>
            <span className="ad-asof">{fill(w.asOf, { when: when(now, lang) })}</span>
          </li>
        ))}
      </ul>
      <h3 className="st-h4">{w.dash.productTitle}</h3>
      <ul className="ad-kpis">
        {w.dash.product.map((k) => (
          <li key={k}>
            <span>{k}</span> <span className="st-muted">—</span>
          </li>
        ))}
      </ul>
      <p className="st-hint">{w.dash.productNote}</p>
      <Approvals kinds={['price', 'offer', 'gateway', 'refund']} />
    </>
  );
}

// ---------------------------------------------------------------- templates (UJ-09, WIREFRAMES §11)

const STEP_OF: Record<TplStage, number> = { draft: 1, blocked: 1, validated: 2, qaFailed: 2, qaPassed: 3, review: 3, approved: 4, canary: 4, published: 5, superseded: 5, hidden: 5 };

function Templates() {
  const { w, lang, s, as, run } = useA();
  const id = useId();
  const [slug, setSlug] = useState(catalogue.items[0]?.slug ?? '');
  const [lic, setLic] = useState<Record<string, string>>({});
  const [licErr, setLicErr] = useState('');
  const t = s.templates[slug] ?? { versions: [] };
  const cur = last(t.versions);
  const name = tplName(slug, lang);
  const working = cur && !['published', 'superseded', 'hidden'].includes(cur.stage) ? cur : undefined;
  const live = t.versions.find((v) => v.stage === 'published');
  const missing = working ? sample.package.assets.filter((a) => !working.licences[a.id]) : [];
  const change = (action: string, to: TplStage, extra?: (v: TplVersion, n: AdminState) => void) =>
    run(action, `${name} v${working?.v ?? ''}`, (n) => {
      const v = last(n.templates[slug]!.versions)!;
      v.stage = to;
      extra?.(v, n);
    }, working ? w.stage[working.stage] : '', w.stage[to]);
  const upload = (fixed: boolean) =>
    run(fixed ? 'uploadFix' : 'upload', name, (n) => {
      const tt = (n.templates[slug] ??= { versions: [] });
      const prev = last(tt.versions);
      if (fixed && prev && !['published', 'superseded', 'hidden'].includes(prev.stage)) {
        prev.stage = 'draft';
        prev.qaFixed = true;
        prev.uploader = as;
        return;
      }
      tt.versions.push({ v: `1.${tt.versions.length}.0`, stage: 'draft', uploader: as, licences: Object.fromEntries(sample.package.assets.map((a) => [a.id, a.licence])), qaFixed: false, approver: '', at: Date.now() });
    });
  const qaSize = config.qa.devices.length * config.qa.browsers.length * config.languages.length * config.qa.names.length * config.qa.network.length;
  const f = sample.package.qaFail;
  return (
    <>
      <div className="st-field">
        <label htmlFor={`${id}-tpl`}>{w.tpl.pick}</label>
        <select id={`${id}-tpl`} value={slug} onChange={(e) => setSlug(e.target.value)}>
          {catalogue.items.map((it) => (
            <option key={it.slug} value={it.slug}>
              {tplName(it.slug, lang)}
            </option>
          ))}
        </select>
      </div>
      <ol className="ad-steps" aria-label={w.tpl.steps}>
        {w.tpl.stepNames.map((label, i) => {
          const at = working ? STEP_OF[working.stage] : live ? 5 : -1;
          return (
            <li key={label} className={i < at ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}>
              {label}
            </li>
          );
        })}
      </ol>
      {working ? (
        <section className="st-card ad-card" aria-labelledby={`${id}-v`}>
          <h3 id={`${id}-v`} className="st-h3">
            {fill(w.tpl.version, { name, v: working.v })} <span className="st-tag">{w.stage[working.stage]}</span>
          </h3>
          <p className="st-muted">{fill(w.tpl.uploadedBy, { who: staffName(w, working.uploader), when: when(working.at, lang) })}</p>
          {working.stage !== 'draft' && working.stage !== 'blocked' && (
            <ul className="ad-checks">
              {sample.package.checks.map((c) => (
                <li key={c} className="is-ok">
                  {(w.checks as Record<string, string>)[c]} ✓
                </li>
              ))}
              <li className="is-ok">{w.tpl.licencesOk} ✓</li>
            </ul>
          )}
          {working.stage === 'draft' && (
            <button type="button" className="st-btn st-btn--primary" onClick={() => change('validate', missing.length ? 'blocked' : 'validated')}>
              {w.tpl.validate}
            </button>
          )}
          {working.stage === 'blocked' && (
            <>
              <p className="st-warn" role="alert">
                {w.tpl.blocked}
              </p>
              <ul className="ad-checks">
                {sample.package.assets.map((a) => (
                  <li key={a.id} className={working.licences[a.id] ? 'is-ok' : 'is-bad'}>
                    {(w.assets as Record<string, string>)[a.id]}: {working.licences[a.id] || w.tpl.noLicence}
                  </li>
                ))}
              </ul>
              <form
                className="st-form"
                noValidate
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  const filled = missing.filter((a) => (lic[a.id] ?? '').trim());
                  if (filled.length < missing.length) return setLicErr(w.tpl.licErr);
                  setLicErr('');
                  run('licence', `${name} v${working.v}`, (n) => {
                    const v = last(n.templates[slug]!.versions)!;
                    for (const a of missing) v.licences[a.id] = (lic[a.id] ?? '').trim();
                    v.stage = 'draft';
                  }, w.tpl.noLicence, missing.map((a) => lic[a.id]).join('; '));
                  setLic({});
                }}
              >
                {missing.map((a) => (
                  <div key={a.id} className={`st-field${licErr ? ' has-error' : ''}`}>
                    <label htmlFor={`${id}-lic-${a.id}`}>{fill(w.tpl.licFor, { asset: (w.assets as Record<string, string>)[a.id] ?? a.id })}</label>
                    <input id={`${id}-lic-${a.id}`} type="text" maxLength={200} value={lic[a.id] ?? ''} onChange={(e) => setLic((x) => ({ ...x, [a.id]: e.target.value }))} aria-invalid={!!licErr || undefined} aria-describedby={licErr ? `${id}-lic-e` : undefined} />
                  </div>
                ))}
                <Err id={`${id}-lic-e`} text={licErr} />
                <button type="submit" className="st-btn">
                  {w.tpl.licSave}
                </button>
              </form>
            </>
          )}
          {working.stage === 'validated' && (
            <>
              <p className="st-hint">{fill(w.tpl.qaWhat, { n: qaSize, other: config.qa.other.length })}</p>
              <button type="button" className="st-btn st-btn--primary" onClick={() => change('qa', working.qaFixed ? 'qaPassed' : 'qaFailed')}>
                {w.tpl.runQa}
              </button>
            </>
          )}
          {working.stage === 'qaFailed' && (
            <>
              <p className="st-warn" role="alert">
                {w.tpl.qaFailed}
              </p>
              <ul className="ad-checks">
                <li className="is-bad">{fill(w.tpl.defect, { lang: (w.langs as Record<string, string>)[f.lang] ?? f.lang, case: (w.nameCases as Record<string, string>)[f.case] ?? f.case })}</li>
              </ul>
              <div className="st-btns">
                <button type="button" className="st-btn st-btn--primary" disabled aria-describedby={`${id}-pubOff`}>
                  {w.tpl.publish}
                </button>
                <button type="button" className="st-btn" onClick={() => upload(true)}>
                  {w.tpl.uploadFix}
                </button>
              </div>
              <p id={`${id}-pubOff`} className="st-hint">
                {w.tpl.publishOff}
              </p>
            </>
          )}
          {working.stage === 'qaPassed' && (
            <>
              <p className="st-good">{fill(w.tpl.qaPassed, { n: qaSize })}</p>
              <button type="button" className="st-btn st-btn--primary" onClick={() => change('review', 'review')}>
                {w.tpl.toReview}
              </button>
            </>
          )}
          {working.stage === 'review' && (
            <>
              <div className="st-btns">
                <button
                  type="button"
                  className="st-btn st-btn--primary"
                  disabled={working.uploader === as || roleOf(as) !== 'admin'}
                  aria-describedby={`${id}-rev`}
                  onClick={() => change('approve', 'approved', (v) => (v.approver = as))}
                >
                  {w.tpl.approve}
                </button>
                <button type="button" className="st-btn" disabled={roleOf(as) !== 'admin'} onClick={() => change('requestChanges', 'draft')}>
                  {w.tpl.changes}
                </button>
              </div>
              <p id={`${id}-rev`} className="st-hint">
                {working.uploader === as ? w.tpl.notOwn : roleOf(as) !== 'admin' ? fill(w.ap.needRole, { role: w.roles.admin }) : w.tpl.reviewNote}
              </p>
            </>
          )}
          {working.stage === 'approved' && (
            <button type="button" className="st-btn st-btn--primary" onClick={() => change('canary', 'canary')}>
              {fill(w.tpl.canary, { pct: config.canaryPct })}
            </button>
          )}
          {working.stage === 'canary' && (
            <>
              <p className="st-hint">{fill(w.tpl.inCanary, { pct: config.canaryPct })}</p>
              <div className="st-btns">
                <button
                  type="button"
                  className="st-btn st-btn--primary"
                  onClick={() =>
                    change('publish', 'published', (_v, n) => {
                      for (const o of n.templates[slug]!.versions.slice(0, -1)) if (o.stage === 'published') o.stage = 'superseded';
                    })
                  }
                >
                  {w.tpl.promote}
                </button>
                <button type="button" className="st-btn" onClick={() => change('rollback', 'approved')}>
                  {w.tpl.rollback}
                </button>
              </div>
            </>
          )}
        </section>
      ) : (
        <section className="st-card ad-card">
          <p className="st-hint">{live ? fill(w.tpl.liveIs, { v: live.v }) : t.versions.length ? w.tpl.notLive : w.tpl.none}</p>
          <div className="st-btns">
            <button type="button" className="st-btn st-btn--primary" onClick={() => upload(false)}>
              {w.tpl.upload}
            </button>
            {live && (
              <button
                type="button"
                className="st-btn"
                onClick={() =>
                  run('unpublish', `${name} v${live.v}`, (n) => {
                    n.templates[slug]!.versions.find((v) => v.v === live.v)!.stage = 'hidden';
                  }, w.stage.published, w.stage.hidden)
                }
              >
                {w.tpl.unpublish}
              </button>
            )}
          </div>
          <p className="st-hint">{w.tpl.uploadNote}</p>
        </section>
      )}
      {t.versions.length > 0 && (
        <>
          <h3 className="st-h4">{w.tpl.versions}</h3>
          <ul className="ad-list">
            {t.versions
              .slice()
              .reverse()
              .map((v) => (
                <li key={v.v}>
                  v{v.v} · {w.stage[v.stage]}
                  {v.approver ? ` · ${fill(w.tpl.approvedBy, { who: staffName(w, v.approver) })}` : ''}
                </li>
              ))}
          </ul>
          <p className="st-hint">{w.tpl.pinned}</p>
        </>
      )}
      <h3 className="st-h4">{w.tpl.labels}</h3>
      <label className="st-check">
        <input type="checkbox" disabled aria-describedby={`${id}-trend`} />
        <span>{w.tpl.trending}</span>
      </label>
      <p id={`${id}-trend`} className="st-hint">
        {w.tpl.trendingNote}
      </p>
    </>
  );
}

// ---------------------------------------------------------------- pricing and offers (UJ-10, WIREFRAMES §12)

const OFFER_TYPES: OfferType[] = ['pct', 'flat', 'first', 'flash', 'limited'];

function Pricing() {
  const { w, lang, s, as, run } = useA();
  const id = useId();
  const [slug, setSlug] = useState(catalogue.items[0]?.slug ?? '');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [zeroOk, setZeroOk] = useState(false);
  const [oType, setOType] = useState<OfferType>('pct');
  const [oErrs, setOErrs] = useState<Record<string, string>>({});
  const [oMsg, setOMsg] = useState('');
  const [quoteOffer, setQuoteOffer] = useState('');
  const versions = s.prices[slug] ?? [];
  const cur = last(versions);
  const strike = strikeThrough(versions);
  const name = tplName(slug, lang);
  const offers = s.offers.filter((o) => o.slug === slug);
  const liveOffers = offers.filter((o) => o.state === 'live' && (o.end === null || o.end > Date.now()));
  const priceNow = cur ? priceOf(cur) : null;
  const qo = liveOffers.find((o) => o.id === quoteOffer);
  const off = priceNow === null || !qo ? 0 : qo.type === 'pct' ? Math.round((priceNow * qo.value) / 100) : Math.min(priceNow, qo.value);
  const submitPrice = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const baseT = String(f.get('base') ?? '').trim();
    const saleT = String(f.get('sale') ?? '').trim();
    const why = String(f.get('why') ?? '').trim();
    const fromT = String(f.get('from') ?? '');
    const next: Record<string, string> = {};
    const base = Number(baseT);
    const sale = saleT === '' ? null : Number(saleT);
    if (baseT === '' || !Number.isInteger(base) || base < 0) next.base = w.price.errBase;
    if (sale !== null && (!Number.isInteger(sale) || sale < 0 || sale >= base)) next.sale = w.price.errSale;
    if (!why) next.why = w.errWhy;
    const pay = sale ?? base;
    if (!next.base && !next.sale && pay === 0 && !zeroOk) next.zero = w.price.errZero;
    setErrs(next);
    const first = ['base', 'sale', 'zero', 'why'].find((k) => next[k]);
    if (first) {
      e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const from = fromT ? new Date(`${fromT}T00:00:00+05:30`).getTime() : Date.now();
    const needs = pay === 0 || discountPct(base, sale) > config.approvalAbovePct;
    if (needs) {
      run('requestPrice', name, (n) => {
        n.approvals.unshift({ id: uid('AP'), kind: 'price', by: as, at: Date.now(), target: name, state: 'pending', decidedBy: '', price: { slug, base, sale, from, why, by: as, at: Date.now() } });
      }, cur ? money(priceOf(cur), lang) : '', money(pay, lang), why);
      setMsg(pay === 0 ? w.price.sentZero : fill(w.price.sentDiscount, { pct: config.approvalAbovePct }));
    } else {
      run('price', name, (n) => {
        const list = (n.prices[slug] ??= []);
        list.push({ n: list.length + 1, base, sale, from: Math.max(from, Date.now()), why, by: as, at: Date.now() });
      }, cur ? money(priceOf(cur), lang) : '', money(pay, lang), why);
      setMsg(w.price.saved);
    }
    e.currentTarget.reset();
    setZeroOk(false);
  };
  const submitOffer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const value = Number(String(f.get('value') ?? '').trim());
    const endT = String(f.get('end') ?? '');
    const capT = String(f.get('cap') ?? '').trim();
    const code = String(f.get('code') ?? '').trim().toUpperCase();
    const why = String(f.get('owhy') ?? '').trim();
    const end = endT ? new Date(`${endT}:00+05:30`).getTime() : null;
    const cap = capT ? Number(capT) : null;
    const next: Record<string, string> = {};
    if (oType !== 'first' && (!Number.isFinite(value) || value <= 0 || (oType === 'pct' && value > 100))) next.value = w.offer.errValue;
    if (oType === 'flash' && (end === null || end <= Date.now())) next.end = w.offer.errEnd;
    if (oType === 'limited' && (cap === null || !Number.isInteger(cap) || cap < 1)) next.cap = w.offer.errCap;
    if (code && !/^[A-Z0-9]{3,20}$/.test(code)) next.code = w.offer.errCode;
    if (!why) next.owhy = w.errWhy;
    setOErrs(next);
    const first = ['value', 'end', 'cap', 'code', 'owhy'].find((k) => next[k]);
    if (first) {
      e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const offer: Offer = { id: uid('OF'), slug, type: oType, value: oType === 'first' ? value || 0 : value, end, cap, code, by: as, at: Date.now(), state: 'live' };
    const overlap = liveOffers.length > 0;
    if (oType === 'pct' && value > config.approvalAbovePct) {
      run('requestOffer', name, (n) => {
        n.approvals.unshift({ id: uid('AP'), kind: 'offer', by: as, at: Date.now(), target: name, state: 'pending', decidedBy: '', offer });
      }, '', `${w.offerTypes[oType]} ${value} %`, why);
      setOMsg(fill(w.price.sentDiscount, { pct: config.approvalAbovePct }) + (overlap ? ` ${w.offer.overlap}` : ''));
    } else {
      run('offer', name, (n) => {
        n.offers.push(offer);
      }, '', `${w.offerTypes[oType]} ${oType === 'pct' ? `${value} %` : money(value, lang)}`, why);
      setOMsg(w.offer.saved + (overlap ? ` ${w.offer.overlap}` : ''));
    }
    e.currentTarget.reset();
  };
  const field = (key: string, label: string, input: ReactNode, set: Record<string, string>, hint?: string) => (
    <div className={`st-field${set[key] ? ' has-error' : ''}`}>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      {input}
      {hint && (
        <p id={`${id}-${key}-h`} className="st-hint">
          {hint}
        </p>
      )}
      <Err id={`${id}-${key}-e`} text={set[key] ?? ''} />
    </div>
  );
  const desc = (key: string, set: Record<string, string>, hint = false) => [hint ? `${id}-${key}-h` : '', set[key] ? `${id}-${key}-e` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <>
      <div className="st-field">
        <label htmlFor={`${id}-tpl`}>{w.tpl.pick}</label>
        <select id={`${id}-tpl`} value={slug} onChange={(e) => setSlug(e.target.value)}>
          {catalogue.items.map((it) => (
            <option key={it.slug} value={it.slug}>
              {tplName(it.slug, lang)}
            </option>
          ))}
        </select>
      </div>
      <dl className="st-checkout">
        <div>
          <dt>{w.price.current}</dt>
          <dd>{cur ? `v${cur.n} · ${money(priceOf(cur), lang)}${cur.sale !== null ? ` (${fill(w.price.saleOf, { base: money(cur.base, lang) })})` : ''}` : w.price.notSet}</dd>
        </div>
        <div>
          <dt>{w.price.strike}</dt>
          <dd>{strike !== null ? fill(w.price.strikeIs, { v: money(strike, lang), days: config.strikeDays }) : fill(w.price.strikeNone, { days: config.strikeDays })}</dd>
        </div>
      </dl>
      <p className="st-hint">{fill(w.price.strikeRule, { days: config.strikeDays })}</p>
      <h3 className="st-h3">{w.price.newTitle}</h3>
      <form className="st-form" noValidate onSubmit={submitPrice}>
        <div className="st-grid2">
          {field('base', w.price.base, <input id={`${id}-base`} name="base" type="number" inputMode="numeric" min={0} step={1} aria-invalid={!!errs.base || undefined} aria-describedby={desc('base', errs)} />, errs)}
          {field('sale', w.price.sale, <input id={`${id}-sale`} name="sale" type="number" inputMode="numeric" min={0} step={1} aria-invalid={!!errs.sale || undefined} aria-describedby={desc('sale', errs, true)} />, errs, w.price.saleHint)}
        </div>
        {field('from', w.price.from, <input id={`${id}-from`} name="from" type="date" />, errs)}
        <label className={`st-check${errs.zero ? ' has-error' : ''}`}>
          <input type="checkbox" name="zero" checked={zeroOk} onChange={(e) => setZeroOk(e.target.checked)} aria-describedby={errs.zero ? `${id}-zero-e` : undefined} />
          <span>{w.price.zeroOk}</span>
        </label>
        <Err id={`${id}-zero-e`} text={errs.zero ?? ''} />
        {field('why', w.why, <input id={`${id}-why`} name="why" type="text" maxLength={200} aria-invalid={!!errs.why || undefined} aria-describedby={desc('why', errs)} />, errs)}
        <p className="st-hint">{fill(w.price.approvalRule, { pct: config.approvalAbovePct })}</p>
        <button type="submit" className="st-btn st-btn--primary">
          {w.price.save}
        </button>
        <p className="st-good" role="status">
          {msg}
        </p>
      </form>
      {versions.length > 0 && (
        <div className="st-table-wrap" role="region" aria-label={w.price.history} tabIndex={0}>
          <table className="st-table">
            <caption className="ad-caption">{w.price.history}</caption>
            <thead>
              <tr>
                {w.price.head.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {versions
                .slice()
                .reverse()
                .map((v) => (
                  <tr key={v.n}>
                    <td>v{v.n}</td>
                    <td>{money(v.base, lang)}</td>
                    <td>{v.sale === null ? '—' : money(v.sale, lang)}</td>
                    <td>{when(v.from, lang)}</td>
                    <td>{staffName(w, v.by)}</td>
                    <td>{v.why}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
      <h3 className="st-h3">{w.offer.title}</h3>
      <form className="st-form" noValidate onSubmit={submitOffer}>
        <div className="st-field">
          <label htmlFor={`${id}-otype`}>{w.offer.type}</label>
          <select id={`${id}-otype`} value={oType} onChange={(e) => setOType(e.target.value as OfferType)}>
            {OFFER_TYPES.map((t) => (
              <option key={t} value={t}>
                {w.offerTypes[t]}
              </option>
            ))}
          </select>
        </div>
        {field('value', oType === 'pct' ? w.offer.valuePct : w.offer.valueFlat, <input id={`${id}-value`} name="value" type="number" inputMode="numeric" min={0} step={1} aria-invalid={!!oErrs.value || undefined} aria-describedby={desc('value', oErrs)} />, oErrs)}
        {oType === 'flash' && field('end', w.offer.end, <input id={`${id}-end`} name="end" type="datetime-local" aria-invalid={!!oErrs.end || undefined} aria-describedby={desc('end', oErrs, true)} />, oErrs, w.offer.endHint)}
        {oType === 'limited' && field('cap', w.offer.cap, <input id={`${id}-cap`} name="cap" type="number" inputMode="numeric" min={1} step={1} aria-invalid={!!oErrs.cap || undefined} aria-describedby={desc('cap', oErrs, true)} />, oErrs, w.offer.capHint)}
        {field('code', w.offer.code, <input id={`${id}-code`} name="code" type="text" maxLength={20} autoCapitalize="characters" spellCheck={false} aria-invalid={!!oErrs.code || undefined} aria-describedby={desc('code', oErrs)} />, oErrs)}
        {field('owhy', w.why, <input id={`${id}-owhy`} name="owhy" type="text" maxLength={200} aria-invalid={!!oErrs.owhy || undefined} aria-describedby={desc('owhy', oErrs)} />, oErrs)}
        <p className="st-hint">{w.offer.rules}</p>
        <button type="submit" className="st-btn st-btn--primary">
          {w.offer.save}
        </button>
        <p className="st-good" role="status">
          {oMsg}
        </p>
      </form>
      {offers.length > 0 && (
        <ul className="ad-list">
          {offers.map((o) => (
            <li key={o.id}>
              <p>
                <strong>
                  {w.offerTypes[o.type]} · {o.type === 'pct' ? `${o.value} %` : o.type === 'first' && !o.value ? '—' : money(o.value, lang)}
                </strong>
                {o.code ? ` · ${o.code}` : ''} · {o.state === 'live' ? w.offer.live : w.offer.off}
                {o.end ? ` · ${fill(w.offer.ends, { when: when(o.end, lang) })}` : ''}
                {o.cap ? ` · ${fill(w.offer.capOf, { n: o.cap })}` : ''}
              </p>
              {o.state === 'live' && (
                <button
                  type="button"
                  className="st-btn st-btn--small"
                  onClick={() =>
                    run('offerOff', name, (n) => {
                      n.offers.find((x) => x.id === o.id)!.state = 'off';
                    }, w.offer.live, w.offer.off)
                  }
                >
                  {w.offer.turnOff}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <h3 className="st-h3">{w.quote.title}</h3>
      {priceNow === null ? (
        <p className="st-empty">{w.quote.noPrice}</p>
      ) : (
        <>
          <div className="st-field">
            <label htmlFor={`${id}-qo`}>{w.quote.offer}</label>
            <select id={`${id}-qo`} value={quoteOffer} onChange={(e) => setQuoteOffer(e.target.value)}>
              <option value="">{w.quote.noOffer}</option>
              {liveOffers.map((o) => (
                <option key={o.id} value={o.id}>
                  {w.offerTypes[o.type]} {o.code}
                </option>
              ))}
            </select>
          </div>
          <dl className="st-checkout">
            <div>
              <dt>{fill(w.quote.item, { name })}</dt>
              <dd>{money(priceNow, lang)}</dd>
            </div>
            <div>
              <dt>{w.quote.discount}</dt>
              <dd>{off ? `− ${money(off, lang)}` : '—'}</dd>
            </div>
            <div>
              <dt>{w.quote.tax}</dt>
              <dd>{config.gstPct === null ? w.quote.taxAdmin : money(Math.round(((priceNow - off) * (config.gstPct as number)) / 100), lang)}</dd>
            </div>
            <div>
              <dt>{config.gstPct === null ? w.quote.totalBefore : w.quote.total}</dt>
              <dd>
                <strong>{money(priceNow - off + (config.gstPct === null ? 0 : Math.round(((priceNow - off) * (config.gstPct as number)) / 100)), lang)}</strong>
              </dd>
            </div>
          </dl>
          <p className="st-hint">{w.quote.note}</p>
        </>
      )}
      <Approvals kinds={['price', 'offer']} />
    </>
  );
}

// ---------------------------------------------------------------- feature flags (UJ-11)

function Flags() {
  const { w, lang, s, as, run } = useA();
  const id = useId();
  const [why, setWhy] = useState('');
  const [whyErr, setWhyErr] = useState('');
  const [nKey, setNKey] = useState('');
  const [nNote, setNNote] = useState('');
  const [nKind, setNKind] = useState<'release' | 'kill'>('release');
  const [nErr, setNErr] = useState('');
  const steps = config.rolloutSteps;
  const change = (key: string, action: string, next: (cur: { on: boolean; pct: number }, f: AdminState['flags'][number]) => { on: boolean; pct: number }) => {
    if (!why.trim()) {
      setWhyErr(w.errWhy);
      document.getElementById(`${id}-why`)?.focus();
      return;
    }
    setWhyErr('');
    const f = s.flags.find((x) => x.key === key)!;
    const cur = last(f.versions)!;
    const to = next(cur, f);
    run(action, key, (n) => {
      n.flags.find((x) => x.key === key)!.versions.push({ ...to, by: as, at: Date.now(), why: why.trim() });
    }, cur.on ? `${cur.pct} %` : w.flags.off, to.on ? `${to.pct} %` : w.flags.off, why.trim());
  };
  return (
    <>
      <p className="st-hint">{w.flags.lead}</p>
      <Reason id={`${id}-why`} value={why} onChange={setWhy} err={whyErr} label={w.flags.why} />
      <div className="st-table-wrap" role="region" aria-label={w.tabs.flags} tabIndex={0}>
        <table className="st-table">
          <caption className="ad-caption">{w.tabs.flags}</caption>
          <thead>
            <tr>
              {w.flags.head.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.flags.map((f) => {
              const cur = last(f.versions)!;
              const nextPct = steps.find((p) => p > (cur.on ? cur.pct : 0));
              return (
                <tr key={f.key}>
                  <th scope="row">
                    <code>{f.key}</code>
                    {f.note ? <span className="st-muted"> · {f.note}</span> : null}
                  </th>
                  <td>{w.flags.kinds[f.kind]}</td>
                  <td>{cur.on ? fill(w.flags.onPct, { pct: cur.pct }) : w.flags.off}</td>
                  <td>{cur.by === 'build' ? w.flags.fromBuild : `${staffName(w, cur.by)} · ${when(cur.at, lang)}`}</td>
                  <td>
                    <div className="st-btns st-btns--tight">
                      {nextPct !== undefined && (
                        <button type="button" className="st-btn st-btn--small" onClick={() => change(f.key, 'flagStep', () => ({ on: true, pct: nextPct }))}>
                          {fill(w.flags.step, { pct: nextPct })}
                          <span className="sr-only"> · {f.key}</span>
                        </button>
                      )}
                      {cur.on && (
                        <button type="button" className="st-btn st-btn--small" onClick={() => change(f.key, 'flagOff', () => ({ on: false, pct: 0 }))}>
                          {w.flags.turnOff}
                          <span className="sr-only"> · {f.key}</span>
                        </button>
                      )}
                      {f.versions.length > 1 && (
                        <button
                          type="button"
                          className="st-btn st-btn--small st-btn--quiet"
                          onClick={() => change(f.key, 'flagRollback', (_c, ff) => ({ on: ff.versions[ff.versions.length - 2]!.on, pct: ff.versions[ff.versions.length - 2]!.pct }))}
                        >
                          {w.flags.rollback}
                          <span className="sr-only"> · {f.key}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="st-hint">{w.flags.note}</p>
      <h3 className="st-h3">{w.flags.newTitle}</h3>
      <form
        className="st-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const key = nKey.trim();
          if (!/^[a-z][a-zA-Z0-9.-]{2,40}$/.test(key)) return setNErr(w.flags.errKey);
          if (s.flags.some((f) => f.key === key)) return setNErr(w.flags.errTaken);
          setNErr('');
          run('flagNew', key, (n) => {
            n.flags.push({ key, kind: nKind, owner: as, note: nNote.trim(), versions: [{ on: false, pct: 0, by: as, at: Date.now(), why: '' }] });
          }, '', w.flags.off);
          setNKey('');
          setNNote('');
        }}
      >
        <div className="st-grid2">
          <div className={`st-field${nErr ? ' has-error' : ''}`}>
            <label htmlFor={`${id}-nkey`}>{w.flags.key}</label>
            <input id={`${id}-nkey`} type="text" maxLength={40} spellCheck={false} value={nKey} onChange={(e) => setNKey(e.target.value)} aria-invalid={!!nErr || undefined} aria-describedby={nErr ? `${id}-nkey-e` : undefined} />
            <Err id={`${id}-nkey-e`} text={nErr} />
          </div>
          <div className="st-field">
            <label htmlFor={`${id}-nkind`}>{w.flags.kind}</label>
            <select id={`${id}-nkind`} value={nKind} onChange={(e) => setNKind(e.target.value as 'release' | 'kill')}>
              <option value="release">{w.flags.kinds.release}</option>
              <option value="kill">{w.flags.kinds.kill}</option>
            </select>
          </div>
        </div>
        <div className="st-field">
          <label htmlFor={`${id}-nnote`}>{w.flags.desc}</label>
          <input id={`${id}-nnote`} type="text" maxLength={120} value={nNote} onChange={(e) => setNNote(e.target.value)} />
        </div>
        <p className="st-hint">{w.flags.newNote}</p>
        <button type="submit" className="st-btn st-btn--primary">
          {w.flags.create}
        </button>
      </form>
    </>
  );
}

// ---------------------------------------------------------------- support (UJ-13)

function Support() {
  const { w, lang, s, as, run } = useA();
  const id = useId();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<typeof sample.people | null>(null);
  const [why, setWhy] = useState('');
  const [whyErr, setWhyErr] = useState('');
  const [msg, setMsg] = useState('');
  const can = roleOf(as) === 'support' || roleOf(as) === 'admin';
  const need = (action: string, target: string, change: (n: AdminState) => void, done: string) => {
    if (!why.trim()) {
      setWhyErr(w.errWhy);
      document.getElementById(`${id}-why`)?.focus();
      return;
    }
    setWhyErr('');
    run(action, target, change, '', '', why.trim());
    setMsg(done);
  };
  return (
    <>
      <form
        className="st-form ad-search"
        role="search"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const t = q.trim().toLowerCase();
          setFound(t ? sample.people.filter((p) => p.email.toLowerCase().includes(t) || p.orders.some((o) => o.ref.toLowerCase() === t) || p.events.some((ev) => ev.id.toLowerCase() === t)) : []);
          setMsg('');
        }}
      >
        <div className="st-field">
          <label htmlFor={`${id}-q`}>{w.sup.search}</label>
          <input id={`${id}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-describedby={`${id}-qh`} />
          <p id={`${id}-qh`} className="st-hint">
            {w.sup.searchHint}
          </p>
        </div>
        <button type="submit" className="st-btn st-btn--primary">
          {w.sup.find}
        </button>
      </form>
      <p className="st-hint">{w.sup.readOnly}</p>
      {found && found.length === 0 && <p className="st-empty">{w.sup.none}</p>}
      {found && found.length > 0 && (
        <>
          <Reason id={`${id}-why`} value={why} onChange={setWhy} err={whyErr} label={w.sup.why} />
          {!can && <p className="st-hint">{fill(w.ap.needRole, { role: w.roles.support })}</p>}
          {found.map((p) => (
            <section key={p.email} className="st-card ad-card" aria-label={p.name}>
              <h3 className="st-h3">{p.name}</h3>
              <p className="st-muted">{p.email}</p>
              <h4 className="st-h4">{w.sup.events}</h4>
              <ul className="ad-list">
                {p.events.map((ev) => (
                  <li key={ev.id}>
                    <p>
                      {ev.id} · {ev.title} · {(w.sup.evState as Record<string, string>)[ev.state] ?? ev.state}
                    </p>
                    <button type="button" className="st-btn st-btn--small" disabled={!can} onClick={() => need('regenerateLink', ev.id, () => {}, fill(w.sup.linkDone, { id: ev.id }))}>
                      {w.sup.regen}
                    </button>
                  </li>
                ))}
              </ul>
              <h4 className="st-h4">{w.sup.orders}</h4>
              <ul className="ad-list">
                {p.orders.map((o) => {
                  const state = s.orders[o.ref] ?? o.state;
                  const pending = s.approvals.some((a) => a.kind === 'refund' && a.state === 'pending' && a.refund?.ref === o.ref);
                  return (
                    <li key={o.ref}>
                      <p>
                        {o.ref} · {(w.sup.what as Record<string, string>)[o.what] ?? o.what} · {(w.sup.orderState as Record<string, string>)[state] ?? state} · {sample.gateways.providers.find((g) => g.id === o.gateway)?.name}
                        {pending ? ` · ${w.sup.refundPending}` : ''}
                      </p>
                      <div className="st-btns st-btns--tight">
                        <button type="button" className="st-btn st-btn--small" disabled={!can} onClick={() => need('resendReceipt', o.ref, () => {}, fill(w.sup.receiptDone, { ref: o.ref }))}>
                          {w.sup.receipt}
                        </button>
                        {state === 'paid' && !pending && (
                          <button
                            type="button"
                            className="st-btn st-btn--small"
                            disabled={!can}
                            onClick={() =>
                              need('requestRefund', o.ref, (n) => {
                                n.approvals.unshift({ id: uid('AP'), kind: 'refund', by: as, at: Date.now(), target: o.ref, state: 'pending', decidedBy: '', refund: { email: p.email, ref: o.ref } });
                              }, fill(w.sup.refundSent, { ref: o.ref }))
                            }
                          >
                            {w.sup.refund}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <h4 className="st-h4">{w.sup.history}</h4>
              <ul className="ad-list">
                {s.audit
                  .filter((r) => p.orders.some((o) => o.ref === r.target) || p.events.some((ev) => ev.id === r.target))
                  .slice(0, 6)
                  .map((r) => (
                    <li key={`${r.at}-${r.action}`}>
                      {when(r.at, lang)} · {(w.actions as Record<string, string>)[r.action] ?? r.action} · {r.target} · {staffName(w, r.who)}
                    </li>
                  ))}
              </ul>
            </section>
          ))}
          <p className="st-good" role="status">
            {msg}
          </p>
          <p className="st-hint">{w.sup.refundNote}</p>
          <p className="st-hint">{w.sup.noDelete}</p>
        </>
      )}
      <Approvals kinds={['refund']} />
    </>
  );
}

// ---------------------------------------------------------------- risk (UJ-16, WIREFRAMES §16, §17)

type Case = (typeof sample.cases)[number];
const BAND_ICON: Record<string, string> = { high: '▲', medium: '◆', low: '●' };

function Risk() {
  const { w, lang, s, as, run } = useA();
  const id = useId();
  const [band, setBand] = useState('');
  const [open, setOpen] = useState<string>('');
  const list = sample.cases.filter((c) => !band || c.band === band);
  const c = sample.cases.find((x) => x.id === open);
  const counts = (st: CaseStatus) => Object.values(s.cases).filter((x) => x.status === st).length;
  return (
    <>
      <p className="ad-banner" role="note">
        {w.risk.banner}
      </p>
      <p className="st-muted">{fill(w.risk.counts, { open: counts('open'), watch: counts('watch'), stopped: counts('stopped') })}</p>
      <div className="st-field">
        <label htmlFor={`${id}-band`}>{w.risk.band}</label>
        <select id={`${id}-band`} value={band} onChange={(e) => setBand(e.target.value)}>
          <option value="">{w.risk.all}</option>
          {['high', 'medium', 'low'].map((b) => (
            <option key={b} value={b}>
              {(w.risk.bands as Record<string, string>)[b]}
            </option>
          ))}
        </select>
      </div>
      <div className="st-table-wrap" role="region" aria-label={w.tabs.risk} tabIndex={0}>
        <table className="st-table">
          <caption className="ad-caption">{w.risk.caption}</caption>
          <thead>
            <tr>
              {w.risk.head.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.id}>
                <td>
                  <span className={`ad-band ad-band--${x.band}`}>
                    <span aria-hidden="true">{BAND_ICON[x.band]}</span> {(w.risk.bands as Record<string, string>)[x.band]}
                  </span>
                </td>
                <th scope="row">
                  {x.subject}
                  <br />
                  <span className="st-muted">{fill(w.risk.hostAge, { d: x.hostAge })}</span>
                </th>
                <td>{x.score}</td>
                <td>{x.signals.slice(0, 3).map((g) => (w.risk.sig as Record<string, string>)[g] ?? g).join(' · ')}</td>
                <td>{x.openedAt}</td>
                <td>{(w.risk.status as Record<string, string>)[s.cases[x.id]?.status ?? 'open']}</td>
                <td>
                  <button type="button" className="st-btn st-btn--small" aria-expanded={open === x.id} aria-controls={`${id}-case`} onClick={() => setOpen(open === x.id ? '' : x.id)}>
                    {fill(w.risk.openCase, { id: x.id })}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="st-hint">{fill(w.risk.rules, { n: config.riskThreshold })}</p>
      <div id={`${id}-case`}>{c && <CaseView key={c.id} c={c} as={as} run={run} lang={lang} />}</div>
    </>
  );
}

function CaseView({ c, as, run, lang }: { c: Case; as: string; run: Run; lang: Lang }) {
  const { w, s } = useA();
  const id = useId();
  const st = s.cases[c.id] ?? { status: 'open', notes: [], stoppedAt: 0 };
  const [mode, setMode] = useState<'' | 'stop' | 'clear' | 'reveal' | 'export'>('');
  const [why, setWhy] = useState('');
  const [reason, setReason] = useState('phishing');
  const [stepUp, setStepUp] = useState(false);
  const [err, setErr] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [note, setNote] = useState('');
  const head = `${c.id} · ${c.subject}`;
  const status = (to: CaseStatus, action: string, whyText = '') =>
    run(action, c.id, (n) => {
      const x = (n.cases[c.id] ??= { status: 'open', notes: [], stoppedAt: 0 });
      x.status = to;
      if (to === 'stopped') x.stoppedAt = Date.now();
      if (whyText) x.notes.unshift({ by: as, at: Date.now(), text: whyText });
    }, (w.risk.status as Record<string, string>)[st.status] ?? st.status, (w.risk.status as Record<string, string>)[to] ?? to, whyText);
  const evText = (e: Case['evidence'][number]) => fill((w.ev as Record<string, string>)[e.kind] ?? e.kind, e.v as unknown as Record<string, string>);
  const confirm = () => {
    if (!why.trim()) {
      setErr(w.errWhy);
      document.getElementById(`${id}-why`)?.focus();
      return;
    }
    if (mode === 'stop' && !stepUp) {
      setErr(w.risk.errStep);
      return;
    }
    setErr('');
    if (mode === 'stop') status('stopped', 'stopEvent', `${(w.risk.reasons as Record<string, string>)[reason]}: ${why.trim()}`);
    if (mode === 'clear') status('cleared', 'clearCase', why.trim());
    if (mode === 'reveal') {
      run('revealPhone', c.id, () => {}, '', '', why.trim());
      setRevealed(true);
    }
    if (mode === 'export') {
      run('exportCase', c.id, () => {}, '', '', why.trim());
      const rows = [w.risk.csvHead, ...c.evidence.map((e) => [c.id, e.at, e.kind, evText(e)])];
      download(`${c.id}.csv`, rows.map((r) => r.map((x) => csvCell(String(x))).join(',')).join('\r\n'));
    }
    setMode('');
    setWhy('');
    setStepUp(false);
  };
  return (
    <section className="st-card ad-card ad-case" aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`} className="st-h3">
        {head}
      </h3>
      <p>
        <span className={`ad-band ad-band--${c.band}`}>
          <span aria-hidden="true">{BAND_ICON[c.band]}</span> {(w.risk.bands as Record<string, string>)[c.band]}
        </span>{' '}
        · {fill(w.risk.score, { n: c.score })} · <strong>{(w.risk.status as Record<string, string>)[st.status]}</strong>
      </p>
      {st.status === 'stopped' && (
        <p className="st-warn" role="status">
          {fill(w.risk.stopped, { when: when(st.stoppedAt, lang), sec: config.stopWithinSec })}
        </p>
      )}
      <div className="st-btns">
        {st.status !== 'stopped' && (
          <>
            <button type="button" className="st-btn st-btn--small" disabled={st.status === 'watch'} onClick={() => status('watch', 'watchCase')}>
              {w.risk.watch}
            </button>
            <button type="button" className="st-btn st-btn--small" onClick={() => setMode('clear')}>
              {w.risk.clear}
            </button>
            <button type="button" className="st-btn st-btn--small st-btn--danger" onClick={() => setMode('stop')}>
              {w.risk.stop}
            </button>
          </>
        )}
        {st.status === 'stopped' && (
          <button type="button" className="st-btn st-btn--small" onClick={() => status('open', 'undoStop')}>
            {w.risk.undo}
          </button>
        )}
      </div>
      {mode && (
        <div className="st-card ad-confirm" role="group" aria-label={(w.risk.modes as Record<string, string>)[mode]}>
          <h4 className="st-h4">{(w.risk.modes as Record<string, string>)[mode]}</h4>
          {mode === 'stop' && (
            <div className="st-field">
              <label htmlFor={`${id}-reason`}>{w.risk.reason}</label>
              <select id={`${id}-reason`} value={reason} onChange={(e) => setReason(e.target.value)}>
                {Object.entries(w.risk.reasons).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          )}
          <Reason id={`${id}-why`} value={why} onChange={setWhy} err={err && err !== w.risk.errStep ? err : ''} label={mode === 'stop' ? w.risk.details : w.why} />
          {mode === 'stop' && (
            <>
              <label className="st-check">
                <input type="checkbox" checked={stepUp} onChange={(e) => setStepUp(e.target.checked)} aria-describedby={err === w.risk.errStep ? `${id}-se` : undefined} />
                <span>{w.risk.stepUp}</span>
              </label>
              <Err id={`${id}-se`} text={err === w.risk.errStep ? err : ''} />
              <p className="st-hint">{fill(w.risk.stopWhat, { sec: config.stopWithinSec })}</p>
            </>
          )}
          <div className="st-btns">
            <button type="button" className={`st-btn st-btn--small${mode === 'stop' ? ' st-btn--danger' : ' st-btn--primary'}`} onClick={confirm}>
              {(w.risk.go as Record<string, string>)[mode]}
            </button>
            <button type="button" className="st-btn st-btn--small st-btn--quiet" onClick={() => setMode('')}>
              {w.cancel}
            </button>
          </div>
        </div>
      )}
      <h4 className="st-h4">{w.risk.evidence}</h4>
      <ol className="ad-evidence">
        {c.evidence.map((e) => (
          <li key={e.kind}>
            {evText(e)} <span className="st-muted">· {e.at}</span>
          </li>
        ))}
      </ol>
      <h4 className="st-h4">{w.risk.timeline}</h4>
      <p>{c.timeline.map((t) => (w.risk.steps as Record<string, string>)[t] ?? t).join(' → ')}</p>
      <h4 className="st-h4">{w.risk.linked}</h4>
      <p>{c.linked.accounts || c.linked.similar ? fill(w.risk.linkedText, { n: c.linked.accounts, id: c.linked.similar || '—', sim: c.linked.similarity || '—' }) : w.risk.linkedNone}</p>
      <h4 className="st-h4">{w.risk.investigate}</h4>
      <p>
        {w.risk.phone}: <span className="ad-mono">{revealed ? c.phone : c.phone.replace(/\d(?=(?:\D*\d){3})/g, 'X')}</span>{' '}
        {!revealed && (
          <button type="button" className="st-btn st-btn--small" onClick={() => setMode('reveal')}>
            {w.risk.reveal}
          </button>
        )}
      </p>
      <p className="st-hint">{w.risk.drill}</p>
      <button type="button" className="st-btn st-btn--small" onClick={() => setMode('export')}>
        {w.risk.export}
      </button>
      <h4 className="st-h4">{w.risk.notes}</h4>
      <form
        className="pt-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!note.trim()) return;
          run('noteCase', c.id, (n) => {
            (n.cases[c.id] ??= { status: 'open', notes: [], stoppedAt: 0 }).notes.unshift({ by: as, at: Date.now(), text: note.trim() });
          }, '', note.trim());
          setNote('');
        }}
      >
        <label htmlFor={`${id}-note`} className="sr-only">
          {w.risk.addNote}
        </label>
        <input id={`${id}-note`} type="text" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={w.risk.addNote} />
        <button type="submit" className="st-btn st-btn--small">
          {w.risk.save}
        </button>
      </form>
      <ul className="ad-list">
        {st.notes.map((n) => (
          <li key={`${n.at}-${n.text}`}>
            {n.text} <span className="st-muted">· {staffName(w, n.by)} · {when(n.at, lang)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- gateways (UJ-17, WIREFRAMES §19)

const METHODS = ['upi', 'cards', 'netbanking', 'wallets'];

function Gateways() {
  const { w, lang, s, as, run } = useA();
  const id = useId();
  const [pick, setPick] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const g = s.gateways;
  const usable = g.providers.filter((p) => p.state === 'primary' || p.state === 'warm');
  const pname = (pid: string) => g.providers.find((p) => p.id === pid)?.name ?? pid;
  const openKills = g.kills.filter((k) => !k.reviewedBy);
  const upiP = g.providers.find((p) => p.id === g.methods.upi);
  const simulateDrop = () => {
    const from = g.methods.upi ?? '';
    const warm = g.providers.find((p) => p.id !== from && (p.state === 'warm' || p.state === 'primary'));
    const pct = 71;
    run('healthDrop', pname(from), (n) => {
      const p = n.gateways.providers.find((x) => x.id === from);
      if (p) p.success = pct;
      if (n.gateways.auto && pct < config.failoverBelowPct && warm) {
        n.gateways.methods.upi = warm.id;
        n.gateways.log.unshift({ at: Date.now(), text: 'failover', v: { method: 'upi', from, to: warm.id, pct: String(pct) } });
      }
    }, '', `${pct} %`);
    setMsg(g.auto && warm ? fill(w.gw.failedOver, { from: pname(from), to: warm.name, pct }) : w.gw.noFailover);
  };
  const recover = () => {
    run('healthBack', '', (n) => {
      for (const p of n.gateways.providers) {
        const orig = sample.gateways.providers.find((x) => x.id === p.id);
        if (orig && 'success' in orig) p.success = orig.success;
      }
    });
    setMsg(w.gw.recovered);
  };
  const kill = (pid: string) => {
    run('killSwitch', pname(pid), (n) => {
      const p = n.gateways.providers.find((x) => x.id === pid)!;
      const was = p.state;
      p.state = 'killed';
      const alt = n.gateways.providers.find((x) => x.id !== pid && (x.state === 'warm' || x.state === 'primary'));
      if (was === 'primary' && alt) alt.state = 'primary';
      for (const m of METHODS) if (n.gateways.methods[m] === pid) n.gateways.methods[m] = alt?.id ?? '';
      n.gateways.kills.unshift({ id: pid, by: as, at: Date.now(), reviewedBy: '' });
      n.gateways.log.unshift({ at: Date.now(), text: 'kill', v: { from: pid, to: alt?.id ?? '' } });
    }, '', w.gw.state.killed);
  };
  return (
    <>
      {openKills.map((k) => (
        <div key={`${k.id}-${k.at}`} className="st-warn" role="alert">
          <p>{fill(w.gw.reviewBanner, { name: pname(k.id), who: staffName(w, k.by), when: when(k.at, lang), h: config.killReviewHours })}</p>
          <button
            type="button"
            className="st-btn st-btn--small"
            disabled={k.by === as || roleOf(as) !== 'admin'}
            aria-describedby={`${id}-kr-${k.id}`}
            onClick={() =>
              run('killReview', pname(k.id), (n) => {
                n.gateways.kills.find((x) => x.id === k.id && x.at === k.at)!.reviewedBy = as;
              }, w.gw.unreviewed, w.gw.reviewed)
            }
          >
            {w.gw.review}
          </button>
          <p id={`${id}-kr-${k.id}`} className="st-hint">
            {k.by === as ? w.ap.notOwn : roleOf(as) !== 'admin' ? fill(w.ap.needRole, { role: w.roles.admin }) : ''}
          </p>
        </div>
      ))}
      <ul className="ad-gws">
        {g.providers.map((p) => (
          <li key={p.id} className={`st-card ad-gw ad-gw--${p.state}`}>
            <h3 className="st-h4">
              {p.name} <span className="st-tag">{(w.gw.state as Record<string, string>)[p.state] ?? p.state}</span>
            </h3>
            {p.needsQuote ? (
              <>
                <p className="st-hint">{w.gw.needsQuote}</p>
                <button type="button" className="st-btn st-btn--small" disabled>
                  {w.gw.start}
                </button>
              </>
            ) : (
              <>
                <p>
                  {p.state === 'killed' ? w.gw.stopped : `${(p.success ?? 0) < config.failoverBelowPct ? '○ ' + w.gw.unhealthy : '● ' + w.gw.healthy}`}
                  <br />
                  <span className="st-muted">{fill(w.gw.health, { pct: p.success ?? '—', s: p.latencyS ?? '—', hook: p.webhook ?? '—' })}</span>
                </p>
                {p.state !== 'killed' && (
                  <button type="button" className="st-btn st-btn--small st-btn--danger" disabled={roleOf(as) !== 'admin'} onClick={() => kill(p.id)}>
                    {fill(w.gw.kill, { name: p.name })}
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="st-hint">{w.gw.simNote}</p>
      <h3 className="st-h3">{w.gw.routing}</h3>
      <div className="st-table-wrap" role="region" aria-label={w.gw.routing} tabIndex={0}>
        <table className="st-table">
          <caption className="ad-caption">{w.gw.routing}</caption>
          <thead>
            <tr>
              {w.gw.head.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {METHODS.map((m) => {
              const curP = g.methods[m] ?? '';
              const to = pick[m] ?? '';
              return (
                <tr key={m}>
                  <th scope="row">{(w.methods as Record<string, string>)[m]}</th>
                  <td>{curP ? pname(curP) : w.gw.hidden}</td>
                  <td>
                    <label htmlFor={`${id}-to-${m}`} className="sr-only">
                      {fill(w.gw.moveTo, { method: (w.methods as Record<string, string>)[m] ?? m })}
                    </label>
                    <select id={`${id}-to-${m}`} value={to} onChange={(e) => setPick((x) => ({ ...x, [m]: e.target.value }))}>
                      <option value="">—</option>
                      {usable
                        .filter((p) => p.id !== curP)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="st-btn st-btn--small"
                      disabled={!to || roleOf(as) !== 'admin'}
                      onClick={() => {
                        run('requestSwitch', `${m} → ${pname(to)}`, (n) => {
                          n.approvals.unshift({ id: uid('AP'), kind: 'gateway', by: as, at: Date.now(), target: m, state: 'pending', decidedBy: '', gateway: { method: m, to } });
                        }, pname(curP), pname(to));
                        setPick((x) => ({ ...x, [m]: '' }));
                        setMsg(fill(w.gw.requested, { method: (w.methods as Record<string, string>)[m] ?? m, to: pname(to) }));
                      }}
                    >
                      {w.gw.request}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <label className="st-check">
        <input
          type="checkbox"
          checked={g.auto}
          disabled={roleOf(as) !== 'admin'}
          onChange={(e) => {
            const on = e.target.checked;
            run('autoFailover', '', (n) => {
              n.gateways.auto = on;
            }, String(!on), String(on));
          }}
        />
        <span>{fill(w.gw.auto, { pct: config.failoverBelowPct })}</span>
      </label>
      <div className="st-btns">
        <button type="button" className="st-btn st-btn--small" disabled={!upiP || roleOf(as) !== 'admin'} onClick={simulateDrop}>
          {fill(w.gw.simDrop, { name: upiP?.name ?? '—' })}
        </button>
        <button type="button" className="st-btn st-btn--small st-btn--quiet" onClick={recover}>
          {w.gw.simBack}
        </button>
      </div>
      <p className="st-good" role="status">
        {msg}
      </p>
      <p className="st-hint">{w.gw.inFlight}</p>
      <p className="st-note">{w.gw.refunds}</p>
      <Approvals kinds={['gateway']} />
      <h3 className="st-h4">{w.gw.log}</h3>
      {g.log.length === 0 ? (
        <p className="st-empty">{w.gw.logEmpty}</p>
      ) : (
        <ul className="ad-list">
          {g.log.map((l) => (
            <li key={`${l.at}-${l.text}`}>
              {when(l.at, lang)} · {fill((w.gw.logText as Record<string, string>)[l.text] ?? l.text, { method: (w.methods as Record<string, string>)[l.v.method ?? ''] ?? '', from: pname(l.v.from ?? ''), to: l.v.to ? pname(l.v.to) : w.gw.hidden, pct: l.v.pct ?? '' })}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ---------------------------------------------------------------- audit (every change)

function AuditLog() {
  const { w, lang, s } = useA();
  const id = useId();
  const [who, setWho] = useState('');
  const rows = s.audit.filter((r) => !who || r.who === who);
  const exportCsv = () => {
    const out = [w.audit.head, ...rows.map((r) => [new Date(r.at).toISOString(), staffName(w, r.who), (w.actions as Record<string, string>)[r.action] ?? r.action, r.target, r.before, r.after, r.why])];
    download('audit.csv', out.map((r) => r.map((x) => csvCell(String(x))).join(',')).join('\r\n'));
  };
  return (
    <>
      <div className="pt-row">
        <div className="st-field">
          <label htmlFor={`${id}-who`}>{w.audit.who}</label>
          <select id={`${id}-who`} value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">{w.audit.everyone}</option>
            {config.staff.map((x) => (
              <option key={x.id} value={x.id}>
                {staffName(w, x.id)}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="st-btn st-btn--small" disabled={!rows.length} onClick={exportCsv}>
          {w.audit.export}
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="st-empty">{w.audit.empty}</p>
      ) : (
        <div className="st-table-wrap" role="region" aria-label={w.tabs.audit} tabIndex={0}>
          <table className="st-table">
            <caption className="ad-caption">{w.tabs.audit}</caption>
            <thead>
              <tr>
                {w.audit.head.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.at}-${r.action}-${r.target}`}>
                  <td>{when(r.at, lang)}</td>
                  <td>{staffName(w, r.who)}</td>
                  <td>{(w.actions as Record<string, string>)[r.action] ?? r.action}</td>
                  <td>{r.target}</td>
                  <td>{r.before}</td>
                  <td>{r.after}</td>
                  <td>{r.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="st-hint">{w.audit.note}</p>
    </>
  );
}

// ---------------------------------------------------------------- the console

const TABS = ['dashboard', 'templates', 'pricing', 'flags', 'support', 'risk', 'gateways', 'audit'] as const;
type Tab = (typeof TABS)[number];

/**
 * The staff console prototype (B10; Website B's staff realm, `admin.invitationhub.site` in the product with two-factor
 * sign-in): the dashboard, the template publish workflow with its licence check and automatic QA, pricing and offers
 * under the BR-101 and BR-108 rules, feature flags, support, the Risk tab and the gateway panel, each change with
 * maker-checker where the journeys ask for it and an audit row. Sample records only; this browser keeps them.
 */
export function AdminConsole() {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      return localStorage.getItem(AKEYS.lang) === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });
  const [as, setAsState] = useState<string>(() => {
    try {
      const v = localStorage.getItem(AKEYS.as) ?? '';
      return config.staff.some((x) => x.id === v) ? v : (config.staff[0]?.id ?? 'admin1');
    } catch {
      return config.staff[0]?.id ?? 'admin1';
    }
  });
  const [s, setS] = useState<AdminState>(loadState);
  const [tab, setTab] = useState<Tab>(() => {
    const t = new URLSearchParams(window.location.search).get('tab') as Tab | null;
    return t && TABS.includes(t) ? t : 'dashboard';
  });
  const w = WORDS[lang];
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${w.tabs[tab]} · ${w.appName}`;
  }, [lang, tab, w]);
  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(AKEYS.lang, l);
    } catch {
      /* this page only */
    }
  };
  const setAs = (v: string) => {
    setAsState(v);
    try {
      localStorage.setItem(AKEYS.as, v);
    } catch {
      /* this page only */
    }
  };
  const run: Run = (action, target, change, before = '', after = '', why = '') => setS((prev) => act(prev, as, action, target, change, before, after, why));
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.indexOf(tab);
    const n = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i - 1 + TABS.length) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
    if (n < 0) return;
    e.preventDefault();
    setTab(TABS[n]!);
    document.getElementById(`ad-tab-${TABS[n]}`)?.focus();
  };
  const pending = s.approvals.filter((a) => a.state === 'pending').length;
  return (
    <C.Provider value={{ w, lang, as, s, run }}>
      <div className={`st lang-${lang} pt ad`}>
        <a className="ad-skip" href="#ad-main">
          {w.skip}
        </a>
        <header className="st-top">
          <div className="st-brand">
            <span className="st-logo" aria-hidden="true" />
            <span className="st-brand-name">{w.appName}</span>
          </div>
          <div className="st-actions">
            <label className="ad-as">
              <span>{w.actingAs}</span>
              <select value={as} onChange={(e) => setAs(e.target.value)}>
                {config.staff.map((x) => (
                  <option key={x.id} value={x.id}>
                    {staffName(w, x.id)} ({w.roles[x.role as 'admin' | 'support' | 'finance']})
                  </option>
                ))}
              </select>
            </label>
            <a className="st-btn st-btn--top" href={config.siteUrl}>
              {w.toSite}
            </a>
            <button type="button" className="st-btn st-btn--top" lang={lang === 'en' ? 'hi' : 'en'} onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
              {w.uiSwitch}
            </button>
          </div>
        </header>
        <p className="st-proto">{fill(w.protoNote, { host: config.productHost })}</p>
        <main id="ad-main" className="st-account pt-main" tabIndex={-1}>
          <section className="st-card st-account-card st-account-card--wide" aria-labelledby="ad-title">
            <div className="st-page-head">
              <div>
                <h1 id="ad-title" className="st-h2">
                  {w.title}
                </h1>
                <p className="st-muted">{fill(w.youAre, { who: staffName(w, as), role: w.roles[roleOf(as)] })}</p>
              </div>
              <button
                type="button"
                className="st-btn st-btn--quiet"
                onClick={() => {
                  if (!window.confirm(w.resetAsk)) return;
                  const f = freshState();
                  saveState(f);
                  setS(f);
                }}
              >
                {w.reset}
              </button>
            </div>
            <nav className="st-tabs ad-tabs" role="tablist" aria-label={w.title}>
              {TABS.map((k) => (
                <button key={k} id={`ad-tab-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls={`ad-panel-${k}`} tabIndex={tab === k ? 0 : -1} className="st-tab" onClick={() => setTab(k)} onKeyDown={onTabKey}>
                  {w.tabs[k]}
                  {k === 'dashboard' && pending > 0 ? <span className="st-badge"> {pending}</span> : null}
                </button>
              ))}
            </nav>
            <div id={`ad-panel-${tab}`} role="tabpanel" aria-labelledby={`ad-tab-${tab}`} className="pt-panel" tabIndex={0}>
              <h2 className="sr-only">{w.tabs[tab]}</h2>
              {tab === 'dashboard' && <Dashboard />}
              {tab === 'templates' && <Templates />}
              {tab === 'pricing' && <Pricing />}
              {tab === 'flags' && <Flags />}
              {tab === 'support' && <Support />}
              {tab === 'risk' && <Risk />}
              {tab === 'gateways' && <Gateways />}
              {tab === 'audit' && <AuditLog />}
            </div>
          </section>
        </main>
      </div>
    </C.Provider>
  );
}
