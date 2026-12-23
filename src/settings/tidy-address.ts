// An address as an owner types it (build 12): "instagram.com/name" works. Only the start is tidied; whether it is an address on the
// right site stays the check's job (business-facts.ts). Import-free, so the Worker, the editor and the demo run one copy.

/** Adds https:// to something that reads as an address, and turns http:// into it. Anything else comes back as typed, trimmed. */
export function tidyAddress(typed: string): string {
  const value = typed.trim();
  const http = /^http:\/\//i.exec(value);
  if (http) return `https://${value.slice(http[0].length)}`;
  // Another scheme, a space, an email address, or a page or a part of this site: not one to guess at.
  if (/^[/?#]/.test(value) || /^[a-z][a-z0-9+.-]*:/i.test(value) || /\s/.test(value) || value === "") return value;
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
