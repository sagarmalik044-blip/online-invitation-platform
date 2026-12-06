import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import config from './config.json';
import { KEYS, readJSON, writeJSON } from '../invite/storage';
import { PACKS, type EventData, type Lang, type Memory, type Published, type StudioGuest } from '../invite/model';
import { buyUrl, owns } from './Account';
import { changedGroups, guestViews, initialDraft, keepRevision, publish, readGuests, readHistory, readPublished, saveGuests, validate, type Revision } from './store';
import { ago, Dialog, STUDIO_WORDS, t, when, WordsCtx, type StudioWords } from './ui';
import { Design } from './Design';
import { Guests } from './Guests';
import { Send } from './Send';
import { Replies } from './Replies';

type Tab = 'design' | 'guests' | 'send' | 'replies';
const TABS: Tab[] = ['design', 'guests', 'send', 'replies'];
const tabWord = (w: StudioWords, k: Tab) => (k === 'design' ? w.tabDesign : k === 'guests' ? w.tabGuests : k === 'send' ? w.tabSend : w.tabReplies);
const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/**
 * The host's studio after the purchase (L-38; wireframes §5, §7, §23): customise the invitation with a live preview,
 * keep the guest list with a personal link per guest, send each link from the host's own WhatsApp, and follow the
 * replies. A prototype: everything is kept in this browser (`storage.ts`).
 */
