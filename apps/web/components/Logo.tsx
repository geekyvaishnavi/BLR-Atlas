import { useId } from "react";

/**
 * BLR Atlas mark: a map pin standing on a folded paper map (an atlas).
 * Keep in sync with app/icon.svg (the favicon) and app/apple-icon.png.
 */
export function LogoMark({ className = "size-7" }: { className?: string }) {
  const id = `logo-bg-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6D2077" />
          <stop offset="1" stopColor="#2A0A3D" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${id})`} />
      <path d="M5 21.5l7-2.3 8 2.3 7-2.3V26l-7 2.3-8-2.3-7 2.3z" fill="#F5D0E6" opacity=".9" />
      <path d="M12 19.2l8 2.3v6.8l-8-2.3z" fill="#FDF2F8" />
      <path
        d="M16 24.5s-6.5-6.8-6.5-12.4a6.5 6.5 0 0 1 13 0c0 5.6-6.5 12.4-6.5 12.4z"
        fill="#F472B6"
      />
      <circle cx="16" cy="12.1" r="2.6" fill="#FFFFFF" />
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
