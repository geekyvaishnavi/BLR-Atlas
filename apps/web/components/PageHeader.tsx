import Link from "next/link";
import Logo, { LogoMark } from "./Logo";

/** Header for the content pages (not the full-screen map). */
export default function PageHeader() {
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
      <nav className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link
          href="/"
          aria-label="BLR Atlas map"
          className="rounded-lg focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none"
        >
          {/* The wordmark doesn't fit beside the links on a phone. */}
          <LogoMark className="size-8 sm:hidden" />
          <span className="hidden sm:block">
            <Logo />
          </span>
        </Link>
        <div className="flex items-center gap-0.5 text-sm font-medium sm:gap-1">
          <Link href="/" className={linkClass}>
            Map
          </Link>
          <Link href="/localities" className={linkClass}>
            Neighbourhoods
          </Link>
          <Link href="/about" className={linkClass}>
            About
          </Link>
        </div>
      </nav>
    </header>
  );
}

const linkClass =
  "rounded-md px-2.5 py-1.5 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none";
