import { useMemo, useState, type ChangeEvent } from 'react';
import config from './config.json';
import { LANG_INFO, LANGS, type EventData, type Lang, type StudioGuest } from '../invite/model';
import { downloadCsv, guestViews, linkFor, newId, newToken, normalisePhone, parseCsv, type GuestStatus } from './store';
import { Dialog, Field, t, Text, when, useWords } from './ui';
import { toHindi } from './translit';
import { KEYS, readJSON, writeJSON } from '../invite/storage';
import { isXlsx, readXlsx, type Sheet } from './xlsx';

/** an approved import, kept so it can be undone (FR-GST-12, BR-66) */
interface ImportBatch {
  id: string;
  at: number;
  ids: string[];
  undone?: boolean;
}

type SetGuests = (g: StudioGuest[]) => void;

/** a language cell of an imported file: a code, a language's own name, or the start of its English name (B7) */
const LANG_NAMES: [string, Lang][] = [['english', 'en'], ['hindi', 'hi'], ['हिंदी', 'hi'], ['marathi', 'mr'], ['gujarati', 'gu'], ['bengali', 'bn'], ['bangla', 'bn'], ['tamil', 'ta'], ['telugu', 'te']];
export function langFrom(v: string): Lang {
  const s = v.trim().toLowerCase();
  if ((LANGS as string[]).includes(s)) return s as Lang;
  const own = LANGS.find((l) => LANG_INFO[l].endonym.toLowerCase() === s);
  if (own) return own;
  return LANG_NAMES.find(([k]) => s.length >= 3 && (s === k || s.startsWith(k.slice(0, 3))))?.[1] ?? 'en';
}
const STATUSES: GuestStatus[] = ['new', 'sent', 'opened', 'replied'];

/**
 * The guest list (FR-GST): add, edit and remove guests, tick each guest's functions one by one or in bulk
 * (FR-GST-09), search and filter (FR-GST-08), import a CSV or Excel file with a check before anything is added
 * (FR-GST-02, FR-GST-03, FR-GST-05 to FR-GST-07), undo an import within a day while none of its links was sent
 * (FR-GST-12, BR-66), and download the list (FR-GST-11).
 */
