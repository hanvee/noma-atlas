import NextLink from "next/link";
import { ButtonLink } from "@/components/ui/Button";

export function SiteNav() {
  return (
    <header className="sticky top-0 z-20 border-b border-control-gray bg-gallery-white">
      <nav
        aria-label="Main"
        className="mx-auto flex h-13 max-w-[1024px] items-center justify-between gap-4 px-6"
      >
        <NextLink
          href="/"
          className="rounded-link font-display text-product-nav-title font-semibold"
        >
          Noma Atlas
        </NextLink>
        <div className="flex items-center gap-6">
          <NextLink
            href="/explore"
            className="hidden rounded-link text-compact-control text-ink/80 hover:text-ink sm:inline"
          >
            Globe
          </NextLink>
          <NextLink
            href="#planner"
            className="hidden rounded-link text-compact-control text-ink/80 hover:text-ink sm:inline"
          >
            Trip planner
          </NextLink>
          <ButtonLink href="/explore" size="compact">
            Open the globe
          </ButtonLink>
        </div>
      </nav>
    </header>
  );
}
