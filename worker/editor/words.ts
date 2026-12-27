/** The agency's name as the owner reads it in tool answers and emails. One place, so a rename is one edit. */
export const AGENCY_NAME = "Huston Logic";

/** A published change was stopped before it went live (build 13, 4.4): what the owner reads in Edit mode and on the owner page. */
export const STOPPED_TOLD = `Saved. It isn't live yet. Something on our side stopped it, ${AGENCY_NAME} has been told, and you don't need to do anything.`;
/** The same when no email could be sent: nothing is said about who was told. */
export const STOPPED_UNTOLD = "Saved. It isn't live yet. Something on our side stopped it.";
/** Someone else closed the change, so it can never go live; its changes are back in the draft. */
export const TAKEN_BACK = `${AGENCY_NAME} took your last change back before it went live. It is in your changes again: publish when you like.`;
/** The same when its changes are not in this owner's draft: published from chat or the owner page, by another owner, or not kept. */
export const TAKEN_BACK_NEUTRAL = `${AGENCY_NAME} took your last change back before it went live.`;
/** Publish was pressed on a review made before the last change was closed: its changes come back first. */
export const LOOK_AGAIN = "Your last change was taken back before it went live. Look at your changes again, then tap Publish.";
/** The owner took their own change back before it was live. */
export const TAKEN_BACK_OWN = "Your last change never went live. It is in your changes again: publish when you like.";
/** Adding, moving, removing and a second publish, while a change is stopped. */
export const WAITING_LINE = "Your last change isn't live yet. You can change words and photos now; adding and moving wait until it is.";