export function StudioApp() {
  const [ui, setUi] = useState<Lang>(() => readJSON<Lang>(KEYS.uiLang, 'en'));
  const w = STUDIO_WORDS[ui];
  const [tab, setTab] = useState<Tab>(() => {
    const h = window.location.hash.slice(1) as Tab;
    return TABS.includes(h) ? h : 'design';
  });

  // the draft, with undo and redo (changes closer together than `undoGapMs` are one step)
  const [ev, setEv] = useState<EventData>(initialDraft);
  const evRef = useRef(ev);
  const past = useRef<EventData[]>([]);
  const future = useRef<EventData[]>([]);
  const lastPush = useRef(0);
  const [, setStackTick] = useState(0);
  const update = useCallback((fn: (d: EventData) => EventData) => {
    const prev = evRef.current;
    const next = fn(prev);
    if (next === prev) return;
    const now = Date.now();
    if (now - lastPush.current > config.undoGapMs) {
      past.current.push(prev);
      if (past.current.length > config.undoSteps) past.current.shift();
    }
    lastPush.current = now;
    future.current = [];
    evRef.current = next;
    setEv(next);
    setStackTick((n) => n + 1);
  }, []);
  const step = useCallback((from: React.RefObject<EventData[]>, to: React.RefObject<EventData[]>) => {
    const next = from.current.pop();
    if (!next) return;
    to.current.push(evRef.current);
    lastPush.current = 0;
    evRef.current = next;
    setEv(next);
    setStackTick((n) => n + 1);
  }, []);
  const undo = useCallback(() => step(past, future), [step]);
  const redo = useCallback(() => step(future, past), [step]);

  // autosave (FR-CUST-03): kept on this device a moment after the last change, with a draft revision now and then
  const [savedAt, setSavedAt] = useState<number | null>(() => (readJSON(KEYS.draft, null) ? Date.now() : null));
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSaving(true);
    const id = window.setTimeout(() => {
      const ok = writeJSON(KEYS.draft, ev);
      setSaveFailed(!ok);
      setSaving(false);
      if (ok) {
        setSavedAt(Date.now());
        keepRevision(ev, 'draft');
      }
    }, config.autosaveMs);
    return () => window.clearTimeout(id);
  }, [ev]);
  const [, setClock] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setClock((n) => n + 1), 5000);
    return () => window.clearInterval(id);
  }, []);

  const [guests, setGuestsState] = useState<StudioGuest[]>(readGuests);
  const setGuests = useCallback((g: StudioGuest[]) => {
    setGuestsState(g);
    saveGuests(g);
  }, []);
  const [pub, setPub] = useState<Published | null>(readPublished);
  // replies and opened links arrive from the guest page in another tab
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key?.startsWith('ih.reply.') || e.key?.startsWith('ih.opened.') || e.key?.startsWith('ih.memories.')) setTick((n) => n + 1);
    };
    const vis = () => document.visibilityState === 'visible' && setTick((n) => n + 1);
    window.addEventListener('storage', on);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('storage', on);
      document.removeEventListener('visibilitychange', vis);
    };
  }, []);

  // when the host last looked at the replies (an in-app notice on the tab, FR-NTF-05)
  const [seen, setSeen] = useState(() => readJSON<number>(KEYS.seen, 0));
  // replies and guests' photos (the "guests added photos" notice, L-26) that came in since the host last looked
  const photosEventId = pub?.event.id ?? ev.id;
  const newReplies = useMemo(
    () =>
      guestViews(guests).filter((v) => v.reply && v.reply.at > seen).length +
      readJSON<Memory[]>(KEYS.memories(photosEventId), []).filter((m) => !m.reported && m.at > seen).length,
    [guests, tick, seen, photosEventId],
  );
  useEffect(() => {
    if (tab !== 'replies') return;
    const n = Date.now();
    writeJSON(KEYS.seen, n);
    setSeen(n);
  }, [tab, tick]);

  const [dialog, setDialog] = useState<'publish' | 'history' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || typing(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [undo, redo]);

  useEffect(() => {
    document.documentElement.lang = ui;
    document.title = `${w.appName} · ${ev.groom.name} & ${ev.bride.name}`;
  }, [ui, w.appName, ev.groom.name, ev.bride.name]);

  const go = (k: Tab) => {
    setTab(k);
    window.history.replaceState(null, '', `#${k}`);
  };
  // the template is bought (FR-MKT-07): until then the studio can be tried, the preview carries a watermark
  // (FR-MKT-09) and publishing waits for the purchase
  const pack = PACKS[ev.template];
  const owned = owns(ev.template);
  const status = saveFailed ? w.saveFailed : saving ? w.saving : savedAt ? (Date.now() - savedAt < 4000 ? w.savedNow : t(w.savedAgo, { t: ago(Date.now() - savedAt, ui) })) : '';

  return (
    <WordsCtx.Provider value={w}>
      <div className={`st lang-${ui}`}>
        <header className="st-top">
          <div className="st-brand">
            <span className="st-logo" aria-hidden="true" />
            <span className="st-brand-name">{w.appName}</span>
          </div>
          <div className="st-title">
            <strong>
              {ev.groom.name || '…'} &amp; {ev.bride.name || '…'}
            </strong>
            <span className={`st-save${saveFailed ? ' is-bad' : ''}`} role="status">
              {status ? `${w.draft} · ${status}` : w.draft}
            </span>
          </div>
          <div className="st-actions">
            <button type="button" className="st-btn st-btn--top" onClick={undo} disabled={past.current.length === 0} aria-keyshortcuts="Control+Z">
              {w.undo}
            </button>
            <button type="button" className="st-btn st-btn--top" onClick={redo} disabled={future.current.length === 0} aria-keyshortcuts="Control+Shift+Z">
              {w.redo}
            </button>
            <button type="button" className="st-btn st-btn--top" onClick={() => setDialog('history')}>
              {w.history}
            </button>
            <a className="st-btn st-btn--top" href={config.account.homeUrl}>
              {w.myTemplates}
            </a>
            <span className="st-pub">{pub ? t(w.publishedV, { n: pub.version }) : w.notPublished}</span>
            <button type="button" className="st-btn st-btn--gold" onClick={() => setDialog('publish')}>
              {w.publish}
            </button>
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
        {!owned && pack && (
          <p className="st-warn st-trying">
            {t(w.tryingNote, { name: pack.name })}{' '}
            <a className="st-btn st-btn--small st-btn--primary" href={buyUrl(pack)}>
              {t(w.buyThis, { name: pack.name })}
            </a>
          </p>
        )}
        <nav className="st-tabs" role="tablist" aria-label={w.appName}>
          {TABS.map((k) => (
            <button key={k} id={`st-tab-${k}`} type="button" role="tab" aria-selected={tab === k} aria-controls={`st-panel-${k}`} className="st-tab" onClick={() => go(k)}>
              {tabWord(w, k)}
              {k === 'replies' && newReplies > 0 && tab !== 'replies' && (
                <span className="st-badge">
                  {newReplies}
                  <span className="sr-only"> {t(w.newReplies, { n: newReplies })}</span>
                </span>
              )}
            </button>
          ))}
        </nav>
        <main id={`st-panel-${tab}`} role="tabpanel" aria-labelledby={`st-tab-${tab}`} className={`st-main st-main--${tab}`}>
          {tab === 'design' && <Design ev={ev} update={update} ui={ui} owned={owned} />}
          {tab === 'guests' && <Guests ev={ev} guests={guests} setGuests={setGuests} ui={ui} tick={tick} onToast={setToast} />}
          {tab === 'send' && <Send ev={ev} pub={pub} guests={guests} setGuests={setGuests} ui={ui} tick={tick} onToast={setToast} />}
          {tab === 'replies' && <Replies ev={pub?.event ?? ev} guests={guests} ui={ui} tick={tick} onToast={setToast} />}
        </main>
        {dialog === 'publish' && (
          <PublishDialog
            ev={ev}
            pub={pub}
            buyHref={owned || !pack ? null : buyUrl(pack)}
            holders={guests.length}
            ui={ui}
            onClose={() => setDialog(null)}
            onPublish={() => {
              const p = publish(ev);
              setPub(p);
              setDialog(null);
              setToast(t(w.publishedToast, { n: p.version }));
            }}
          />
        )}
        {dialog === 'history' && (
          <HistoryDialog
            ui={ui}
            onClose={() => setDialog(null)}
            onRestore={(r) => {
              keepRevision(evRef.current, 'draft');
              update(() => structuredClone(r.event));
              setDialog(null);
              setToast(w.restored);
            }}
          />
        )}
        <div className="st-toast" role="status" aria-live="polite">
          {toast}
        </div>
      </div>
    </WordsCtx.Provider>
  );
}

