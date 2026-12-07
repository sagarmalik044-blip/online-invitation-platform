import { useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useLang } from '../../app/i18n';
import { recordClick } from '../../portal/attribution';

/** a path of this site only: one leading slash, no scheme, no second slash or backslash that would leave the site */
const sitePath = (p: string | null) => (p && /^\/(?![/\\])[^\s]*$/.test(p) ? p : '/');

/**
 * A partner's link (FRONTEND_ARCHITECTURE §2.1, `/r/[code]`; FR-INF-05): records the click and the visitor's last
 * touch (BR-21), then opens the page the link points to (`?to=`, a page of this site; else the homepage) in place of
 * this address, as the product's server answers with a redirect. Shows nothing itself.
 */
export function Referral() {
  const { code } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const { to } = useLang();
  useEffect(() => {
    if (code) recordClick(code);
    navigate(to(sitePath(new URLSearchParams(search).get('to'))), { replace: true });
    // once, on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
