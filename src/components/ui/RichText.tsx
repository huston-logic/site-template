import { resolveHref } from "@/blocks/links";
import type { FieldMark } from "@/edit-mode/markers";
import { Marked } from "@/edit-mode/Marked";
import { ALL_MARKS, isStructured, richBlocks, tokenize } from "@/lib/marks";
import { Marks } from "./Marks";

type RichTextProps = {
  /** The element the words sit in; without one they stand alone, in a span only where `mark` needs it. */
  as?: "p";
  className?: string;
  mark?: FieldMark;
  children: string;
};

/**
 * A long text (a field whose format is `paragraph`): the marks, new lines, lists and empty lines. With no list and no empty line it is
 * the one element it always was. With either, the paragraphs and lists sit side by side in one box that carries the mark.
 */
export function RichText({ as: Tag, className, mark = {}, children }: RichTextProps) {
  const tokens = tokenize(children, ALL_MARKS);
  if (isStructured(children)) {
    return (
      <div className={className === undefined ? "hl-rich" : `${className} hl-rich`} {...mark}>
        {richBlocks(tokens).map((part, i) =>
          part.kind === "p" ? (
            <p key={i}>
              <Marks tokens={part.tokens} resolve={resolveHref} />
            </p>
          ) : (
            <ul key={i} className="hl-list">
              {part.items.map((item, at) => (
                <li key={at}>
                  <Marks tokens={item} resolve={resolveHref} />
                </li>
              ))}
            </ul>
          ),
        )}
      </div>
    );
  }
  const words = <Marks tokens={tokens} resolve={resolveHref} />;
  return Tag ? (
    <Tag className={className} {...mark}>
      {words}
    </Tag>
  ) : (
    <Marked mark={mark}>{words}</Marked>
  );
}
