/**
 * BLR Atlas mark: a dotted route from a start point to a red map pin, on pale cyan.
 * Keep in sync with app/icon.svg (the favicon) and app/apple-icon.png.
 */
export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="8" fill="#ECFEFF" />
      <path
        d="M8 24c0-6 16-4 16-11"
        stroke="#0891B2"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
        strokeDasharray="0.1 4"
      />
      <circle cx="8" cy="24" r="2.6" fill="#0891B2" />
      <path d="M24 15.5s-4.5-4.2-4.5-7.6a4.5 4.5 0 0 1 9 0c0 3.4-4.5 7.6-4.5 7.6z" fill="#E11D48" />
      <circle cx="24" cy="8" r="1.6" fill="#FFFFFF" />
    </svg>
  );
}

/** Mark plus wordmark. */
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      <LogoMark />
      <span className="text-[17px] tracking-tight text-zinc-900 dark:text-zinc-50">
        <span className="font-semibold">BLR</span> <span className="font-normal text-zinc-500 dark:text-zinc-400">Atlas</span>
      </span>
    </span>
  );
}
