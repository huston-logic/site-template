import { arrive } from "@/motion/attrs";
import { RichText } from "@/components/ui/RichText";
import { Text } from "@/components/ui/Text";
import { field } from "@/edit-mode/markers";
import { FadingDivider } from "./FadingDivider";

type FaqProps = {
  items: readonly { question: string; answer: string }[];
  /** The pointer of the block field these items come from ("/items"), for Edit mode marks. */
  pointer?: string;
};

/**
 * FAQ accordion (docs/STYLE-GUIDE.md §7.29): native details/summary, so it works without JS and by keyboard. No height
 * animation; the icon is a green ring that gains a rust dot when open, changing instantly.
 */
export function Faq({ items, pointer }: FaqProps) {
  return (
    <div>
      {items.map((item, index) => (
        <div key={item.question} {...arrive("rise", index + 1)}>
          {index > 0 ? <FadingDivider /> : null}
          <details className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-3 font-ui text-question font-semibold [&::-webkit-details-marker]:hidden">
              <span {...(pointer === undefined ? {} : field(`${pointer}/${index}/question`))}>
                <Text>{item.question}</Text>
              </span>
              <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0" fill="none">
                <circle cx="10" cy="10" r="8.5" stroke="var(--hl-green)" strokeWidth="1.75" />
                <circle cx="10" cy="10" r="4" fill="var(--hl-rust)" className="opacity-0 group-open:opacity-100" />
              </svg>
            </summary>
            <RichText as="p" className="max-w-answer pb-6 text-list" mark={pointer === undefined ? {} : field(`${pointer}/${index}/answer`)}>
              {item.answer}
            </RichText>
          </details>
        </div>
      ))}
    </div>
  );
}
