import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Linx, the assistant's mascot: a small robot that peeks over the cards. Drawn in SVG so it is
 * crisp on any screen and costs nothing to load on slow connections.
 */
export function Robot({ className, waving = true }: { className?: string; waving?: boolean }) {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 160 150" className={cn("overflow-visible", className)} role="img" aria-label="Linx, your school assistant">
      <defs>
        <linearGradient id={`${id}-shell`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e7e4f3" />
        </linearGradient>
        <linearGradient id={`${id}-visor`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a2540" />
          <stop offset="1" stopColor="#0f0d1a" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#bda8ff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#bda8ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-chest`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9b78fb" />
          <stop offset="1" stopColor="#e879f9" />
        </linearGradient>
      </defs>

      {/* Body, cut off by the card it leans on */}
      <path d="M44 150 C44 118 58 102 80 102 C102 102 116 118 116 150 Z" fill={`url(#${id}-shell)`} stroke="#d9d5e8" />
      <ellipse cx="80" cy="128" rx="13" ry="6" fill={`url(#${id}-chest)`} opacity="0.95" />
      <ellipse cx="80" cy="128" rx="20" ry="11" fill={`url(#${id}-glow)`} opacity="0.6" />

      {/* Arms resting on the card edge */}
      <path d="M46 126 C34 128 28 138 27 150" stroke="#d9d5e8" strokeWidth="11" strokeLinecap="round" fill="none" />
      <path d="M46 126 C34 128 28 138 27 150" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" fill="none" />
      <g className={waving ? "linx-wave" : undefined} style={{ transformOrigin: "114px 126px" }}>
        <path d="M114 126 C126 128 132 138 133 150" stroke="#d9d5e8" strokeWidth="11" strokeLinecap="round" fill="none" />
        <path d="M114 126 C126 128 132 138 133 150" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" fill="none" />
      </g>

      {/* Neck */}
      <rect x="70" y="92" width="20" height="14" rx="6" fill="#d9d5e8" />

      {/* Head */}
      <g className="linx-bob">
        <line x1="80" y1="14" x2="80" y2="26" stroke="#cfcadf" strokeWidth="3" strokeLinecap="round" />
        <circle cx="80" cy="11" r="6" fill={`url(#${id}-chest)`} />
        <circle cx="80" cy="11" r="11" fill={`url(#${id}-glow)`} opacity="0.7" />
        <rect x="34" y="24" width="92" height="74" rx="34" fill={`url(#${id}-shell)`} stroke="#d9d5e8" />
        <rect x="27" y="50" width="10" height="24" rx="5" fill="#e7e4f3" stroke="#d9d5e8" />
        <rect x="123" y="50" width="10" height="24" rx="5" fill="#e7e4f3" stroke="#d9d5e8" />
        <rect x="44" y="35" width="72" height="52" rx="24" fill={`url(#${id}-visor)`} />
        <ellipse cx="62" cy="44" rx="10" ry="4" fill="#ffffff" opacity="0.12" />
        {/* Happy eyes and a small smile */}
        <path d="M59 60 Q65 53 71 60" stroke="#c4b5fd" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M89 60 Q95 53 101 60" stroke="#c4b5fd" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M75 72 Q80 77 85 72" stroke="#c4b5fd" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        <ellipse cx="80" cy="61" rx="34" ry="24" fill={`url(#${id}-glow)`} opacity="0.18" />
      </g>
    </svg>
  );
}

/** The robot's head alone, as the avatar beside its replies. */
export function RobotAvatar({ className }: { className?: string }) {
  return (
    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-line", className)} aria-hidden>
      <svg viewBox="0 0 40 40" className="h-7 w-7">
        <rect x="4" y="7" width="32" height="27" rx="12" fill="#f4f2fb" stroke="#d9d5e8" />
        <rect x="8" y="11" width="24" height="19" rx="9" fill="#16151c" />
        <path d="M13 21 Q15.5 18 18 21" stroke="#c4b5fd" strokeWidth="2" strokeLinecap="round" fill="none" />
        <path d="M22 21 Q24.5 18 27 21" stroke="#c4b5fd" strokeWidth="2" strokeLinecap="round" fill="none" />
        <circle cx="20" cy="4" r="2.5" fill="#9b78fb" />
      </svg>
    </span>
  );
}
