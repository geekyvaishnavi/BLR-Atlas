import type { CategoryIconName } from "@/lib/categories";

/**
 * 24×24 stroke icons, drawn inline to avoid an icon-library dependency.
 * Also drawn onto the map markers (lib/map-markers.ts).
 */
export const ICON_PATHS = {
  // Categories
  cafe: ["M4 8h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z", "M16 10h1.5a2.5 2.5 0 0 1 0 5H16", "M8 3v2", "M12 3v2", "M5 21h10"],
  restaurant: ["M7 3v18", "M4 3v5a3 3 0 0 0 6 0V3", "M17 21V3c-2.2 1.2-3.5 3.8-3.5 7.5 0 3 1.2 4.5 3.5 4.5"],
  park: ["M12 21v-5", "M12 3 6 11h3l-3.5 5h13L15 11h3z"],
  bookstore: ["M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z", "M4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3", "M9 7h7"],
  library: ["M3 9l9-6 9 6", "M4 9h16", "M6 9v9", "M10 9v9", "M14 9v9", "M18 9v9", "M3 21h18", "M4 18h16"],
  attraction: ["M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z", "M12 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"],
  shopping: ["M5 8h14l-1 13H6z", "M9 8V6a3 3 0 0 1 6 0v2"],
  museum: ["M4 4h16v16H4z", "M4 16l5-5 4 4 2-2 5 5", "M15.5 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"],
  entertainment: ["M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z", "M14 7v2", "M14 11v2", "M14 15v2"],
  sports: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M3 12h18", "M12 3c3 2.5 3 15.5 0 18", "M12 3c-3 2.5-3 15.5 0 18"],
  coworking: ["M3 20h18", "M5 20V9h14v11", "M8 9V5h8v4", "M9 13h2", "M13 13h2", "M9 16h2", "M13 16h2"],
  bakery: ["M4 14a8 6 0 0 1 16 0v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z", "M9 9.5l1.5 3.5", "M14 9l-1 4", "M4 14h16"],
  bar: ["M6 4h12l-1 6a5 5 0 0 1-10 0z", "M12 15v5", "M8 20h8", "M7 7h10"],
  hotel: ["M3 19V6", "M3 15h18v4", "M21 15v-3a3 3 0 0 0-3-3h-7v6", "M7 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"],
  lake: ["M3 10c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0", "M3 15c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0", "M6 20h12"],
  // UI
  search: ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z", "M20 20l-4-4"],
  filters: ["M4 6h16", "M7 12h10", "M10 18h4"],
  close: ["M6 6l12 12", "M18 6 6 18"],
  chevronLeft: ["M15 6l-6 6 6 6"],
  chevronRight: ["M9 6l6 6-6 6"],
  pin: ["M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z", "M12 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"],
  clock: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 7v5l3 2"],
  globe: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M3 12h18", "M12 3c2.5 2.7 2.5 15.3 0 18", "M12 3c-2.5 2.7-2.5 15.3 0 18"],
  phone: ["M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"],
  directions: ["M3 11l18-8-8 18-2-8z"],
  share: ["M12 3v12", "M8 7l4-4 4 4", "M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  minus: ["M6 12h12"],
  external: ["M14 4h6v6", "M20 4l-9 9", "M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"],
} satisfies Record<CategoryIconName, string[]> & Record<string, string[]>; // every category needs an icon

export type IconName = keyof typeof ICON_PATHS;

type IconProps = {
  name: IconName;
  className?: string;
};

export default function Icon({ name, className = "size-5" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {ICON_PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
