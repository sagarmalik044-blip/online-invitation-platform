import { useId, useRef, useState, type FormEvent } from 'react';
import { config, fill } from '../../app/i18n';
import { Arrow } from '../../components/Arrow';
import { Band, Hero, Page, useBodySurface } from './Shell';
import { useSiteWords } from './words';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Field {
  name: string;
  label: string;
  kind?: 'text' | 'email' | 'textarea' | 'select';
  required?: boolean;
  autoComplete?: string;
  max?: number;
  options?: [string, string][];
}

/**
 * A form screen (E05: form UI only, no data sent). Checked on submit: an empty required field or a malformed email
 * gets its message under the field (aria-invalid, aria-describedby) and focus moves to the first one; a valid form
 * shows a status line saying nothing was sent and clears its fields. In the product the form reaches the team.
 */
function EnquiryForm({ fields, send }: { fields: Field[]; send: string }) {
  const w = useSiteWords().common;
  const uid = useId();
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const id = (n: string) => `${uid}-${n}`;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next: Record<string, string> = {};
    for (const f of fields) {
      const v = String(data.get(f.name) ?? '').trim();
      if (f.required && !v) next[f.name] = w.required;
      else if (f.kind === 'email' && v && !EMAIL.test(v)) next[f.name] = w.emailBad;
    }
    setErrors(next);
    const first = fields.find((f) => next[f.name]);
    if (first) {
      setSent(false);
      form.current?.querySelector<HTMLElement>(`[name="${first.name}"]`)?.focus();
      return;
    }
    // nothing leaves the page: this prototype has no server (E05)
    e.currentTarget.reset();
    setSent(true);
  };

  return (
    <form ref={form} className="sp-form" noValidate onSubmit={submit}>
      {fields.map((f) => {
        const err = errors[f.name];
        const common = {
          id: id(f.name),
          name: f.name,
          className: 'cz-input',
          'aria-invalid': err ? true : undefined,
          'aria-describedby': err ? id(`${f.name}-err`) : undefined,
          'aria-required': f.required || undefined,
          onInput: () => {
            if (err) setErrors((x) => ({ ...x, [f.name]: '' }));
            if (sent) setSent(false);
          },
        };
        return (
          <div key={f.name} className={`sp-field${err ? ' is-bad' : ''}`}>
            {/* the words and the field are one label, so the whole of it is the tap target (C03), as on Home */}
            <label className="sp-field-l">
              <span className="cz-label">{f.label}</span>
              {f.kind === 'textarea' ? (
                <textarea {...common} rows={4} maxLength={f.max ?? 2000} />
              ) : f.kind === 'select' ? (
                <select {...common} defaultValue={f.options?.[0]?.[0]}>
                  {f.options?.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : (
                <input {...common} type={f.kind === 'email' ? 'email' : 'text'} autoComplete={f.autoComplete ?? 'off'} maxLength={f.max ?? 120} />
              )}
            </label>
            {err && (
              <p id={id(`${f.name}-err`)} className="sp-err">
                {err}
              </p>
            )}
          </div>
        );
      })}
      <div className="sp-form-foot">
        <button type="submit" className="pill pill-gold pill-lg">
          <span>{send}</span>
          <Arrow size={15} />
        </button>
        <p className="sp-proto">{w.protoForm}</p>
      </div>
      <p className="sp-sent" role="status">
        {sent ? w.sent : ''}
      </p>
    </form>
  );
}

/** Contact (E05): a message to the team, by topic; beside it the support address and the grievance officer (admin). */
export function Contact() {
  const w = useSiteWords().contact;
  const body = useBodySurface('contactPage');
  const fields: Field[] = [
    { name: 'name', label: w.name, required: true, autoComplete: 'name', max: 80 },
    { name: 'email', label: w.email, kind: 'email', required: true, autoComplete: 'email', max: 120 },
    { name: 'topic', label: w.topic, kind: 'select', options: Object.entries(w.topics) },
    { name: 'message', label: w.message, kind: 'textarea', required: true },
  ];
  return (
    <Page>
      <Hero role="contactPage" eyebrow={w.eyebrow} title={w.title} lead={w.lead} />
      <Band id="write" surface={body}>
        <div className="sp-form-grid">
          <div data-rv="fade">
            <EnquiryForm fields={fields} send={w.send} />
          </div>
          <aside className="sp-aside" data-rv="fade">
            <h2 className="sp-h3">{w.supportTitle}</h2>
            <p>
              <a className="u-link" href={`mailto:${config.contact.supportEmail}`}>
                {config.contact.supportEmail}
              </a>
            </p>
            <p className="sp-muted">{w.grievance}</p>
          </aside>
        </div>
      </Band>
    </Page>
  );
}

/**
 * Partners (WIREFRAMES §20; owner decisions OD-11, L-12, L-14): anyone signs up on the partners' portal and gets a
 * code, a link and a QR at once, with no approval wait and no documents until the first payout. So the page leads
 * to the portal's sign-up and login (config `partnersPortal`; in the product `partners.invitationhub.site`); it has
 * no enquiry form.
 */
export function Partners() {
  const w = useSiteWords().partners;
  const body = useBodySurface('partnersPage');
  const P = config.partnersPortal;
  return (
    <Page>
      <Hero role="partnersPage" eyebrow={w.eyebrow} title={w.title} lead={w.lead}>
        <ul className="sp-ticks sp-ticks--hero">
          {w.points.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      </Hero>
      <Band id="join" surface={body}>
        <div className="sp-join" data-rv="items">
          <div className="sp-card sp-join-card">
            <h2 className="sp-h3">{w.signupTitle}</h2>
            <p>{w.signupNote}</p>
            <a className="pill pill-gold pill-lg sp-join-cta" href={P.signupUrl}>
              <span>{w.signup}</span>
              <Arrow size={15} />
            </a>
          </div>
          <div className="sp-card sp-join-card">
            <h2 className="sp-h3">{w.loginTitle}</h2>
            <p>{fill(w.portalAt, { host: P.productHost })}</p>
            <a className="pill pill-ghost pill-lg sp-join-login" href={P.loginUrl}>
              <span>{w.login}</span>
              <Arrow size={15} />
            </a>
          </div>
        </div>
        <p className="sp-muted sp-join-rules" data-rv="fade">
          {w.rules}
        </p>
      </Band>
    </Page>
  );
}
