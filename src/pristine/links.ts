// Which of an owner's links may be asked whether they answer (build 12, "Pristine by construction"). No imports, so the Worker,
// the demo bundle (window.HLPristine) and the tests run one copy.

/** Names that only mean something inside a private network. */
const PRIVATE_NAME = /(^|\.)(localhost|local|localdomain|internal|lan|home\.arpa)$/;
/** The URL parser turns every way of writing an IPv4 address into this one; an IPv6 address keeps its square brackets. */
const IP_ADDRESS = /^\d+\.\d+\.\d+\.\d+$|^\[/;

/** True only for an https:// address on a public DNS name: no IP address, no localhost, no port, no user name, a dot in the host. */
export function checkable(href: string): boolean {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port !== "" || url.username !== "" || url.password !== "") return false;
  const host = url.hostname.replace(/\.$/, "");
  return host.includes(".") && !IP_ADDRESS.test(host) && !PRIVATE_NAME.test(host);
}
