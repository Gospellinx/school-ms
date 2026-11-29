import * as React from "react";
import { cn } from "@/lib/utils";

/** Peak's flat palette: white shell, ink visor, light blue eyes, a green antenna light. */
const C = {
  shell: "#ffffff",
  shade: "#eef3f8",
  edge: "#cfdbe6",
  visor: "#0b1a33",
  eye: "#8fb4f5",
  light: "#2dbe77",
};

/**
 * Peak, the assistant's mascot: a small robot that peeks over the cards. Drawn in flat SVG so it
 * is crisp on any screen and costs nothing to load on slow connections.
 */
export function Robot({ className, waving = true }: { className?: string; waving?: boolean }) {
  return (
    <svg viewBox="0 0 160 150" className={cn("overflow-visible", className)} role="img" aria-label="Peak, your school assistant">
      {/* Body, cut off by the card it leans on */}
      <path d="M44 150 C44 118 58 102 80 102 C102 102 116 118 116 150 Z" fill={C.shell} stroke={C.edge} />
      <circle cx="80" cy="128" r="5" fill={C.light} />

      {/* Arms resting on the card edge */}
      <path d="M46 126 C34 128 28 138 27 150" stroke={C.edge} strokeWidth="11" strokeLinecap="round" fill="none" />
      <path d="M46 126 C34 128 28 138 27 150" stroke={C.shell} strokeWidth="8" strokeLinecap="round" fill="none" />
      <g className={waving ? "linx-wave" : undefined} style={{ transformOrigin: "114px 126px" }}>
        <path d="M114 126 C126 128 132 138 133 150" stroke={C.edge} strokeWidth="11" strokeLinecap="round" fill="none" />
        <path d="M114 126 C126 128 132 138 133 150" stroke={C.shell} strokeWidth="8" strokeLinecap="round" fill="none" />
      </g>

      {/* Neck */}
      <rect x="70" y="92" width="20" height="14" rx="6" fill={C.edge} />

      {/* Head */}
      <g className="linx-bob">
        <line x1="80" y1="14" x2="80" y2="26" stroke={C.edge} strokeWidth="3" strokeLinecap="round" />
        <circle cx="80" cy="11" r="6" fill={C.light} />
        <rect x="34" y="24" width="92" height="74" rx="34" fill={C.shell} stroke={C.edge} />
        <rect x="27" y="50" width="10" height="24" rx="5" fill={C.shade} stroke={C.edge} />
        <rect x="123" y="50" width="10" height="24" rx="5" fill={C.shade} stroke={C.edge} />
        <rect x="44" y="35" width="72" height="52" rx="24" fill={C.visor} />
        <path d="M59 60 Q65 53 71 60" stroke={C.eye} strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M89 60 Q95 53 101 60" stroke={C.eye} strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M75 72 Q80 77 85 72" stroke={C.eye} strokeWidth="3.5" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}

/**
 * Peak peeking over the top edge of a frame, hands gripping the edge. With `shy` it lifts both
 * hands over its visor (used while someone types a password or PIN). Motion is CSS only and
 * switches off for people who prefer less motion.
 */
export function RobotPeek({ className, shy = false }: { className?: string; shy?: boolean }) {
  return (
    <svg viewBox="0 0 120 112" className={cn("overflow-visible", className)} role="img" aria-label={shy ? "Peak is covering its eyes" : "Peak, your school assistant"}>
      <g className={shy ? undefined : "linx-bob"}>
        {/* Antenna with a green light */}
        <line x1="60" y1="8" x2="60" y2="20" stroke={C.edge} strokeWidth="3" strokeLinecap="round" />
        <circle cx="60" cy="6" r="5" fill={C.light} />
        {/* Head, ears and visor */}
        <rect x="14" y="20" width="92" height="74" rx="34" fill={C.shell} stroke={C.edge} />
        <rect x="7" y="46" width="10" height="24" rx="5" fill={C.shade} stroke={C.edge} />
        <rect x="103" y="46" width="10" height="24" rx="5" fill={C.shade} stroke={C.edge} />
        <rect x="24" y="31" width="72" height="52" rx="24" fill={C.visor} />
        {shy ? (
          <>
            <path d="M39 58 H51" stroke={C.eye} strokeWidth="4" strokeLinecap="round" />
            <path d="M69 58 H81" stroke={C.eye} strokeWidth="4" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path d="M39 58 Q45 51 51 58" stroke={C.eye} strokeWidth="4" strokeLinecap="round" fill="none" />
            <path d="M69 58 Q75 51 81 58" stroke={C.eye} strokeWidth="4" strokeLinecap="round" fill="none" />
          </>
        )}
        <path d={shy ? "M55 71 Q60 68 65 71" : "M55 69 Q60 74 65 69"} stroke={C.eye} strokeWidth="3.5" strokeLinecap="round" fill="none" />
      </g>

      {/* Hands: grip the frame's edge, or rise to cover the eyes */}
      <g className="linx-hand" style={{ transform: shy ? "translate(12px, -46px) rotate(-10deg)" : "none" }}>
        <rect x="16" y="96" width="32" height="18" rx="9" fill={C.shell} stroke={C.edge} />
        <path d="M25 99 V106 M32 99 V106 M39 99 V106" stroke={C.edge} strokeWidth="1.6" strokeLinecap="round" />
      </g>
      <g className="linx-hand" style={{ transform: shy ? "translate(-12px, -46px) rotate(10deg)" : "none" }}>
        <rect x="72" y="96" width="32" height="18" rx="9" fill={C.shell} stroke={C.edge} />
        <path d="M81 99 V106 M88 99 V106 M95 99 V106" stroke={C.edge} strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * The LearnPeak AI mark: Peak's visor face in a soft squircle with a green antenna light.
 * The line work follows `currentColor` so it sits in menus like any icon.
 */
export function AiMark({ className }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("overflow-visible", className)} fill="none" aria-hidden>
      <path d="M12 4.4 V7.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="12" cy="2.8" r="1.9" fill={C.light} />
      <rect x="3.2" y="7.2" width="17.6" height="13.4" rx="6" stroke="currentColor" strokeWidth="1.8" />
      <path d="M7.9 14.6 Q9.2 13 10.5 14.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M13.5 14.6 Q14.8 13 16.1 14.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** The robot's head alone, as the avatar beside its replies. */
export function RobotAvatar({ className }: { className?: string }) {
  return (
    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-line", className)} aria-hidden>
      <svg viewBox="0 0 40 40" className="h-7 w-7">
        <rect x="4" y="7" width="32" height="27" rx="12" fill={C.shade} stroke={C.edge} />
        <rect x="8" y="11" width="24" height="19" rx="9" fill={C.visor} />
        <path d="M13 21 Q15.5 18 18 21" stroke={C.eye} strokeWidth="2" strokeLinecap="round" fill="none" />
        <path d="M22 21 Q24.5 18 27 21" stroke={C.eye} strokeWidth="2" strokeLinecap="round" fill="none" />
        <circle cx="20" cy="4" r="2.5" fill={C.light} />
      </svg>
    </span>
  );
}
