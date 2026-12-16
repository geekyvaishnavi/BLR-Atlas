import type { Summary } from "@/lib/api/types";

const LINK =
  "underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none rounded";

/**
 * A few sentences about the place from its Wikipedia article, with the credit
 * the licence asks for: the source, the licence and a link back.
 */
export default function PlaceSummary({ summary }: { summary: Summary }) {
  return (
    <figure className="space-y-1.5">
      <blockquote cite={summary.source_url} className="space-y-2 text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-300">
        {summary.text.split("\n").map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
      </blockquote>
      <figcaption className="text-xs text-zinc-500 dark:text-zinc-400">
        From{" "}
        <a href={summary.source_url} target="_blank" rel="noreferrer" className={LINK}>
          Wikipedia
        </a>{" "}
        · {summary.attribution} ·{" "}
        <a href={summary.licence_url} target="_blank" rel="noreferrer license" className={LINK}>
          {summary.licence}
        </a>
      </figcaption>
    </figure>
  );
}
