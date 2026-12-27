import { ACTION_STYLES, type ActionStyle } from "./schema.ts";

/** The look a button has: the owner's choice (`style` on the action), else the look the block gives it. Every block that draws an action reads it here. */
export function actionLook(action: { style?: ActionStyle } | undefined, fallback: ActionStyle): ActionStyle {
  return action?.style !== undefined && ACTION_STYLES.includes(action.style) ? action.style : fallback;
}

/**
 * The look a button in a section's row has when the page says nothing: the section's first button is the filled Button, any
 * after it the Text link. `before` counts the section's buttons ahead of it, its own button included.
 */
export function rowLook(before: number): ActionStyle {
  return before === 0 ? "button" : "link";
}
