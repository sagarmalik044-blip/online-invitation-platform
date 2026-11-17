import type { ComponentPropsWithRef, MouseEvent } from 'react';
import { useTransition } from './RouteTransition';

/** A real <a href> (crawlable, middle-click works) that runs the route wipe on plain clicks. */
export function TLink({ to, onClick, ...rest }: ComponentPropsWithRef<'a'> & { to: string }) {
  const { go } = useTransition();
  return (
    <a
      href={to}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        go(to);
      }}
      {...rest}
    />
  );
}
