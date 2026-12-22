import Link from "next/link";
import { siteConfig as config } from "../../../site.config";
import { ArrowLabel } from "@/components/hl/Arrow";
import { Container } from "@/components/hl/Container";
import { HlLink } from "@/components/hl/HlLink";
import { Text } from "@/components/ui/Text";
import { chrome } from "@/content/chrome";
import { siteConfig } from "@/content/site";
import { BUSINESS_KEY } from "@/edit-mode/doc-keys";
import { docMark, field } from "@/edit-mode/markers";
import { contactLines, socialLinks } from "@/lib/chrome-view";
import { getMenu } from "@/lib/pages";
import { signInLinkFor } from "@/lib/sign-in-link";
import { getBusiness } from "@/lib/settings";
import { Logo } from "./Logo";
import type { OwnFrame } from "./own-frame";

const linkClass = "inline-flex min-h-11 items-center font-ui text-[16px] font-medium text-ink";

/** Site footer (docs/STYLE-GUIDE.md §7.26, Rev 7.1 B10): fades in from the page, no hard edge. */
export function Footer({ own }: { own?: OwnFrame }) {
  const footerLinks = own?.menu ?? getMenu("footer");
  const legalLinks = own ? [] : getMenu("legal");
  const business = own?.business ?? getBusiness();
  const { phone, email } = contactLines(business);
  const socials = socialLinks(business);
  const grid = (
    <div className="grid gap-12 md:grid-cols-[1.3fr_1fr_1fr]">
      <div>
        <Logo size="footer" own={own} />
        <p className="mt-5 max-w-sm font-voice text-[22px] italic leading-snug">
          <Text>{own?.tagline ?? siteConfig.tagline}</Text>
        </p>
        <p className="mt-3 max-w-sm text-[15px]">
          <Text>{own?.brandLine ?? siteConfig.footerBrandLine}</Text>
        </p>
      </div>

      <nav aria-label={chrome.footerNavLabel}>
        <ul>
          {footerLinks.map((item) => (
            <li key={item.label}>
              <HlLink href={item.href} className={linkClass}>
                <ArrowLabel>{item.label}</ArrowLabel>
              </HlLink>
            </li>
          ))}
        </ul>
      </nav>

      <ul {...docMark(BUSINESS_KEY)}>
        {phone ? (
          <li>
            {phone.href ? (
              <HlLink href={phone.href} className={linkClass}>
                <ArrowLabel mark={field("/phone")}>{phone.text}</ArrowLabel>
              </HlLink>
            ) : (
              <span className={linkClass} {...field("/phone")}>
                <Text>{phone.text}</Text>
              </span>
            )}
          </li>
        ) : null}
        {email ? (
          <li>
            {email.href ? (
              <HlLink href={email.href} className={linkClass}>
                <ArrowLabel mark={field("/email")}>{email.text}</ArrowLabel>
              </HlLink>
            ) : (
              <span className={linkClass} {...field("/email")}>
                <Text>{email.text}</Text>
              </span>
            )}
          </li>
        ) : null}
        {socials.map((social) => (
          <li key={social.url}>
            <HlLink href={social.url} className={linkClass}>
              <ArrowLabel>{social.label}</ArrowLabel>
            </HlLink>
          </li>
        ))}
      </ul>
    </div>
  );
  const legal = (
    <p className="mt-12 text-small text-ink-2">
      {legalLinks.map((link) => (
        <span key={link.href}>
          <Link href={link.href} className="inline-flex min-h-11 items-center underline underline-offset-4">
            {link.label}
          </Link>{" "}
          ·{" "}
        </span>
      ))}
      &copy; {siteConfig.copyrightYear} <Text>{business.name}</Text>
    </p>
  );
  const signIn = signInLinkFor(config, process.env);

  // The link is a separate branch, not a `null` child, so a build with it off renders exactly the tree it always did.
  if (signIn) {
    return (
      <footer className="hl-footer relative overflow-hidden pb-12 pt-24">
        <Container className="relative">
          {grid}
          {legal}
          <p className="text-small text-ink-2">
            {/* A plain anchor: /owner is the Worker's page, not a route of this app, so a client-side navigation would miss. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/owner" className="inline-flex min-h-11 items-center underline underline-offset-4">
              {chrome.signInLink}
            </a>
          </p>
        </Container>
      </footer>
    );
  }

  return (
    <footer className="hl-footer relative overflow-hidden pb-12 pt-24">
      <Container className="relative">
        {grid}
        {legal}
      </Container>
    </footer>
  );
}
