import type { ComponentPropsWithRef, FocusEvent, MouseEvent, PointerEvent } from 'react';
import { useTransition } from './RouteTransition';
import { barePath, langFromPath, loadLang } from '../app/i18n';
import { chunkFor } from '../pages/chunks';

/**
 * A real <a href> (crawlable, middle-click works) that runs the route wipe on plain clicks. A link to a page or a
 * language that loads on demand (the templates pages, the site's further pages, a language other than the default)
 * fetches it when the pointer comes over it or it takes focus.
 */
export function TLink({ to, onClick, onPointerEnter, onFocus, ...rest }: ComponentPropsWithRef<'a'> & { to: string }) {
  const { go } = useTransition();
  const warm = () => {
    const path = to.split(/[?#]/)[0] ?? to;
    void chunkFor(barePath(path));
    void loadLang(langFromPath(path));
  };
  return (
    <a
      href={to}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        go(to);
      }}
      onPointerEnter={(e: PointerEvent<HTMLAnchorElement>) => {
        onPointerEnter?.(e);
        warm();
      }}
      onFocus={(e: FocusEvent<HTMLAnchorElement>) => {
        onFocus?.(e);
        warm();
      }}
      {...rest}
    />
  );
}
