import { useId } from "react";

/**
 * BLR Atlas mark: a map pin holding a leaf, for the "Garden City".
 * Keep in sync with app/icon.svg (the favicon).
 */
export function LogoMark({ className = "size-7" }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22c55e" />
          <stop offset="1" stopColor="#0f766e" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${gradientId})`} />
      <path
        d="M16 26.5c-.5 0-8-6.7-8-13.2a8 8 0 0 1 16 0c0 6.5-7.5 13.2-8 13.2z"
        fill="#fff"
      />
      <path d="M12.6 16.6c-.2-4.2 2.6-7 6.9-7 .2 4.3-2.6 7.1-6.9 7z" fill="#15803d" />
      <path d="M12.6 16.6l4-4" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" />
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
