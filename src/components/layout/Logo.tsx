import Image from "next/image";
import Link from "next/link";
import { Text } from "@/components/ui/Text";
import { chrome } from "@/content/chrome";
import { BUSINESS_KEY } from "@/edit-mode/doc-keys";
import { docMark, field, logoMark } from "@/edit-mode/markers";
import { logoImage } from "@/lib/chrome-view";
import { getBrand, getBusiness } from "@/lib/settings";
import type { OwnFrame } from "./own-frame";

const sizes = {
  header: "text-[20px] md:text-[22px]",
  footer: "text-[20px]",
} as const;

/** The logo image from brand.json when there is one, otherwise the business name as text, linking home. The link's label carries the logo's alt text (or the name) and "home", so the image itself is decorative (alt="") and nothing is announced twice. */
export function Logo({ size = "header", own }: { size?: keyof typeof sizes; own?: OwnFrame }) {
  const name = (own?.business ?? getBusiness()).name;
  // The sample business has a name and no logo, so the site's own logo never stands for it.
  const image = own ? null : logoImage(getBrand().logo, size);
  return (
    <Link
      href={own?.home ?? "/"}
      aria-label={chrome.logoHomeLabel(image ? image.alt : name)}
      className={`inline-flex min-h-11 items-center rounded-btn font-ui font-semibold text-ink ${sizes[size]}`}
      {...logoMark(chrome.logoHomeLabel("{name}"))}
      {...(image ? {} : { ...docMark(BUSINESS_KEY), ...field("/name") })}
    >
      {image ? <Image src={image.src} alt="" width={image.width} height={image.height} unoptimized /> : <Text>{name}</Text>}
    </Link>
  );
}
