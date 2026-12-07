import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import config from './config.json';
import inviteConfig from '../invite/config.json';
import { isMapLink, LANG_INFO, LANGS, linkClosesAt, locale, PACKS, sectionOrder, TZ_OFFSET, type EventData, type EventItem, type FamilyMember, type Lang, type Overrides, type StoryItem } from '../invite/model';
import { playerFor, tracksFor, type Player, type Track } from '../invite/music';
import { newId, normalisePhone, PASS_RE, shrinkPhoto, UPI_RE } from './store';
import { Field, Group, t, Text, useWords } from './ui';

type Update = (fn: (d: EventData) => EventData) => void;
type Side = 'groom' | 'bride';

/** the host's words in a language other than the event's main one (B7: any of the event's languages) */
const ovOf = (d: EventData, l: Lang): Overrides => d.i18n[l] ?? {};
const withOv = (d: EventData, l: Lang, fn: (o: Overrides) => Overrides): EventData => ({ ...d, i18n: { ...d.i18n, [l]: fn(ovOf(d, l)) } });
/** "2027-02-12T10:00:00+05:30" for a date-and-time input, and back (the event's time zone, India) */
const toLocalInput = (iso: string) => (iso ? iso.slice(0, 16) : '');
const fromLocalInput = (v: string) => (v ? `${v}:00${TZ_OFFSET}` : '');

/**
 * The studio's Design tab (wireframe §5): the sections and the look on the left, the live preview in the middle,
 * every field on the right; on narrower screens one of the three at a time.
 */
export function Design({ ev, update, ui, owned }: { ev: EventData; update: Update; ui: Lang; owned: boolean }) {
  const w = useWords();
  const [sub, setSub] = useState<'fields' | 'sections' | 'preview'>('fields');
  return (
    <div className={`st-design st-design--${sub}`}>
      <div className="st-subtabs" role="tablist" aria-label={w.tabDesign}>
        {(['fields', 'sections', 'preview'] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={sub === k} className="st-subtab" onClick={() => setSub(k)}>
            {k === 'fields' ? w.subFields : k === 'sections' ? w.subSections : w.subPreview}
          </button>
        ))}
      </div>
      <aside className="st-col st-col--sections" aria-label={w.subSections}>
        <SectionsPanel ev={ev} update={update} ui={ui} />
      </aside>
      <section className="st-col st-col--preview" aria-label={w.preview}>
        <Preview ev={ev} ui={ui} owned={owned} />
      </section>
      <section className="st-col st-col--fields" aria-label={w.subFields}>
        <Fields ev={ev} update={update} ui={ui} />
      </section>
    </div>
  );
}

