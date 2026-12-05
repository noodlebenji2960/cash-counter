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
