import type { LocalityDetail } from "@/lib/api/types";
import { CATEGORIES } from "@/lib/categories";

const COLORS = new Map<string, string>(CATEGORIES.map((c) => [c.id, c.color]));

/** Places per category as horizontal bars, largest first. The numbers are text, the bars decoration. */
export default function CategoryBars({ counts }: { counts: LocalityDetail["category_counts"] }) {
  const max = Math.max(1, ...counts.map((c) => c.count));
  return (
    <ul className="space-y-2">
      {counts.map((c, i) => (
        <li key={c.category} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-3 text-sm">
          <span className="truncate text-zinc-700 dark:text-zinc-300">{c.label}</span>
          <span aria-hidden="true" className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800">
            <span
              className="block h-full origin-left rounded-full motion-safe:animate-bar-grow"
              style={{
                width: `${(c.count / max) * 100}%`,
                backgroundColor: COLORS.get(c.category),
                animationDelay: `${Math.min(i, 10) * 50}ms`,
              }}
            />
          </span>
          <span className="text-right font-medium tabular-nums text-zinc-900 dark:text-zinc-50">{c.count}</span>
        </li>
      ))}
    </ul>
  );
}