/** which sections show, the colours, blessing approval and music */
function SectionsPanel({ ev, update, ui }: { ev: EventData; update: Update; ui: Lang }) {
  const w = useWords();
  const pack = PACKS[ev.template]!;
  const optional = new Set<string>(pack.sectionsOptional);
  const order = sectionOrder(pack.sections, ev.order);
  const move = (i: number, by: number) =>
    update((d) => {
      const o = [...sectionOrder(pack.sections, d.order)];
      [o[i], o[i + by]] = [o[i + by]!, o[i]!];
      return { ...d, order: o };
    });
  return (
    <div className="st-panel">
      <h2 className="st-h2">{w.sections}</h2>
      <p className="st-hint">{w.sectionsHelp}</p>
      <ul className="st-sections">
        {order.map((s, i) => {
          const name = w.sectionNames[s as keyof typeof w.sectionNames] ?? s;
          const on = !ev.hidden.includes(s);
          // the opening, the names and the closing stay where they are; the rest move up and down
          const movable = i >= 2 && i < order.length - 1;
          return (
            <li key={s} className="st-section-row">
              {optional.has(s) ? (
                <label className="st-switch">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => update((d) => ({ ...d, hidden: on ? [...d.hidden, s] : d.hidden.filter((x) => x !== s) }))}
                  />
                  <span className="st-switch-ui" aria-hidden="true" />
                  <span>{name}</span>
                </label>
              ) : (
                <span className="st-locked">
                  <span>{name}</span>
                  <span className="st-muted">{w.alwaysOn}</span>
                </span>
              )}
              {movable && (
                <span className="st-btns st-btns--tight st-move">
                  <button type="button" className="st-btn st-btn--tiny" disabled={i <= 2} onClick={() => move(i, -1)} aria-label={t(w.moveSectionUp, { name })}>
                    ↑
                  </button>
                  <button type="button" className="st-btn st-btn--tiny" disabled={i >= order.length - 2} onClick={() => move(i, 1)} aria-label={t(w.moveSectionDown, { name })}>
                    ↓
                  </button>
                </span>
              )}
              {s === 'gallery' && on && ev.gallery.length === 0 && <span className="st-muted st-small">{w.galleryNeedsPhotos}</span>}
            </li>
          );
        })}
      </ul>
      <h2 className="st-h2">{w.look}</h2>
      <fieldset className="st-fieldset">
        <legend>{w.colours}</legend>
        <div className="st-swatches">
          {pack.variations.map((v) => (
            <label key={v.id} className={`st-swatch${ev.variation === v.id ? ' is-on' : ''}`}>
              <input type="radio" name="variation" checked={ev.variation === v.id} onChange={() => update((d) => ({ ...d, variation: v.id }))} />
              <span className="st-swatch-dots" aria-hidden="true">
                {v.swatch.map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
              </span>
              <span>{(v.name as Partial<Record<Lang, string>>)[ui] ?? v.name.en}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="st-fieldset">
        <legend>{w.approval}</legend>
        {(['host', 'auto'] as const).map((a) => (
          <label key={a} className="st-radio">
            <input type="radio" name="approval" checked={ev.blessingApproval === a} onChange={() => update((d) => ({ ...d, blessingApproval: a }))} />
            <span>{a === 'host' ? w.approvalHost : w.approvalAuto}</span>
          </label>
        ))}
      </fieldset>
      <label className="st-switch st-switch--block">
        <input type="checkbox" checked={ev.guestUploads} onChange={() => update((d) => ({ ...d, guestUploads: !d.guestUploads }))} />
        <span className="st-switch-ui" aria-hidden="true" />
        <span>{w.guestUploads}</span>
      </label>
      <MusicPicker ev={ev} update={update} ui={ui} />
    </div>
  );
}

/** the invitation's music (FR-CUST-10): the template's tracks, played here on request, or none */
function MusicPicker({ ev, update, ui }: { ev: EventData; update: Update; ui: Lang }) {
  const w = useWords();
  const pack = PACKS[ev.template]!;
  // the template's own tracks, then the platform's recorded library (FR-MED-10)
  const tracks = tracksFor(pack.music.tracks as Track[]);
  const [playing, setPlaying] = useState<string | null>(null);
  const player = useRef<Player | null>(null);
  useEffect(() => () => player.current?.stop(), []);
  const play = (t: Track) => {
    player.current?.stop();
    player.current = null;
    if (playing === t.id) {
      setPlaying(null);
      return;
    }
    player.current = playerFor(t);
    player.current?.start();
    setPlaying(t.id);
  };
  const choice = ev.music ?? pack.music.default;
  return (
    <fieldset className="st-fieldset">
      <legend>{w.music}</legend>
      {tracks.map((t) => (
        <div key={t.id} className="st-music-row">
          <label className="st-radio">
            <input type="radio" name="music" checked={choice === t.id} onChange={() => update((d) => ({ ...d, music: t.id }))} />
            <span>
              {t.name[ui] ?? t.name.en}
              {t.id === pack.music.default && <span className="st-muted st-small"> · {w.musicDefault}</span>}
              {t.kind === 'file' && (
                <>
                  <br />
                  <span className="st-muted st-small">{t.licence}</span>
                </>
              )}
            </span>
          </label>
          <button type="button" className="st-btn st-btn--tiny" aria-pressed={playing === t.id} onClick={() => play(t)}>
            {playing === t.id ? w.stopPlay : w.play}
          </button>
        </div>
      ))}
      <label className="st-radio">
        <input type="radio" name="music" checked={choice === 'off'} onChange={() => update((d) => ({ ...d, music: 'off' }))} />
        <span>{w.musicOffChoice}</span>
      </label>
      <p className="st-hint">{w.musicHelp}</p>
    </fieldset>
  );
}

/**
 * The live preview (FR-CUST-02): the real invitation page in a frame, sent each change of the draft. "View as guest"
 * picks the language, the functions and the name, so the host sees exactly what one guest will see (FR-REN-09).
 */
function Preview({ ev, ui, owned }: { ev: EventData; ui: Lang; owned: boolean }) {
  const w = useWords();
  const [device, setDevice] = useState<'phone' | 'laptop'>('phone');
  const [lang, setLang] = useState<Lang>(ui);
  const [fns, setFns] = useState<string[] | null>(null);
  const [name, setName] = useState('');
  const [replay, setReplay] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const ids = ev.events.map((e) => e.id);
  const chosen = fns?.filter((id) => ids.includes(id)) ?? null;
  const q = new URLSearchParams({ preview: '1', lang: ev.langs.includes(lang) ? lang : (ev.langs[0] ?? 'en') });
  if (chosen) q.set('fx', chosen.join(','));
  if (name.trim()) q.set('name', name.trim());
  // a watermark on the invitation until the template is bought (FR-MKT-09)
  if (!owned) q.set('wm', '1');
  const tabUrl = `${config.inviteBase}?${q.toString()}`;
  if (!replay) q.set('open', '1');
  const src = `${config.inviteBase}?${q.toString()}`;

  // the draft goes to the frame a moment after each change, and again when the frame (re)loads
  const send = () => frame.current?.contentWindow?.postMessage({ type: 'ih-draft', event: ev }, window.location.origin);
  useEffect(() => {
    const id = window.setTimeout(send, config.previewMs);
    return () => window.clearTimeout(id);
  });

  // the phone frame scales to fit the space it has
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, (el.clientWidth - 16) / 390, (el.clientHeight - 16) / 844));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [device]);

  return (
    <div className="st-preview">
      <div className="st-preview-bar">
        <h2 className="st-h2">{w.preview}</h2>
        <div className="st-seg" role="group" aria-label={w.preview}>
          {(['phone', 'laptop'] as const).map((d) => (
            <button key={d} type="button" aria-pressed={device === d} className="st-seg-btn" onClick={() => setDevice(d)}>
              {d === 'phone' ? w.devPhone : w.devLaptop}
            </button>
          ))}
        </div>
      </div>
      <details className="st-viewas">
        <summary>{w.viewAs}</summary>
        <div className="st-viewas-body">
          <Text label={w.previewName} value={name} onChange={setName} max={60} />
          <Field label={w.previewLang}>
            {(id) => (
              <select id={id} value={ev.langs.includes(lang) ? lang : (ev.langs[0] ?? 'en')} onChange={(e) => setLang(e.target.value as Lang)}>
                {ev.langs.map((l) => (
                  <option key={l} value={l} lang={l}>
                    {LANG_INFO[l].endonym}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <fieldset className="st-fieldset st-checks">
            <legend>{w.previewFns}</legend>
            {ev.events.map((e) => (
              <label key={e.id} className="st-check">
                <input
                  type="checkbox"
                  checked={!chosen || chosen.includes(e.id)}
                  onChange={(x) => {
                    const cur = chosen ?? ids;
                    const next = x.target.checked ? [...cur, e.id] : cur.filter((i) => i !== e.id);
                    setFns(next.length === ids.length ? null : next);
                  }}
                />
                <span>{e.name || w.fnDefault}</span>
              </label>
            ))}
          </fieldset>
        </div>
      </details>
      <div ref={box} className={`st-stage st-stage--${device}`}>
        {/* the phone keeps its real 390 x 844 size inside and is scaled to fit; the outer box takes the scaled size */}
        <div className="st-device-box" style={device === 'phone' ? { width: 390 * scale, height: 844 * scale } : undefined}>
          <div className="st-device" style={device === 'phone' ? { width: 390, height: 844, transform: `scale(${scale})` } : undefined}>
            <iframe key={`${src}#${replay}`} ref={frame} title={w.preview} src={src} onLoad={send} />
          </div>
        </div>
      </div>
      <div className="st-preview-foot">
        <button type="button" className="st-btn st-btn--small" onClick={() => setReplay((n) => n + 1)}>
          {w.replay}
        </button>
        <a className="st-link" href={tabUrl} target="_blank" rel="noopener">
          {w.openTab}
        </a>
        {/* the template formats (L-39 design prototypes, B9): the same draft as a printable card, and with the 3D layer */}
        <a className="st-link" href={`${tabUrl}&format=card`} target="_blank" rel="noopener">
          {w.fmtCard}
        </a>
        <a className="st-link" href={`${tabUrl}&fx=3d`} target="_blank" rel="noopener">
          {w.fmt3d}
        </a>
      </div>
    </div>
  );
}

/** Every field of the event, in English or in Hindi (Hindi falls back to English while empty). */
function Fields({ ev, update, ui }: { ev: EventData; update: Update; ui: Lang }) {
  const w = useWords();
  // the main language's words are the event's own fields; every other language of the event is an override (B7)
  const main = ev.langs[0] ?? 'en';
  const [chosenL, setL] = useState<Lang>(main);
  const L = ev.langs.includes(chosenL) ? chosenL : main;
  const hi = ovOf(ev, L);
  const en = L === main;

  const person = (side: Side, key: 'name' | 'fullName' | 'parents') => ({
    value: en ? ev[side][key] : (hi[side]?.[key] as string | undefined) ?? '',
    placeholder: en ? undefined : ev[side][key],
    onChange: (v: string) =>
      update((d) => (en ? { ...d, [side]: { ...d[side], [key]: v } } : withOv(d, L, (o) => ({ ...o, [side]: { ...(o[side] ?? {}), [key]: v } })))),
  });
  const top = (key: 'families' | 'city') => ({
    value: en ? ev[key] : hi[key] ?? '',
    placeholder: en ? undefined : ev[key],
    onChange: (v: string) => update((d) => (en ? { ...d, [key]: v } : withOv(d, L, (o) => ({ ...o, [key]: v })))),
  });

  return (
    <div className="st-panel st-fields">
      <div className="st-writing" role="group" aria-label={w.writingIn}>
        <span>{w.writingIn}</span>
        <div className="st-seg">
          {ev.langs.map((l) => (
            <button key={l} type="button" aria-pressed={L === l} className="st-seg-btn" lang={l} onClick={() => setL(l)}>
              {LANG_INFO[l].endonym}
            </button>
          ))}
        </div>
      </div>
      {!en && <p className="st-note">{t(w.langHelp, { lang: LANG_INFO[L].endonym, main: LANG_INFO[main].endonym })}</p>}

      <Group title={w.gCouple} open>
        <div className="st-grid2">
          <Text label={w.groomName} {...person('groom', 'name')} max={40} />
          <Text label={w.brideName} {...person('bride', 'name')} max={40} />
          <Text label={w.groomFull} {...person('groom', 'fullName')} max={80} />
          <Text label={w.brideFull} {...person('bride', 'fullName')} max={80} />
          <Text label={w.groomParents} {...person('groom', 'parents')} max={120} />
          <Text label={w.brideParents} {...person('bride', 'parents')} max={120} />
        </div>
        {en && <Text label={w.initials} value={ev.initials} onChange={(v) => update((d) => ({ ...d, initials: v }))} max={6} />}
      </Group>

      <Group title={w.gWords}>
        <Text label={w.families} hint={w.familiesHint} multiline {...top('families')} max={160} wide />
        <Text label={w.city} {...top('city')} max={60} />
      </Group>

      <Group title={w.gFamilies} count={ev.familyMembers.groom.length + ev.familyMembers.bride.length}>
        {(['groom', 'bride'] as const).map((side) => (
          <FamilySide key={side} side={side} ev={ev} update={update} en={en} L={L} />
        ))}
      </Group>

      <Group title={w.gStory} count={ev.story.length}>
        <StoryList ev={ev} update={update} en={en} L={L} />
      </Group>

      <Group title={w.gFunctions} count={ev.events.length} open>
        <FunctionsList ev={ev} update={update} en={en} L={L} />
      </Group>

      <Group title={w.gVenues} count={ev.venues.length}>
        <VenuesList ev={ev} update={update} en={en} L={L} />
      </Group>

      <Group title={w.gPhotos} count={ev.gallery.length + (ev.groom.photo ? 1 : 0) + (ev.bride.photo ? 1 : 0)}>
        <Photos ev={ev} update={update} />
      </Group>

      {en && (
        <Group title={w.gShagun}>
          <Text
            label={w.upi}
            hint={w.upiHint}
            value={ev.shagun.upi}
            onChange={(v) => update((d) => ({ ...d, shagun: { ...d.shagun, upi: v.trim() } }))}
            error={ev.shagun.upi && !UPI_RE.test(ev.shagun.upi) ? w.upiBad : null}
            max={80}
          />
          <Text label={w.payee} hint={w.payeeHint} value={ev.shagun.payee} onChange={(v) => update((d) => ({ ...d, shagun: { ...d.shagun, payee: v } }))} max={80} />
        </Group>
      )}

      <Group title={w.gContacts} count={ev.contacts.length}>
        <ContactsList ev={ev} update={update} en={en} L={L} />
      </Group>

      <Group title={w.gSettings}>
        {en && (
          <>
            <Field label={w.rsvpBy} hint={w.rsvpByHint}>
              {(id, d) => <input id={id} aria-describedby={d} type="date" value={ev.rsvpBy} onChange={(e) => update((x) => ({ ...x, rsvpBy: e.target.value }))} />}
            </Field>
            <Field label={w.lifetime} hint={t(w.lifetimeHint, { h: inviteConfig.linkLifetimeHours })}>
              {(id, d) => (
                <input
                  id={id}
                  aria-describedby={d}
                  type="number"
                  min={0}
                  max={24 * 60}
                  inputMode="numeric"
                  value={ev.lifetimeHours ?? ''}
                  placeholder={String(inviteConfig.linkLifetimeHours)}
                  onChange={(e) => update((x) => ({ ...x, lifetimeHours: e.target.value === '' ? null : Math.max(0, Math.min(24 * 60, Math.round(Number(e.target.value)))) }))}
                />
              )}
            </Field>
            <fieldset className="st-fieldset st-checks">
              <legend>{w.invLangs}</legend>
              <p className="st-hint">{w.invLangsHint}</p>
              {LANGS.map((l) => {
                const on = ev.langs.includes(l);
                const isMain = l === main;
                return (
                  <label key={l} className="st-check">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={isMain}
                      onChange={(e) => update((x) => ({ ...x, langs: e.target.checked ? [...x.langs, l] : x.langs.filter((y) => y !== l) }))}
                    />
                    <span lang={l}>{LANG_INFO[l].endonym}</span>
                    {isMain && <span className="st-muted"> · {w.mainLang}</span>}
                    {LANG_INFO[l].review === 'native' && <span className="st-tag st-tag--sent"> {w.reviewPending}</span>}
                  </label>
                );
              })}
            </fieldset>
            <fieldset className="st-fieldset">
              <legend>{w.privacy}</legend>
              {(['links', 'public', 'passcode'] as const).map((pv) => (
                <label key={pv} className="st-radio">
                  <input type="radio" name="privacy" checked={ev.privacy === pv} onChange={() => update((x) => ({ ...x, privacy: pv }))} />
                  <span>{pv === 'links' ? w.privLinks : pv === 'public' ? w.privPublic : w.privPasscode}</span>
                </label>
              ))}
            </fieldset>
            {ev.privacy === 'passcode' && (
              <Text
                label={w.passcode}
                hint={w.passcodeHint}
                value={ev.passcode}
                onChange={(v) => update((x) => ({ ...x, passcode: v.replace(/[^A-Za-z0-9]/g, '') }))}
                error={ev.passcode && !PASS_RE.test(ev.passcode) ? w.vPasscode : null}
                max={12}
              />
            )}
            {Number.isFinite(linkClosesAt(ev, inviteConfig.linkLifetimeHours)) && (
              <p className="st-note">{t(w.linksClose, { date: new Date(linkClosesAt(ev, inviteConfig.linkLifetimeHours)).toLocaleString(locale(ui), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) })}</p>
            )}
          </>
        )}
        <Text
          label={w.thankYou}
          hint={w.thankYouHint}
          multiline
          wide
          value={en ? ev.thankYou : ovOf(ev, L).thankYou ?? ''}
          placeholder={en ? undefined : ev.thankYou}
          onChange={(v) => update((d) => (en ? { ...d, thankYou: v } : withOv(d, L, (o) => ({ ...o, thankYou: v }))))}
          max={400}
        />
      </Group>
    </div>
  );
}

function FamilySide({ side, ev, update, en, L }: { side: Side; ev: EventData; update: Update; en: boolean; L: Lang }) {
  const w = useWords();
  const list = ev.familyMembers[side];
  const over = ovOf(ev, L).familyMembers?.[side] ?? [];
  const set = (i: number, key: keyof FamilyMember, v: string) =>
    update((d) =>
      en
        ? { ...d, familyMembers: { ...d.familyMembers, [side]: d.familyMembers[side].map((m, k) => (k === i ? { ...m, [key]: v } : m)) } }
        : withOv(d, L, (o) => {
            const cur = [...(o.familyMembers?.[side] ?? [])];
            while (cur.length <= i) cur.push({});
            cur[i] = { ...cur[i], [key]: v };
            return { ...o, familyMembers: { ...(o.familyMembers ?? {}), [side]: cur } };
          }),
    );
  const remove = (i: number) =>
    update((d) => {
      const next = { ...d, familyMembers: { ...d.familyMembers, [side]: d.familyMembers[side].filter((_, k) => k !== i) } };
      // keep the Hindi words lined up with the English list
      return withOv(next, L, (o) => (o.familyMembers?.[side] ? { ...o, familyMembers: { ...o.familyMembers, [side]: o.familyMembers[side]!.filter((_, k) => k !== i) } } : o));
    });
  return (
    <div className="st-sub">
      <h3 className="st-h3">{side === 'groom' ? w.groomSide : w.brideSide}</h3>
      {list.map((m, i) => (
        <div key={i} className="st-row">
          <Text label={w.role} value={en ? m.role : over[i]?.role ?? ''} placeholder={en ? undefined : m.role} onChange={(v) => set(i, 'role', v)} max={40} />
          <Text label={w.names} value={en ? m.names : over[i]?.names ?? ''} placeholder={en ? undefined : m.names} onChange={(v) => set(i, 'names', v)} max={120} />
          {en && (
            <button type="button" className="st-btn st-btn--small st-btn--quiet st-row-x" onClick={() => remove(i)}>
              {w.remove}
            </button>
          )}
        </div>
      ))}
      {en && (
        <button
          type="button"
          className="st-btn st-btn--small"
          onClick={() => update((d) => ({ ...d, familyMembers: { ...d.familyMembers, [side]: [...d.familyMembers[side], { role: '', names: '' }] } }))}
        >
          {w.addMember}
        </button>
      )}
    </div>
  );
}

/** the love story's moments (L-38): when, a title, a few lines and a photo, in order */
function StoryList({ ev, update, en, L }: { ev: EventData; update: Update; en: boolean; L: Lang }) {
  const w = useWords();
  const over = ovOf(ev, L).story ?? {};
  const set = (id: string, patch: Partial<StoryItem>) =>
    update((d) =>
      en || 'photo' in patch
        ? { ...d, story: d.story.map((s) => (s.id === id ? { ...s, ...patch } : s)) }
        : withOv(d, L, (o) => ({ ...o, story: { ...(o.story ?? {}), [id]: { ...(o.story?.[id] ?? {}), ...patch } } })),
    );
  const move = (i: number, by: number) =>
    update((d) => {
      const s = [...d.story];
      const j = i + by;
      if (j < 0 || j >= s.length) return d;
      [s[i], s[j]] = [s[j]!, s[i]!];
      return { ...d, story: s };
    });
  const remove = (id: string) =>
    update((d) => {
      const next = { ...d, story: d.story.filter((s) => s.id !== id) };
      return withOv(next, L, (o) => {
        if (!o.story?.[id]) return o;
        const rest = { ...o.story };
        delete rest[id];
        return { ...o, story: rest };
      });
    });
  return (
    <div className="st-cards">
      <p className="st-hint">{w.storyHelp}</p>
      {ev.story.map((s, i) => (
        <div key={s.id} className="st-card">
          <div className="st-grid2">
            <Text label={w.storyWhen} value={en ? s.when : over[s.id]?.when ?? ''} placeholder={en ? undefined : s.when} onChange={(v) => set(s.id, { when: v })} max={40} />
            <Text label={w.storyTitle} value={en ? s.title : over[s.id]?.title ?? ''} placeholder={en ? undefined : s.title} onChange={(v) => set(s.id, { title: v })} max={60} />
          </div>
          <Text label={w.storyText} multiline wide value={en ? s.text : over[s.id]?.text ?? ''} placeholder={en ? undefined : s.text} onChange={(v) => set(s.id, { text: v })} max={280} />
          {en && (
            <div className="st-card-foot">
              <span className="st-btns st-btns--tight">
                {s.photo && <img className="st-thumb" src={s.photo} alt="" />}
                <label className="st-btn st-btn--small st-file">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      const u = f ? await shrinkPhoto(f) : null;
                      if (u) set(s.id, { photo: u });
                    }}
                  />
                  {w.storyPhoto}
                </label>
                {s.photo && (
                  <button type="button" className="st-btn st-btn--small st-btn--quiet" onClick={() => set(s.id, { photo: null })}>
                    {w.remove} {w.storyPhoto}
                  </button>
                )}
              </span>
              <span className="st-btns st-btns--tight">
                <button type="button" className="st-btn st-btn--tiny" disabled={i === 0} onClick={() => move(i, -1)} aria-label={w.moveUp}>
                  ↑
                </button>
                <button type="button" className="st-btn st-btn--tiny" disabled={i === ev.story.length - 1} onClick={() => move(i, 1)} aria-label={w.moveDown}>
                  ↓
                </button>
                <button type="button" className="st-btn st-btn--small st-btn--quiet" onClick={() => remove(s.id)}>
                  {w.remove}
                </button>
              </span>
            </div>
          )}
        </div>
      ))}
      {en && (
        <button type="button" className="st-btn st-btn--small" onClick={() => update((d) => ({ ...d, story: [...d.story, { id: newId('story'), when: '', title: '', text: '', photo: null }] }))}>
          {w.addStory}
        </button>
      )}
    </div>
  );
}

function FunctionsList({ ev, update, en, L }: { ev: EventData; update: Update; en: boolean; L: Lang }) {
  const w = useWords();
  const pack = PACKS[ev.template]!;
  const over = ovOf(ev, L).events ?? {};
  const setFn = (id: string, patch: Partial<EventItem>) =>
    update((d) =>
      en
        ? { ...d, events: d.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }
        : withOv(d, L, (o) => ({ ...o, events: { ...(o.events ?? {}), [id]: { ...(o.events?.[id] ?? {}), ...patch } } })),
    );
  const remove = (id: string) =>
    update((d) => {
      const events = d.events.filter((e) => e.id !== id);
      const next = { ...d, events, main: d.main === id ? events[0]?.id ?? '' : d.main };
      return withOv(next, L, (o) => {
        if (!o.events?.[id]) return o;
        const rest = { ...o.events };
        delete rest[id];
        return { ...o, events: rest };
      });
    });
  const add = () =>
    update((d) => {
      const main = d.events.find((e) => e.id === d.main);
      const fn: EventItem = { id: newId('fn'), art: pack.vignettes[0] ?? '', name: '', start: main?.start ?? '', venue: d.venues[0]?.id ?? '', dress: '' };
      return { ...d, events: [...d.events, fn], main: d.main || fn.id };
    });
  return (
    <div className="st-cards">
      {ev.events.map((e) => (
        <div key={e.id} className="st-card">
          <div className="st-grid2">
            <Text label={w.fnName} value={en ? e.name : over[e.id]?.name ?? ''} placeholder={en ? w.fnDefault : e.name} onChange={(v) => setFn(e.id, { name: v })} max={40} />
            <Text label={w.fnDress} value={en ? e.dress : over[e.id]?.dress ?? ''} placeholder={en ? undefined : e.dress} onChange={(v) => setFn(e.id, { dress: v })} max={60} />
            {en && (
              <>
                <Field label={w.fnWhen} error={e.start ? null : w.required}>
                  {(id, d) => <input id={id} aria-describedby={d} type="datetime-local" value={toLocalInput(e.start)} onChange={(x) => setFn(e.id, { start: fromLocalInput(x.target.value) })} />}
                </Field>
                <Field label={w.fnVenue} error={ev.venues.some((v) => v.id === e.venue) ? null : w.required}>
                  {(id, d) => (
                    <select id={id} aria-describedby={d} value={e.venue} onChange={(x) => setFn(e.id, { venue: x.target.value })}>
                      <option value="">{w.chooseVenue}</option>
                      {ev.venues.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name || w.venueDefault}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label={w.fnArt}>
                  {(id) => (
                    <select id={id} value={e.art} onChange={(x) => setFn(e.id, { art: x.target.value })}>
                      {pack.vignettes.map((a) => (
                        <option key={a} value={a}>
                          {w.artNames[a as keyof typeof w.artNames] ?? a}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </>
            )}
          </div>
          {en && (
            <div className="st-card-foot">
              <label className="st-radio">
                <input type="radio" name="main-fn" checked={ev.main === e.id} onChange={() => update((d) => ({ ...d, main: e.id }))} />
                <span>{w.fnMain}</span>
              </label>
              <button type="button" className="st-btn st-btn--small st-btn--quiet" onClick={() => remove(e.id)}>
                {w.remove}
              </button>
            </div>
          )}
        </div>
      ))}
      {en && (
        <button type="button" className="st-btn st-btn--small" onClick={add}>
          {w.addFn}
        </button>
      )}
    </div>
  );
}

function VenuesList({ ev, update, en, L }: { ev: EventData; update: Update; en: boolean; L: Lang }) {
  const w = useWords();
  const over = ovOf(ev, L).venues ?? {};
  const [blocked, setBlocked] = useState<string | null>(null);
  const setV = (id: string, key: 'name' | 'address' | 'map', v: string) =>
    update((d) =>
      en
        ? { ...d, venues: d.venues.map((x) => (x.id === id ? { ...x, [key]: v } : x)) }
        : withOv(d, L, (o) => ({ ...o, venues: { ...(o.venues ?? {}), [id]: { ...(o.venues?.[id] ?? {}), [key]: v } } })),
    );
  return (
    <div className="st-cards">
      {ev.venues.map((v) => (
        <div key={v.id} className="st-card">
          <Text label={w.venueName} value={en ? v.name : over[v.id]?.name ?? ''} placeholder={en ? w.venueDefault : v.name} onChange={(x) => setV(v.id, 'name', x)} max={60} />
          <Text label={w.venueAddr} value={en ? v.address : over[v.id]?.address ?? ''} placeholder={en ? undefined : v.address} onChange={(x) => setV(v.id, 'address', x)} max={120} />
          {en && (
            <Text
              label={w.venueMap}
              value={v.map}
              onChange={(x) => setV(v.id, 'map', x.trim())}
              error={v.map && !isMapLink(v.map, inviteConfig.mapHosts) ? w.mapNotAllowed : null}
              inputMode="url"
              max={400}
            />
          )}
          {en && (
            <div className="st-card-foot">
              {blocked === v.id && <p className="st-error">{w.venueInUse}</p>}
              <button
                type="button"
                className="st-btn st-btn--small st-btn--quiet"
                onClick={() => {
                  if (ev.events.some((e) => e.venue === v.id)) setBlocked(v.id);
                  else update((d) => ({ ...d, venues: d.venues.filter((x) => x.id !== v.id) }));
                }}
              >
                {w.remove}
              </button>
            </div>
          )}
        </div>
      ))}
      {en && (
        <button type="button" className="st-btn st-btn--small" onClick={() => update((d) => ({ ...d, venues: [...d.venues, { id: newId('venue'), name: '', address: '', map: '' }] }))}>
          {w.addVenue}
        </button>
      )}
    </div>
  );
}

/** the couple's photos and the gallery (made smaller on this device, `shrinkPhoto`) */
function Photos({ ev, update }: { ev: EventData; update: Update }) {
  const w = useWords();
  const [error, setError] = useState<string | null>(null);
  const max = config.photo.galleryMax;
  const pick = async (e: ChangeEvent<HTMLInputElement>, put: (urls: string[]) => void, limit: number) => {
    const files = Array.from(e.target.files ?? []).slice(0, limit);
    e.target.value = '';
    const urls: string[] = [];
    for (const f of files) {
      const u = await shrinkPhoto(f);
      if (!u) {
        setError(w.photoFailed);
        continue;
      }
      urls.push(u);
    }
    if (urls.length) {
      setError(null);
      put(urls);
    }
  };
  const slot = (side: Side, label: string) => (
    <div className="st-photo">
      <span className="st-photo-label">{label}</span>
      {ev[side].photo ? <img src={ev[side].photo!} alt="" /> : <span className="st-photo-empty" aria-hidden="true" />}
      <label className="st-btn st-btn--small st-file">
        <input type="file" accept="image/*" onChange={(e) => void pick(e, ([u]) => update((d) => ({ ...d, [side]: { ...d[side], photo: u ?? null } })), 1)} />
        {w.addPhoto}
      </label>
      {ev[side].photo && (
        <button type="button" className="st-btn st-btn--small st-btn--quiet" onClick={() => update((d) => ({ ...d, [side]: { ...d[side], photo: null } }))}>
          {w.remove}
        </button>
      )}
    </div>
  );
  const move = (i: number, by: number) =>
    update((d) => {
      const g = [...d.gallery];
      const j = i + by;
      if (j < 0 || j >= g.length) return d;
      [g[i], g[j]] = [g[j]!, g[i]!];
      return { ...d, gallery: g };
    });
  return (
    <div>
      <p className="st-hint">{t(w.photoHint, { px: config.photo.maxPx })}</p>
      <div className="st-photos2">
        {slot('groom', w.photoGroom)}
        {slot('bride', w.photoBride)}
      </div>
      <h3 className="st-h3">{w.gallery}</h3>
      <ul className="st-gallery">
        {ev.gallery.map((u, i) => (
          <li key={i}>
            {u ? <img src={u} alt="" /> : <span className="st-photo-empty" aria-hidden="true" />}
            <div className="st-gallery-ctl">
              <button type="button" className="st-btn st-btn--tiny" onClick={() => move(i, -1)} disabled={i === 0} aria-label={w.moveLeft}>
                ←
              </button>
              <button type="button" className="st-btn st-btn--tiny" onClick={() => move(i, 1)} disabled={i === ev.gallery.length - 1} aria-label={w.moveRight}>
                →
              </button>
              <button type="button" className="st-btn st-btn--tiny" onClick={() => update((d) => ({ ...d, gallery: d.gallery.filter((_, k) => k !== i) }))}>
                {w.remove}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {ev.gallery.length < max ? (
        <label className="st-btn st-btn--small st-file">
          <input type="file" accept="image/*" multiple onChange={(e) => void pick(e, (urls) => update((d) => ({ ...d, gallery: [...d.gallery, ...urls].slice(0, max) })), max - ev.gallery.length)} />
          {w.addPhotos}
        </label>
      ) : (
        <p className="st-hint">{t(w.photosFull, { n: max })}</p>
      )}
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function ContactsList({ ev, update, en, L }: { ev: EventData; update: Update; en: boolean; L: Lang }) {
  const w = useWords();
  const over = ovOf(ev, L).contacts ?? {};
  const bad = useMemo(() => new Set(ev.contacts.filter((c) => normalisePhone(c.phone) === null).map((c) => c.id)), [ev.contacts]);
  const setC = (id: string, key: 'name' | 'role' | 'phone', v: string) =>
    update((d) =>
      en || key === 'phone'
        ? { ...d, contacts: d.contacts.map((c) => (c.id === id ? { ...c, [key]: v } : c)) }
        : withOv(d, L, (o) => ({ ...o, contacts: { ...(o.contacts ?? {}), [id]: { ...(o.contacts?.[id] ?? {}), [key]: v } } })),
    );
  return (
    <div className="st-cards">
      {ev.contacts.map((c) => (
        <div key={c.id} className="st-card">
          <div className="st-grid2">
            <Text label={w.contactName} value={en ? c.name : over[c.id]?.name ?? ''} placeholder={en ? undefined : c.name} onChange={(v) => setC(c.id, 'name', v)} max={60} />
            <Text label={w.contactRole} value={en ? c.role : over[c.id]?.role ?? ''} placeholder={en ? undefined : c.role} onChange={(v) => setC(c.id, 'role', v)} max={60} />
            {en && (
              <Text
                label={w.contactPhone}
                value={c.phone}
                inputMode="tel"
                onChange={(v) => setC(c.id, 'phone', v)}
                onBlur={() => {
                  const p = normalisePhone(c.phone);
                  if (p) setC(c.id, 'phone', p);
                }}
                error={bad.has(c.id) ? w.phoneBad : null}
                max={20}
              />
            )}
          </div>
          {en && (
            <div className="st-card-foot">
              <button type="button" className="st-btn st-btn--small st-btn--quiet" onClick={() => update((d) => ({ ...d, contacts: d.contacts.filter((x) => x.id !== c.id) }))}>
                {w.remove}
              </button>
            </div>
          )}
        </div>
      ))}
      {en && (
        <button type="button" className="st-btn st-btn--small" onClick={() => update((d) => ({ ...d, contacts: [...d.contacts, { id: newId('contact'), name: '', role: '', phone: '' }] }))}>
          {w.addContact}
        </button>
      )}
    </div>
  );
}