export function Guests({ ev, guests, setGuests, ui, tick, onToast }: { ev: EventData; guests: StudioGuest[]; setGuests: SetGuests; ui: Lang; tick: number; onToast: (s: string) => void }) {
  const w = useWords();
  // `tick` changes when a guest opens a link or replies in another tab
  const views = useMemo(() => guestViews(guests), [guests, tick]);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [fn, setFn] = useState('');
  const [status, setStatus] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<StudioGuest | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  // recent imports that can still be undone (BR-66: within the set hours, while none of their links was sent)
  const [batches, setBatches] = useState<ImportBatch[]>(() => readJSON<ImportBatch[]>(KEYS.imports, []));
  const saveBatches = (b: ImportBatch[]) => {
    setBatches(b);
    writeJSON(KEYS.imports, b);
  };
  const recent = batches.filter((b) => !b.undone && Date.now() - b.at < config.importUndoHours * 3600 * 1000 && guests.some((g) => b.ids.includes(g.id)));
  const undoImport = (b: ImportBatch) => {
    const ids = new Set(b.ids);
    const left = guests.filter((g) => ids.has(g.id));
    if (left.some((g) => g.shared || g.reminded)) return;
    if (!window.confirm(t(w.undoImportConfirm, { n: left.length }))) return;
    setGuests(guests.filter((g) => !ids.has(g.id)));
    saveBatches(batches.map((x) => (x.id === b.id ? { ...x, undone: true } : x)));
    onToast(t(w.importUndone, { n: left.length }));
  };
  const groups = [...new Set(guests.map((g) => g.group).filter(Boolean))].sort();
  const fnName = (id: string) => ev.events.find((e) => e.id === id)?.name || id;
  const shown = views.filter((v) => {
    const g = v.guest;
    const q = query.trim().toLowerCase();
    if (q && !`${g.name} ${g.nameHi ?? ''} ${g.phone}`.toLowerCase().includes(q)) return false;
    if (group && g.group !== group) return false;
    if (fn && !g.events.includes(fn)) return false;
    if (status && v.status !== status) return false;
    return true;
  });
  const people = guests.reduce((s, g) => s + g.party, 0);
  // long lists show a page at a time (FR-GST-08)
  const [limit, setLimit] = useState(config.guestsPage);
  const allShown = shown.length > 0 && shown.every((v) => sel.has(v.guest.id));
  const bulk = (fnId: string, add: boolean) => {
    setGuests(guests.map((g) => (sel.has(g.id) ? { ...g, events: add ? [...new Set([...g.events, fnId])] : g.events.filter((x) => x !== fnId) } : g)));
  };

  const exportList = () =>
    downloadCsv('guests.csv', [
      [w.fieldName, w.gNameHi, w.fieldPhone, w.gEmail, w.gInstagram, w.gMessenger, w.fieldGroup, w.fieldLang, w.fieldParty, w.fieldFns, w.colLink, w.colStatus],
      ...views.map((v) => [
        v.guest.name,
        v.guest.nameHi ?? '',
        v.guest.phone,
        v.guest.email ?? '',
        v.guest.instagram ?? '',
        v.guest.messenger ?? '',
        v.guest.group,
        v.guest.lang,
        v.guest.party,
        v.guest.events.map(fnName).join('; '),
        linkFor(v.guest.token),
        w.status[v.status],
      ]),
    ]);
  const sample = () =>
    downloadCsv('guests-sample.csv', [
      ['name', 'phone', 'group', 'language', 'people', 'functions'],
      ['Rohan Mehta', '98765 43210', 'Friends', 'en', 2, ev.events.map((e) => e.name).slice(0, 2).join('; ')],
      ['Priya Sharma', '+91 91234 56789', 'Family', 'hi', 3, 'all'],
      ['Anil Kumar', '09812345678', 'Office', 'en', 1, ev.events.find((e) => e.id === ev.main)?.name ?? ''],
    ]);

  return (
    <div className="st-page">
      <div className="st-page-head">
        <div>
          <h2 className="st-h2">{w.guestsTitle}</h2>
          <p className="st-muted">{t(w.guestsCount, { n: guests.length, p: people })}</p>
        </div>
        <div className="st-btns">
          <button type="button" className="st-btn st-btn--primary" onClick={() => setEditing('new')}>
            {w.addGuest}
          </button>
          <button type="button" className="st-btn" onClick={() => setImporting(true)}>
            {w.importCsv}
          </button>
          <button type="button" className="st-btn" onClick={exportList} disabled={guests.length === 0}>
            {w.exportCsv}
          </button>
          <button type="button" className="st-btn st-btn--quiet" onClick={sample}>
            {w.sampleCsv}
          </button>
        </div>
      </div>

      {recent.map((b) => {
        const left = guests.filter((g) => b.ids.includes(g.id));
        const sent = left.some((g) => g.shared || g.reminded);
        return (
          <p key={b.id} className="st-note st-import-undo">
            {t(w.importBatch, { n: left.length, when: when(b.at, ui), h: config.importUndoHours })}{' '}
            <button type="button" className="st-btn st-btn--small" disabled={sent} onClick={() => undoImport(b)}>
              {w.undoImport}
            </button>
            {sent && <span className="st-hint"> {w.undoImportSent}</span>}
          </p>
        );
      })}
      {guests.length === 0 ? (
        <p className="st-empty">{w.emptyGuests}</p>
      ) : (
        <>
          <div className="st-filters">
            <Text label={w.search} value={query} onChange={setQuery} max={60} />
            <Field label={w.filterGroup}>
              {(id) => (
                <select id={id} value={group} onChange={(e) => setGroup(e.target.value)}>
                  <option value="">{w.all}</option>
                  {groups.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={w.filterFn}>
              {(id) => (
                <select id={id} value={fn} onChange={(e) => setFn(e.target.value)}>
                  <option value="">{w.all}</option>
                  {ev.events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={w.filterStatus}>
              {(id) => (
                <select id={id} value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">{w.all}</option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {w.status[s]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>

          {sel.size > 0 && (
            <div className="st-bulk" role="region" aria-label={t(w.selected, { n: sel.size })}>
              <strong>{t(w.selected, { n: sel.size })}</strong>
              <Field label={w.bulkInvite}>
                {(id) => (
                  <select
                    id={id}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) bulk(e.target.value, true);
                    }}
                  >
                    <option value="">…</option>
                    {ev.events.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label={w.bulkUninvite}>
                {(id) => (
                  <select
                    id={id}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) bulk(e.target.value, false);
                    }}
                  >
                    <option value="">…</option>
                    {ev.events.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <button
                type="button"
                className="st-btn st-btn--danger"
                onClick={() => {
                  if (!window.confirm(t(w.deleteMany, { n: sel.size }))) return;
                  setGuests(guests.filter((g) => !sel.has(g.id)));
                  setSel(new Set());
                }}
              >
                {w.bulkDelete}
              </button>
            </div>
          )}

          {shown.length === 0 ? (
            <p className="st-empty">{w.noMatch}</p>
          ) : (
            <div className="st-table-wrap">
              <table className="st-table st-table--guests">
                <thead>
                  <tr>
                    <th scope="col">
                      <input
                        type="checkbox"
                        aria-label={w.selectAll}
                        checked={allShown}
                        onChange={() => setSel(allShown ? new Set() : new Set(shown.map((v) => v.guest.id)))}
                      />
                    </th>
                    <th scope="col">{w.colName}</th>
                    <th scope="col">{w.colPhone}</th>
                    <th scope="col">{w.colGroup}</th>
                    <th scope="col">{w.colLang}</th>
                    <th scope="col">{w.colFns}</th>
                    <th scope="col">{w.colParty}</th>
                    <th scope="col">{w.colStatus}</th>
                    <th scope="col">
                      <span className="sr-only">{w.edit}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, limit).map(({ guest: g, status: s }) => (
                    <tr key={g.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={g.name}
                          checked={sel.has(g.id)}
                          onChange={() => {
                            const n = new Set(sel);
                            if (n.has(g.id)) n.delete(g.id);
                            else n.add(g.id);
                            setSel(n);
                          }}
                        />
                      </td>
                      <td data-label={w.colName}>
                        <strong>{g.name}</strong>
                        {g.nameHi && (
                          <span className="st-muted" lang="hi">
                            {' '}
                            {g.nameHi}
                          </span>
                        )}
                        {g.nameHi && g.nameHiAuto && <span className="st-tag st-tag--sent"> {w.checkHi}</span>}
                      </td>
                      <td data-label={w.colPhone}>{g.phone || '—'}</td>
                      <td data-label={w.colGroup}>{g.group || '—'}</td>
                      <td data-label={w.colLang} lang={g.lang}>
                        {LANG_INFO[g.lang]?.endonym ?? g.lang}
                      </td>
                      <td data-label={w.colFns}>
                        <span className="st-chips">
                          {g.events.map((id) => (
                            <span key={id} className="st-chip">
                              {fnName(id)}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td data-label={w.colParty}>{g.party}</td>
                      <td data-label={w.colStatus}>
                        <span className={`st-tag st-tag--${s}`}>{w.status[s]}</span>
                      </td>
                      <td>
                        <button type="button" className="st-btn st-btn--small" onClick={() => setEditing(g)}>
                          {w.edit}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {shown.length > limit && (
            <p className="st-btns">
              <button type="button" className="st-btn" onClick={() => setLimit((n) => n + config.guestsPage)}>
                {t(w.showMore, { n: Math.min(config.guestsPage, shown.length - limit) })}
              </button>
            </p>
          )}
        </>
      )}

      {editing && (
        <GuestDialog
          ev={ev}
          guest={editing === 'new' ? null : editing}
          guests={guests}
          ui={ui}
          onClose={() => setEditing(null)}
          onSave={(g) => {
            setGuests(editing === 'new' ? [...guests, g] : guests.map((x) => (x.id === g.id ? g : x)));
            setEditing(null);
          }}
          onDelete={(g) => {
            if (!window.confirm(t(w.deleteOne, { name: g.name }))) return;
            setGuests(guests.filter((x) => x.id !== g.id));
            setEditing(null);
          }}
        />
      )}
      {importing && (
        <ImportDialog
          ev={ev}
          guests={guests}
          onClose={() => setImporting(false)}
          onAdd={(list) => {
            setGuests([...guests, ...list]);
            saveBatches([...batches, { id: newId('imp'), at: Date.now(), ids: list.map((g) => g.id) }]);
            setImporting(false);
            onToast(t(w.impDone, { n: list.length }));
          }}
        />
      )}
    </div>
  );
}

/** add or edit one guest */
function GuestDialog({
  ev,
  guest,
  guests,
  ui,
  onClose,
  onSave,
  onDelete,
}: {
  ev: EventData;
  guest: StudioGuest | null;
  guests: StudioGuest[];
  ui: Lang;
  onClose: () => void;
  onSave: (g: StudioGuest) => void;
  onDelete: (g: StudioGuest) => void;
}) {
  const w = useWords();
  const [g, setG] = useState<StudioGuest>(
    () => guest ?? { id: newId('g'), token: newToken(), name: '', nameHi: '', phone: '', group: '', lang: ev.langs.includes(ui) ? ui : (ev.langs[0] ?? 'en'), events: ev.events.map((e) => e.id), party: 1, shared: null, revoked: [] },
  );
  const [tried, setTried] = useState(false);
  const phone = normalisePhone(g.phone);
  const dup = phone ? guests.find((x) => x.id !== g.id && x.phone === phone) : undefined;
  const sameName = g.name.trim() ? guests.find((x) => x.id !== g.id && x.name.trim().toLowerCase() === g.name.trim().toLowerCase() && x.group.trim().toLowerCase() === g.group.trim().toLowerCase()) : undefined;
  const emailBad = !!g.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email.trim());
  const errs = { name: !g.name.trim() ? w.gNameNeed : null, phone: phone === null ? w.phoneBad : null, fns: g.events.length === 0 ? w.gFnsNeed : null };
  const ok = !errs.name && !errs.phone && !errs.fns && !emailBad;
  return (
    <Dialog title={guest ? w.guestEdit : w.guestNew} onClose={onClose}>
      <form
        className="st-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (ok) onSave({ ...g, name: g.name.trim(), nameHi: g.nameHi?.trim() || undefined, phone: phone ?? '', group: g.group.trim() });
        }}
      >
        <Text label={w.gName} value={g.name} onChange={(v) => setG({ ...g, name: v })} error={tried ? errs.name : null} max={80} autoComplete="off" />
        <Text label={w.gNameHi} hint={g.nameHiAuto && g.nameHi ? w.checkHi : w.gNameHiHint} value={g.nameHi ?? ''} onChange={(v) => setG({ ...g, nameHi: v, nameHiAuto: false })} max={80} />
        <p className="st-btns">
          <button type="button" className="st-btn st-btn--small" disabled={!g.name.trim()} onClick={() => setG({ ...g, nameHi: toHindi(g.name), nameHiAuto: true })}>
            {w.suggestHi}
          </button>
        </p>
        <Text
          label={w.gPhone}
          hint={dup ? t(w.dupPhone, { name: dup.name }) : w.gPhoneHint}
          value={g.phone}
          inputMode="tel"
          onChange={(v) => setG({ ...g, phone: v })}
          onBlur={() => phone && setG({ ...g, phone })}
          error={tried || (g.phone.length > 6 && phone === null) ? errs.phone : null}
          max={20}
        />
        <Text label={w.gGroup} hint={sameName ? t(w.dupName, { name: sameName.name }) : w.gGroupHint} value={g.group} onChange={(v) => setG({ ...g, group: v })} max={40} />
        <Text label={w.gEmail} value={g.email ?? ''} inputMode="email" onChange={(v) => setG({ ...g, email: v })} error={emailBad ? w.gEmailBad : null} max={120} />
        <div className="st-grid2">
          <Text label={w.gInstagram} value={g.instagram ?? ''} onChange={(v) => setG({ ...g, instagram: v.trim() })} max={60} />
          <Text label={w.gMessenger} value={g.messenger ?? ''} onChange={(v) => setG({ ...g, messenger: v.trim() })} max={60} />
        </div>
        <Field label={w.gLang}>
          {(id) => (
            <select id={id} value={g.lang} onChange={(e) => setG({ ...g, lang: e.target.value as Lang })}>
              {/* the invitation's languages (and the guest's own, if the host has since switched it off) */}
              {[...new Set([...ev.langs, g.lang])].map((l) => (
                <option key={l} value={l} lang={l}>
                  {LANG_INFO[l].endonym}
                </option>
              ))}
            </select>
          )}
        </Field>
        <fieldset className="st-fieldset st-checks">
          <legend>{w.gFns}</legend>
          {ev.events.map((e) => (
            <label key={e.id} className="st-check">
              <input
                type="checkbox"
                checked={g.events.includes(e.id)}
                onChange={(x) => setG({ ...g, events: x.target.checked ? [...g.events, e.id] : g.events.filter((i) => i !== e.id) })}
              />
              <span>{e.name}</span>
            </label>
          ))}
          {tried && errs.fns && (
            <p className="st-error" role="alert">
              {errs.fns}
            </p>
          )}
        </fieldset>
        <Field label={w.gParty}>
          {(id) => (
            <input
              id={id}
              type="number"
              min={1}
              max={config.partyMax}
              value={g.party}
              inputMode="numeric"
              onChange={(e) => setG({ ...g, party: Math.min(config.partyMax, Math.max(1, Number(e.target.value) || 1)) })}
            />
          )}
        </Field>
        <div className="st-dialog-foot">
          {guest && (
            <button type="button" className="st-btn st-btn--danger" onClick={() => onDelete(guest)}>
              {w.delete}
            </button>
          )}
          <button type="button" className="st-btn" onClick={onClose}>
            {w.cancel}
          </button>
          <button type="submit" className="st-btn st-btn--primary">
            {w.save}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

type ColKey = 'name' | 'phone' | 'group' | 'lang' | 'party' | 'fns';
const COLS: ColKey[] = ['name', 'phone', 'group', 'lang', 'party', 'fns'];
/** header words that map a column without asking (English and Hindi) */
const GUESS: Record<ColKey, string[]> = {
  name: ['name', 'guest', 'guest name', 'full name', 'naam', 'नाम'],
  phone: ['phone', 'mobile', 'whatsapp', 'number', 'phone number', 'contact', 'फ़ोन', 'फोन', 'मोबाइल'],
  group: ['group', 'side', 'relation', 'समूह'],
  lang: ['language', 'lang', 'भाषा'],
  party: ['people', 'party', 'pax', 'count', 'guests', 'लोग'],
  fns: ['functions', 'function', 'events', 'ceremonies', 'invited to', 'समारोह'],
};
interface Row {
  n: number;
  name: string;
  phoneRaw: string;
  group: string;
  lang: Lang;
  party: number;
  fns: string[];
  include: boolean;
}

/**
 * Import a CSV or Excel file (FR-GST-02, FR-GST-03: the first sheet, or another one picked; formulas as their saved
 * values): map the columns, check every row, and add only what the host approves (FR-GST-05).
 */
function ImportDialog({ ev, guests, onClose, onAdd }: { ev: EventData; guests: StudioGuest[]; onClose: () => void; onAdd: (g: StudioGuest[]) => void }) {
  const w = useWords();
  const [table, setTable] = useState<string[][] | null>(null);
  const [map, setMap] = useState<Record<ColKey, number>>({ name: -1, phone: -1, group: -1, lang: -1, party: -1, fns: -1 });
  const [rows, setRows] = useState<Row[] | null>(null);
  const [attest, setAttest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const colWord = (c: ColKey) => (c === 'name' ? w.fieldName : c === 'phone' ? w.fieldPhone : c === 'group' ? w.fieldGroup : c === 'lang' ? w.fieldLang : c === 'party' ? w.fieldParty : w.fieldFns);

  /** a table read from the file: the first row names the columns, which are matched to the fields where possible */
  const take = (data: string[][]) => {
    if (data.length < 2) {
      setError(w.impEmpty);
      setTable(null);
      return;
    }
    setError(null);
    const head = data[0]!.map((h) => h.trim().toLowerCase());
    const m = { ...map };
    for (const c of COLS) m[c] = head.findIndex((h) => GUESS[c].includes(h));
    setMap(m);
    setTable(data);
    setRows(null);
  };
  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > config.importMaxMb * 1024 * 1024) {
      setError(t(w.impTooBig, { mb: config.importMaxMb }));
      return;
    }
    if (/\.xls$/i.test(f.name)) {
      setError(w.impOldXls);
      return;
    }
    if (isXlsx(f)) {
      try {
        const list = await readXlsx(f);
        setSheets(list);
        setSheetIdx(0);
        take(list[0]!.rows);
      } catch {
        setError(w.impBadXlsx);
      }
      return;
    }
    setSheets(null);
    take(parseCsv(await f.text()));
  };

  const matchFns = (cell: string): string[] => {
    const s = cell.trim().toLowerCase();
    if (!s || s === 'all' || s === w.allWord.toLowerCase() || s === 'सभी') return ev.events.map((e) => e.id);
    const parts = s.split(/[;|,]/).map((x) => x.trim()).filter(Boolean);
    const hi = ev.i18n.hi?.events ?? {};
    return ev.events.filter((e) => parts.some((p) => p === e.id.toLowerCase() || p === e.name.toLowerCase() || p === (hi[e.id]?.name ?? '').toLowerCase())).map((e) => e.id);
  };
  const build = () => {
    if (!table) return;
    const cell = (r: string[], c: ColKey) => (map[c] >= 0 ? (r[map[c]] ?? '').trim() : '');
    // empty rows are left out; each row keeps its number in the file, so the host can find it there
    const filled = table
      .slice(1)
      .map((r, i) => ({ r, n: i + 2 }))
      .filter(({ r }) => r.some((c) => (c ?? '').trim()));
    const list: Row[] = filled.map(({ r, n }) => {
      const lang = langFrom(cell(r, 'lang'));
      const fnsCell = cell(r, 'fns');
      return {
        n,
        name: cell(r, 'name'),
        phoneRaw: cell(r, 'phone'),
        group: cell(r, 'group'),
        lang,
        party: Math.min(config.partyMax, Math.max(1, Number(cell(r, 'party')) || 1)),
        fns: map.fns >= 0 && fnsCell ? matchFns(fnsCell) : ev.events.map((e) => e.id),
        include: true,
      };
    });
    setRows(withIssues(list).map((x) => ({ ...x.row, include: x.issues.length === 0 })));
  };
  /** each row's problems: blocking (no name, bad phone) or a look (duplicates, FR-GST-07) */
  function withIssues(list: Row[]) {
    const seen = new Map<string, number>();
    const have = new Set(guests.map((g) => g.phone).filter(Boolean));
    const nameKey = (n: string, grp: string) => `${n.trim().toLowerCase().replace(/\s+/g, ' ')}|${grp.trim().toLowerCase()}`;
    const seenName = new Map<string, number>();
    const haveName = new Set(guests.map((g) => nameKey(g.name, g.group)));
    return list.map((row) => {
      const issues: { text: string; block: boolean }[] = [];
      const phone = normalisePhone(row.phoneRaw);
      if (!row.name) issues.push({ text: w.issueNoName, block: true });
      if (phone === null) issues.push({ text: w.issueBadPhone, block: true });
      if (phone) {
        if (seen.has(phone)) issues.push({ text: t(w.issueDupBatch, { n: seen.get(phone)! }), block: false });
        else seen.set(phone, row.n);
        if (have.has(phone)) issues.push({ text: w.issueDupList, block: false });
      }
      if (row.name) {
        const k = nameKey(row.name, row.group);
        if (seenName.has(k)) issues.push({ text: t(w.issueDupNameBatch, { n: seenName.get(k)! }), block: false });
        else seenName.set(k, row.n);
        if (haveName.has(k)) issues.push({ text: w.issueDupNameList, block: false });
      }
      return { row, issues, phone, blocked: issues.some((x) => x.block) };
    });
  }
  const checked = rows ? withIssues(rows) : [];
  const ready = checked.filter((c) => c.issues.length === 0).length;
  const look = checked.filter((c) => c.issues.length > 0 && !c.blocked).length;
  const blocked = checked.filter((c) => c.blocked).length;
  const adding = checked.filter((c) => c.row.include && !c.blocked);
  const setRow = (n: number, patch: Partial<Row>) => setRows((r) => r?.map((x) => (x.n === n ? { ...x, ...patch } : x)) ?? null);

  return (
    <Dialog title={w.impTitle} onClose={onClose} wide>
      {!table && (
        <>
          <p>{w.impHelp}</p>
          <label className="st-btn st-btn--primary st-file">
            <input type="file" accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => void read(e)} />
            {w.impChoose}
          </label>
          {error && (
            <p className="st-error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
      {table && !rows && (
        <>
          {sheets && sheets.length > 1 && (
            <Field label={w.impSheet}>
              {(id) => (
                <select
                  id={id}
                  value={sheetIdx}
                  onChange={(e) => {
                    const i = Number(e.target.value);
                    setSheetIdx(i);
                    take(sheets[i]!.rows);
                  }}
                >
                  {sheets.map((sh, i) => (
                    <option key={i} value={i}>
                      {sh.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <h3 className="st-h3">{w.impMap}</h3>
          <div className="st-grid2">
            {COLS.map((c) => (
              <Field key={c} label={colWord(c)}>
                {(id) => (
                  <select id={id} value={map[c]} onChange={(e) => setMap({ ...map, [c]: Number(e.target.value) })}>
                    <option value={-1}>{w.impNotInFile}</option>
                    {table[0]!.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `#${i + 1}`}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            ))}
          </div>
          <div className="st-dialog-foot">
            <button type="button" className="st-btn" onClick={onClose}>
              {w.cancel}
            </button>
            <button type="button" className="st-btn st-btn--primary" disabled={map.name < 0} onClick={build}>
              {w.impCheck}
            </button>
          </div>
        </>
      )}
      {rows && (
        <>
          <p className="st-import-sum">
            <span className="st-tag st-tag--replied">{t(w.impReady, { n: ready })}</span> <span className="st-tag st-tag--sent">{t(w.impLook, { n: look })}</span>{' '}
            <span className="st-tag st-tag--bad">{t(w.impBlocked, { n: blocked })}</span>
          </p>
          <div className="st-table-wrap st-table-wrap--import">
            <table className="st-table">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">{w.impAdd}</span>
                  </th>
                  <th scope="col">#</th>
                  <th scope="col">{w.fieldName}</th>
                  <th scope="col">{w.fieldPhone}</th>
                  <th scope="col">{w.fieldGroup}</th>
                  <th scope="col">{w.fieldFns}</th>
                  <th scope="col">{w.colStatus}</th>
                </tr>
              </thead>
              <tbody>
                {checked.map(({ row, issues, blocked: b, phone }) => (
                  <tr key={row.n} className={b ? 'is-blocked' : issues.length ? 'is-look' : ''}>
                    <td>
                      <input type="checkbox" aria-label={`${row.n} ${row.name}`} checked={row.include && !b} disabled={b} onChange={(e) => setRow(row.n, { include: e.target.checked })} />
                    </td>
                    <td>{row.n}</td>
                    <td>
                      <input className="st-cell" aria-label={`${w.fieldName} ${row.n}`} value={row.name} maxLength={80} onChange={(e) => setRow(row.n, { name: e.target.value, include: true })} />
                    </td>
                    <td>
                      <input className="st-cell" aria-label={`${w.fieldPhone} ${row.n}`} value={row.phoneRaw} maxLength={20} onChange={(e) => setRow(row.n, { phoneRaw: e.target.value, include: true })} />
                      {phone && phone !== row.phoneRaw && <span className="st-muted st-small"> {phone}</span>}
                    </td>
                    <td>{row.group || '—'}</td>
                    <td>{row.fns.length === ev.events.length ? w.all : row.fns.map((id) => ev.events.find((e) => e.id === id)?.name).join(', ') || '—'}</td>
                    <td>{issues.length ? issues.map((i) => i.text).join('; ') : '✓'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <label className="st-check st-attest">
            <input type="checkbox" checked={attest} onChange={(e) => setAttest(e.target.checked)} />
            <span>{w.attest}</span>
          </label>
          <div className="st-dialog-foot">
            <button type="button" className="st-btn" onClick={onClose}>
              {w.cancel}
            </button>
            <button
              type="button"
              className="st-btn st-btn--primary"
              disabled={!attest || adding.length === 0}
              onClick={() =>
                onAdd(
                  adding.map((c) => ({
                    id: newId('g'),
                    token: newToken(),
                    name: c.row.name,
                    phone: c.phone ?? '',
                    group: c.row.group,
                    lang: c.row.lang,
                    events: c.row.fns.length ? c.row.fns : ev.events.map((e) => e.id),
                    party: c.row.party,
                    shared: null,
                    revoked: [],
                    // Hindi readers get a suggested Hindi spelling, marked for the host to check (FR-GST-13)
                    ...(c.row.lang === 'hi' && /^[A-Za-z\s.'-]+$/.test(c.row.name) ? { nameHi: toHindi(c.row.name), nameHiAuto: true } : {}),
                  })),
                )
              }
            >
              {t(w.impAdd, { n: adding.length })}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
