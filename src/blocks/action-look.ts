import { ACTION_STYLES, type ActionStyle } from "./schema.ts";

/** The look a button has: the owner's choice (`style` on the action), else the look the block gives it. Every block that draws an action reads it here. */
export function actionLook(action: { style?: ActionStyle } | undefined, fallback: ActionStyle): ActionStyle {
  return action?.style !== undefined && ACTION_STYLES.includes(action.style) ? action.style : fallback;
}
