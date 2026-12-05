/**
 * Whether things may move. False when the user has asked their device for less motion, and
 * when the environment cannot say (tests), so nothing ever waits on an animation there.
 * The stylesheets switch their own animations off for the same setting (base.css).
 */
export function motionAllowed(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * A duration from tokens.css in milliseconds ("--dur-exit" → 180), for the few scripts that
 * have to wait for an animation. 0 where no stylesheet is loaded.
 */
export function duration(token: string): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const amount = parseFloat(value);
  if (!Number.isFinite(amount)) return 0;
  // A build may rewrite 180ms as .18s.
  return value.endsWith("ms") ? amount : amount * 1000;
}
