/**
 * Filter controls. Shared by the desktop sidebar and the mobile bottom sheet.
 *
 * PRODUCT.md §5.4: only show filters the data supports. There's no data yet,
 * so this shows an honest empty state; real filters arrive in Phase 8.
 */
export default function FilterPanel() {
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 p-4 text-sm text-zinc-500">
      Locality, distance and amenity filters will appear here once place data is loaded.
    </div>
  );
}
