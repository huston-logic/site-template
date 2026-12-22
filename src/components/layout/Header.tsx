import { Container } from "@/components/hl/Container";
import { getMenu } from "@/lib/pages";
import { HeaderNav } from "./HeaderNav";
import { Logo } from "./Logo";
import type { OwnFrame } from "./own-frame";

/** Sticky site header: logo on the left, the page links on the right. */
export function Header({ own }: { own?: OwnFrame }) {
  return (
    <header className="hl-header sticky top-0 z-40">
      <Container className="grid grid-cols-[auto_1fr] items-center">
        <div className="flex h-[60px] items-center md:h-[72px]">
          <Logo own={own} />
        </div>
        <HeaderNav items={own?.menu ?? getMenu("header")} />
      </Container>
    </header>
  );
}
