/**
 * BLR Atlas mark: a folded paper map (an atlas) with a place marked on it.
 * Keep in sync with app/icon.svg (the favicon) and app/apple-icon.png.
 */
export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="8" fill="#13203A" />
      <path d="M6 9.5l6.7-2.5v15.5L6 25z" fill="#E9DFCB" />
      <path d="M12.7 7l6.6 2.5V25l-6.6-2.5z" fill="#F6EFE3" />
      <path d="M19.3 9.5L26 7v15.5L19.3 25z" fill="#E9DFCB" />
      <circle cx="16" cy="14.5" r="3.1" fill="#E8590C" />
      <circle cx="16" cy="14.5" r="1.2" fill="#F6EFE3" />
    </svg>
  );
}

/** Mark plus wordmark. */
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      <LogoMark />
      <span className="text-[17px] tracking-tight text-zinc-900">
        <span className="font-semibold">BLR</span> <span className="font-normal text-zinc-500">Atlas</span>
      </span>
    </span>
  );
}