/** Publish (FR-CUST-05): the checks, what changed, and who already holds a link. */
function PublishDialog({
  ev,
  pub,
  buyHref,
  holders,
  ui,
  onClose,
  onPublish,
}: {
  ev: EventData;
  pub: Published | null;
  /** set while the template is not bought: publishing waits for the purchase (FR-MKT-07, FR-MKT-09) */
  buyHref: string | null;
  holders: number;
  ui: Lang;
  onClose: () => void;
  onPublish: () => void;
}) {
  const w = STUDIO_WORDS[ui];
  const issues = validate(ev);
  const changes = pub ? changedGroups(pub.event, ev) : [];
  return (
    <Dialog title={w.publishTitle} onClose={onClose}>
      <h3 className="st-h3">{w.checks}</h3>
      {issues.length ? (
        <>
          <p>{w.fixFirst}</p>
          <ul className="st-list st-list--bad">
            {issues.map((i, k) => (
              <li key={k}>{t(w[i.key as keyof StudioWords] as string, i.vals)}</li>
            ))}
          </ul>
        </>
      ) : (
        <p className="st-good">{w.allGood}</p>
      )}
      <h3 className="st-h3">{w.changes}</h3>
      {!pub ? (
        <p>{w.firstPublish}</p>
      ) : changes.length ? (
        <ul className="st-list">
          {changes.map((c) => (
            <li key={c}>{w[c as keyof StudioWords] as string}</li>
          ))}
        </ul>
      ) : (
        <p>{w.noChanges}</p>
      )}
      {pub && holders > 0 && <p className="st-note">{t(w.holders, { n: holders })}</p>}
      {buyHref && <p className="st-warn">{w.publishNeedsBuy}</p>}
      <div className="st-dialog-foot">
        <button type="button" className="st-btn" onClick={onClose}>
          {w.cancel}
        </button>
        {buyHref ? (
          <a className="st-btn st-btn--primary" href={buyHref}>
            {w.buyToPublish}
          </a>
        ) : (
          <button type="button" className="st-btn st-btn--primary" disabled={issues.length > 0} onClick={onPublish}>
            {w.publishNow}
          </button>
        )}
      </div>
    </Dialog>
  );
}

/** Revision history (FR-CUST-04): restoring makes a new draft; nothing is lost. */
function HistoryDialog({ ui, onClose, onRestore }: { ui: Lang; onClose: () => void; onRestore: (r: Revision) => void }) {
  const w = STUDIO_WORDS[ui];
  const list = readHistory();
  return (
    <Dialog title={w.historyTitle} onClose={onClose}>
      <p className="st-hint">{w.historyHelp}</p>
      {list.length === 0 ? (
        <p>{w.noHistory}</p>
      ) : (
        <ul className="st-history">
          {list.map((r) => (
            <li key={r.at}>
              <span className={r.kind === 'published' ? 'st-tag st-tag--gold' : 'st-tag'}>{r.kind === 'published' ? t(w.revPublished, { n: r.version ?? 0 }) : w.revDraft}</span>
              <span>{when(r.at, ui)}</span>
              <span className="st-muted">
                {r.event.groom.name} &amp; {r.event.bride.name} · {r.event.events.length}
              </span>
              <button type="button" className="st-btn st-btn--small" onClick={() => onRestore(r)}>
                {w.restore}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
