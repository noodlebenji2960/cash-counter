import { useEffect, type RefObject } from "react";

/**
 * A row that scrolls sideways fades out at an edge where more of it is hidden, so it is plain
 * that there is more to see. Marks the row with data-more-before and data-more-after, which
 * the "fade-row" style in base.css turns into the fades.
 */
export function useScrollFade(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const update = () => {
      const end = row.scrollWidth - row.clientWidth;
      row.toggleAttribute("data-more-before", row.scrollLeft > 1);
      row.toggleAttribute("data-more-after", row.scrollLeft < end - 1);
    };
    update();
    row.addEventListener("scroll", update, { passive: true });
    // The names change size as the fonts load, the language changes or the screen turns.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(row);
    for (const child of row.children) observer?.observe(child);
    return () => {
      row.removeEventListener("scroll", update);
      observer?.disconnect();
    };
  }, [ref]);
}
