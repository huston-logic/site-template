// An address as an owner types it (build 12): "instagram.com/name" works. Only the start is tidied; whether it is an address on the
// right site stays the check's job (business-facts.ts). Import-free, so the Worker, the editor and the demo run one copy.

/** A file's name alone ("menu.pdf") reads like a host, and is none. */
const FILE_NAME = /^[^/?#]+\.(?:pdf|html?|php|jpe?g|png|gif|webp|svg|heic|docx?|xlsx?|pptx?|txt|csv)$/i;
/** Never part of an address a person types. */
const CONTROL = /[\u0000-\u001f\u007f]/;

/** Adds https:// to something that reads as an address, and turns http:// into it. Anything else comes back as typed, trimmed. */
export function tidyAddress(typed: string): string {
  const value = typed.trim();
  // A phone's keyboard capitalises the first letter, so the scheme is read in any case.
  const web = /^https?:\/\//i.exec(value);
  if (web) return `https://${value.slice(web[0].length)}`;
  // Another scheme, a space or a control character, an email address, a file's name, or a page or a part of this site: not one to guess at.
  if (CONTROL.test(value) || FILE_NAME.test(value) || /^[/?#]/.test(value) || /^[a-z][a-z0-9+.-]*:/i.test(value) || /\s/.test(value) || value === "") return value;
  try {
    const url = new URL(`https://${value}`);
    return url.hostname.includes(".") && url.username === "" ? `https://${value}` : value;
  } catch {
    return value;
  }
}

/** The list of social links with each address tidied. */
export function tidySocial(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((entry: unknown) =>
    typeof entry === "object" && entry !== null && typeof (entry as { url?: unknown }).url === "string" ? { ...entry, url: tidyAddress((entry as { url: string }).url) } : entry,
  );
}
