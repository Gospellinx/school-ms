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

/**
 * Linx peeking over the top edge of a frame, hands gripping the edge. With `shy` it lifts both
 * hands over its visor (used while someone types a password or PIN). Motion is CSS only and
 * switches off for people who prefer less motion.
 */
export function LinxPeek({ className, shy = false }: { className?: string; shy?: boolean }) {
  const id = React.useId().replace(/:/g, "");
  const edge = "#d9d5e8";
  return (
    <svg viewBox="0 0 120 112" className={cn("overflow-visible", className)} role="img" aria-label={shy ? "Linx is covering its eyes" : "Linx, your school assistant"}>
      <defs>
        <linearGradient id={`${id}-shell`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e7e4f3" />
        </linearGradient>
        <linearGradient id={`${id}-visor`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a2540" />
          <stop offset="1" stopColor="#0f0d1a" />
        </linearGradient>
        <linearGradient id={`${id}-spark`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9b78fb" />
          <stop offset="1" stopColor="#e879f9" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#f5d0fe" stopOpacity="0.9" />
          <stop offset="1" stopColor="#f5d0fe" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g className={shy ? undefined : "linx-bob"}>
        {/* Antenna with a spark for a tip */}
        <line x1="60" y1="10" x2="60" y2="20" stroke="#cfcadf" strokeWidth="3" strokeLinecap="round" />
        <circle cx="60" cy="5" r="11" fill={`url(#${id}-glow)`} opacity="0.8" />
        <path className="linx-twinkle" style={{ transformOrigin: "60px 5px" }} d="M60 -3 Q61.3 3.7 68 5 Q61.3 6.3 60 13 Q58.7 6.3 52 5 Q58.7 3.7 60 -3 Z" fill={`url(#${id}-spark)`} />
        {/* Head, ears and visor */}
        <rect x="14" y="20" width="92" height="74" rx="34" fill={`url(#${id}-shell)`} stroke={edge} />
        <rect x="7" y="46" width="10" height="24" rx="5" fill="#e7e4f3" stroke={edge} />
        <rect x="103" y="46" width="10" height="24" rx="5" fill="#e7e4f3" stroke={edge} />
        <rect x="24" y="31" width="72" height="52" rx="24" fill={`url(#${id}-visor)`} />
        <ellipse cx="42" cy="40" rx="10" ry="4" fill="#ffffff" opacity="0.12" />
        {shy ? (
          <>
            <path d="M39 58 H51" stroke="#c4b5fd" strokeWidth="4" strokeLinecap="round" />
            <path d="M69 58 H81" stroke="#c4b5fd" strokeWidth="4" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path d="M39 58 Q45 51 51 58" stroke="#c4b5fd" strokeWidth="4" strokeLinecap="round" fill="none" />
            <path d="M69 58 Q75 51 81 58" stroke="#c4b5fd" strokeWidth="4" strokeLinecap="round" fill="none" />
          </>
        )}
        <path d={shy ? "M55 71 Q60 68 65 71" : "M55 69 Q60 74 65 69"} stroke="#c4b5fd" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        <ellipse cx="33" cy="72" rx="5" ry="3" fill="#f0abfc" opacity={shy ? 0.8 : 0.3} />
        <ellipse cx="87" cy="72" rx="5" ry="3" fill="#f0abfc" opacity={shy ? 0.8 : 0.3} />
      </g>

      {/* Hands: grip the frame's edge, or rise to cover the eyes */}
      <g className="linx-hand" style={{ transform: shy ? "translate(12px, -46px) rotate(-10deg)" : "none" }}>
        <rect x="16" y="96" width="32" height="18" rx="9" fill={`url(#${id}-shell)`} stroke={edge} />
        <path d="M25 99 V106 M32 99 V106 M39 99 V106" stroke={edge} strokeWidth="1.6" strokeLinecap="round" />
      </g>
      <g className="linx-hand" style={{ transform: shy ? "translate(-12px, -46px) rotate(10deg)" : "none" }}>
        <rect x="72" y="96" width="32" height="18" rx="9" fill={`url(#${id}-shell)`} stroke={edge} />
        <path d="M81 99 V106 M88 99 V106 M95 99 V106" stroke={edge} strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * The Linx AI mark: Linx's visor face in a soft squircle, with a twinkling spark for an antenna tip.
 * The line work follows `currentColor` so it sits in menus like any icon; the spark keeps the brand gradient.
 */
export function LinxAiMark({ className }: { className?: string; strokeWidth?: number }) {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 24 24" className={cn("overflow-visible", className)} fill="none" aria-hidden>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c4df6" />
          <stop offset="1" stopColor="#e879f9" />
        </linearGradient>
      </defs>
      <path d="M12 5.2 V7.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <rect x="3.2" y="7.2" width="17.6" height="13.4" rx="6" stroke="currentColor" strokeWidth="1.8" />
      <path d="M7.9 14.6 Q9.2 13 10.5 14.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M13.5 14.6 Q14.8 13 16.1 14.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path className="linx-twinkle" style={{ transformOrigin: "12px 2.6px" }} d="M12 -0.6 Q12.55 2.05 15.2 2.6 Q12.55 3.15 12 5.8 Q11.45 3.15 8.8 2.6 Q11.45 2.05 12 -0.6 Z" fill={`url(#${id}-g)`} />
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
