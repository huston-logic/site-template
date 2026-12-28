import { plainText } from "./marks.ts";

/** Words as a search description: the marks taken out first, so none is cut in half, then cut at `max` letters with an ellipsis. */
export function searchWords(text: string, max: number): string {
  const words = plainText(text);
  return words.length <= max ? words : `${words.slice(0, max - 1).trimEnd()}…`;
}
