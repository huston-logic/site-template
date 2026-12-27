import { Fragment } from "react";
import { HlLink } from "@/components/hl/HlLink";
import { HAS_SECOND_VOICE } from "@/brand/second-voice";
import { BOOKING_LINK, CONTACT_PATH } from "@/blocks/schema";
import type { Token } from "@/lib/marks";
import { Placeholder } from "./Placeholder";

/** A booking link with no site settings at hand: the contact page's booking part. RichText passes the site's own resolver. */
const bookingFallback = (href: string): string => (href === BOOKING_LINK ? `${CONTACT_PATH}#book` : href);

/** One line's marks as React elements. Words are React text nodes only; a link's address was judged by the tokenizer. */
export function Marks({ tokens, resolve = bookingFallback }: { tokens: readonly Token[]; resolve?: (href: string) => string }) {
  return (
    <>
      {tokens.map((token, i) => {
        if (token.kind === "bold") return <strong key={i}>{token.value}</strong>;
        if (token.kind === "italic") return <em key={i}>{token.value}</em>;
        if (token.kind === "accent")
          return HAS_SECOND_VOICE ? (
            <span key={i} className="hl-accent">
              {token.value}
            </span>
          ) : (
            <Fragment key={i}>{token.value}</Fragment>
          );
        if (token.kind === "link")
          return (
            <HlLink key={i} href={resolve(token.href)} className="text-inherit underline decoration-ink/35 underline-offset-quarter-em">
              <Marks tokens={token.children} resolve={resolve} />
            </HlLink>
          );
        if (token.kind === "placeholder") return <Placeholder key={i}>{token.value}</Placeholder>;
        if (token.kind === "text") return <Fragment key={i}>{token.value}</Fragment>;
        if (token.kind === "break") return <br key={i} />;
        return null;
      })}
    </>
  );
}
