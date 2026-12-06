import { useState, type ChangeEvent } from 'react';
import config from '../config.json';
import { fill, type Invitation, type Memory } from '../model';
import { shrinkPhoto } from '../photo';
import { KEYS, readJSON, writeJSON } from '../storage';

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * The guests' own photos of the celebration (FR-SOC-01 to 07): a guest adds a few (if the hosts allow it), everyone
 * with an invitation sees them, likes them (one like each, the likers' names shown) and can report one (hidden until
 * the staff checks it); a guest can delete their own. No download button. In the prototype they are kept in this
 * browser; the product stores, scans and serves them from the server.
 */
export function Memories({ inv }: { inv: Invitation }) {
  const w = inv.words;
  const C = config.memories;
  const key = KEYS.memories(inv.eventId);
  const me = inv.guest.token;
  const preview = inv.source === 'preview';
  // the shared link has no guest of its own: it shows the photos without adding or liking (FR-SOC-02, FR-SOC-03)
  const viewOnly = inv.source === 'public';
  const [list, setList] = useState<Memory[]>(() => readJSON<Memory[]>(key, []));
  const [msg, setMsg] = useState<string | null>(null);
  const save = (next: Memory[]) => {
    if (!preview && !writeJSON(key, next)) {
      setMsg(w.memoriesStorage);
      return false;
    }
    setList(next);
    return true;
  };
  const mine = list.filter((m) => m.token === me).length;
  const add = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, Math.max(0, C.perGuest - mine));
    e.target.value = '';
    const added: Memory[] = [];
    for (const f of files) {
      const data = await shrinkPhoto(f, C.maxPx, C.quality);
      if (!data) {
        setMsg(w.memoriesFailed);
        continue;
      }
      added.push({ id: newId(), token: me, name: inv.guest.name, data, at: Date.now(), likes: [], reported: false });
    }
    if (added.length && save([...readJSON<Memory[]>(key, []), ...added])) setMsg(null);
  };
  const like = (m: Memory) => {
    const has = m.likes.some((l) => l.token === me);
    const likes = has ? m.likes.filter((l) => l.token !== me) : [...m.likes, { token: me, name: inv.guest.name }];
    save(readJSON<Memory[]>(key, list).map((x) => (x.id === m.id ? { ...x, likes } : x)));
  };
  const report = (m: Memory) => save(readJSON<Memory[]>(key, list).map((x) => (x.id === m.id ? { ...x, reported: true } : x)));
  const remove = (m: Memory) => save(readJSON<Memory[]>(key, list).filter((x) => x.id !== m.id));
  const shown = list.filter((m) => !m.reported || m.token === me);

  return (
    <section className="ic-sec ic-memories" aria-labelledby="ic-memories-t">
      <h2 id="ic-memories-t" className="ic-script ic-h2" data-rv="">
        {w.memories}
      </h2>
      <p className="ic-sub" data-rv="">
        {w.memoriesHelp}
      </p>
      {inv.guestUploads &&
        !viewOnly &&
        (mine < C.perGuest ? (
          <label className="ic-btn ic-btn--solid ic-file" data-rv="">
            <input type="file" accept="image/*" multiple onChange={(e) => void add(e)} />
            {w.addMemory}
          </label>
        ) : (
          <p className="ic-sub">{fill(w.memoriesFull, { n: C.perGuest })}</p>
        ))}
      <p className="ic-memories-note">{w.memoriesScan}</p>
      {msg && (
        <p className="ic-form-err" role="alert">
          {msg}
        </p>
      )}
      {shown.length === 0 ? (
        <p className="ic-sub">{w.memoriesEmpty}</p>
      ) : (
        <ul className="ic-memories-list">
          {shown.map((m) => {
            const liked = m.likes.some((l) => l.token === me);
            return (
              <li key={m.id} className="ic-memory">
                {m.reported ? (
                  <p className="ic-memory-hidden">{w.reportedPhoto}</p>
                ) : (
                  <img src={m.data} alt="" loading="lazy" draggable={false} onContextMenu={(e) => e.preventDefault()} />
                )}
                <p className="ic-memory-by">{fill(w.photoBy, { name: m.name })}</p>
                {m.likes.length > 0 && <p className="ic-memory-likes">{fill(w.likedBy, { names: m.likes.map((l) => l.name).join(', ') })}</p>}
                <div className="ic-memory-ctl">
                  {!m.reported && !viewOnly && (
                    <button type="button" className={`ic-mini${liked ? ' is-on' : ''}`} aria-pressed={liked} onClick={() => like(m)}>
                      {liked ? `♥ ${w.unlike}` : `♡ ${w.like}`}
                    </button>
                  )}
                  {m.token === me ? (
                    <button type="button" className="ic-mini" onClick={() => remove(m)}>
                      {w.deleteMine}
                    </button>
                  ) : (
                    !m.reported && (
                      <button type="button" className="ic-mini" onClick={() => report(m)}>
                        {w.reportPhoto}
                      </button>
                    )
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
