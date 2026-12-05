import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { navigate, routeHash, type Route } from "../state/route";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: Route;
  /** Swap the current screen instead of stacking a new one (tabs). */
  replace?: boolean;
};

/** A real link (it can be opened in a new tab) that moves between screens without a reload. */
export function Link({ to, replace = false, onClick, children, ...rest }: Props) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    const plainClick =
      event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    if (event.defaultPrevented || !plainClick) return;
    event.preventDefault();
    navigate(to, { replace });
  };

  return (
    <a {...rest} href={routeHash(to)} onClick={handleClick}>
      {children}
    </a>
  );
}
