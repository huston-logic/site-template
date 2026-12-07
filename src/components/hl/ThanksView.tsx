import { Button } from "@/components/hl/Button";
import { Container } from "@/components/hl/Container";
import { PageHero } from "@/components/hl/PageHero";
import { TextLink } from "@/components/hl/TextLink";
import { ThanksText } from "@/components/hl/ThanksText";
import { bookCallHref } from "@/components/ui/BookCallButton";
import { thanks } from "@/content/contact";

/** Thanks (docs/website-plan.md B7b), shown at `<contact.pagePath>/thanks`. The heading and intro read the contact form's sessionStorage hand-off. The "Or read:" article line waits for the first published article. */
export function ThanksView() {
  return (
    <div className="relative overflow-x-clip">
      <PageHero title={<ThanksText part="heading" />} intro={<ThanksText part="body" />}>
        <Button href={bookCallHref()} fullWidthOnMobile>
          {thanks.pickTimeLabel}
        </Button>
      </PageHero>
      <section className="pb-16 md:pb-24">
        <Container>
          <div className="max-w-measure space-y-3 text-body">
            <p>
              {thanks.after.lead}{" "}
              <TextLink inline href={thanks.after.href}>
                {thanks.after.label}
              </TextLink>
            </p>
            <p>
              {thanks.meanwhile.lead}{" "}
              {thanks.meanwhile.links.map((link, index) => (
                <span key={link.href}>
                  {index > 0 ? " · " : ""}
                  <TextLink inline href={link.href}>
                    {link.label}
                  </TextLink>
                </span>
              ))}
            </p>
          </div>
        </Container>
      </section>
    </div>
  );
}
