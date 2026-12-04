import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { hrefFor, navigate, type Route } from './router';

type AppLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  readonly to: Route;
};

/** A real link (works without JS, opens in new tabs) that navigates in-app on plain clicks. */
export function AppLink({ to, onClick, ...props }: AppLinkProps) {
  const href = hrefFor(to);
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    const plainClick =
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey;
    if (event.defaultPrevented || !plainClick) return;
    event.preventDefault();
    navigate(href);
  };
  return <a href={href} onClick={handleClick} {...props} />;
}
