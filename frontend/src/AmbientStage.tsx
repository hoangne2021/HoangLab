"use client";
import React from "react";

function IrisPetalSvg({ size = 80 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <path
        d="M50 8 C64 26, 72 42, 50 56 C28 42, 36 26, 50 8 Z"
        fill="#8b5cf6"
        fillOpacity="0.62"
      />
      <path
        d="M50 54 C74 38, 92 48, 86 68 C74 82, 58 68, 50 54 Z"
        fill="#a78bfa"
        fillOpacity="0.52"
      />
      <path
        d="M50 54 C26 38, 8 48, 14 68 C26 82, 42 68, 50 54 Z"
        fill="#7c3aed"
        fillOpacity="0.5"
      />
      <path
        d="M50 52 C62 68, 60 88, 50 93 C40 88, 38 68, 50 52 Z"
        fill="#c4b5fd"
        fillOpacity="0.58"
      />
      <circle cx="50" cy="52" r="6" fill="#fbbf24" fillOpacity="0.85" />
    </svg>
  );
}

function CellSvg({ size = 84 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <circle cx="50" cy="50" r="40" fill="#f43f5e" fillOpacity="0.16" stroke="#ec4899" strokeOpacity="0.45" strokeWidth="2.5" />
      <circle cx="50" cy="50" r="24" fill="#ec4899" fillOpacity="0.28" />
      <circle cx="46" cy="46" r="10" fill="#be185d" fillOpacity="0.48" />
      <circle cx="62" cy="36" r="4" fill="#fda4af" fillOpacity="0.65" />
      <circle cx="34" cy="64" r="3.5" fill="#fda4af" fillOpacity="0.6" />
    </svg>
  );
}

function AirParticleSvg({ size = 90 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <path
        d="M12 42 Q38 26, 68 40 T94 34"
        stroke="#3084e4"
        strokeOpacity="0.45"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M8 62 Q42 48, 72 60 T92 56"
        stroke="#38bdf8"
        strokeOpacity="0.4"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="28" cy="24" r="7" fill="#60a5fa" fillOpacity="0.45" />
      <circle cx="72" cy="74" r="10" fill="#38bdf8" fillOpacity="0.32" />
      <circle cx="52" cy="18" r="4.5" fill="#93c5fd" fillOpacity="0.55" />
    </svg>
  );
}

function CinemaFrameSvg({ size = 84 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <rect x="14" y="20" width="72" height="60" rx="12" fill="#f97316" fillOpacity="0.18" stroke="#ea580c" strokeOpacity="0.45" strokeWidth="2.5" />
      <circle cx="26" cy="32" r="3.5" fill="#fb923c" fillOpacity="0.65" />
      <circle cx="26" cy="50" r="3.5" fill="#fb923c" fillOpacity="0.65" />
      <circle cx="26" cy="68" r="3.5" fill="#fb923c" fillOpacity="0.65" />
      <circle cx="74" cy="32" r="3.5" fill="#fb923c" fillOpacity="0.65" />
      <circle cx="74" cy="50" r="3.5" fill="#fb923c" fillOpacity="0.65" />
      <circle cx="74" cy="68" r="3.5" fill="#fb923c" fillOpacity="0.65" />
      <polygon points="44,39 63,50 44,61" fill="#f97316" fillOpacity="0.62" />
    </svg>
  );
}

const ELEMENTS: Record<number, React.ComponentType<{ size?: number }>> = {
  1: IrisPetalSvg,
  2: CellSvg,
  3: AirParticleSvg,
  4: CinemaFrameSvg,
};

const DEPTH_ITEMS = [
  // Far background blurred depth
  { cls: "dof-item far p1", size: 86 },
  { cls: "dof-item far p2", size: 96 },
  { cls: "dof-item far p3", size: 78 },
  // Midground crisp-soft depth
  { cls: "dof-item mid p4", size: 92 },
  { cls: "dof-item mid p5", size: 86 },
  // Foreground close-up DoF blur (edges)
  { cls: "dof-item near p6", size: 156 },
  { cls: "dof-item near p7", size: 138 },
];

export default function AmbientStage({ projectId }: { projectId: number }) {
  const Motif = ELEMENTS[projectId];
  if (!Motif) return null;
  return (
    <div className={`ambient-stage color${projectId}`} aria-hidden="true">
      <div className="ambient-wash w1" />
      <div className="ambient-wash w2" />
      {DEPTH_ITEMS.map((item, idx) => (
        <div
          key={idx}
          className={item.cls}
          style={{ "--d": `${idx * 0.9}s` } as any}
        >
          <Motif size={item.size} />
        </div>
      ))}
    </div>
  );
}
