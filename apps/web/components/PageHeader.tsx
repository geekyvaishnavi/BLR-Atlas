import Link from "next/link";
import Logo from "./Logo";

/** Header for the content pages (not the full-screen map). */
export default function PageHeader() {
  return (
    <header className="border-b border-zinc-200 bg-white">
      <nav className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link
          href="/"
          aria-label="BLR Atlas map"
          className="rounded-lg focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
        >
          <Logo />
        </Link>
        <div className="flex items-center gap-1 text-sm font-medium">
          <Link href="/" className={linkClass}>
            Map
          </Link>
          <Link href="/localities" className={linkClass}>
            Neighbourhoods
          </Link>
        </div>
      </nav>
    </header>
  );
}

const linkClass =
  "rounded-md px-2.5 py-1.5 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none";
