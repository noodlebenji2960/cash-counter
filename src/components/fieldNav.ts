import type { KeyboardEvent } from "react";

/**
 * Enter (the keypad's "next") moves down a column of fields, the way a count goes: all the
 * quantities, one under the other. On the last field it puts the keyboard away.
 *
 * A field says which column it is in with `data-column`; the columns end at the nearest
 * element marked `data-columns`.
 */
export function enterMovesDown(event: KeyboardEvent<HTMLInputElement>): void {
  if (event.key !== "Enter") return;
  event.preventDefault();

  const field = event.currentTarget;
  const column = field
    .closest("[data-columns]")
    ?.querySelectorAll<HTMLInputElement>(
      `input[data-column="${field.dataset.column}"]:not(:disabled)`,
    );
  const fields = [...(column ?? [])];
  const next = fields[fields.indexOf(field) + 1];
  if (next) next.focus();
  else field.blur();
}
