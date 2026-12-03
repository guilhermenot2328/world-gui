/*
  The journey: page scroll -> where we are in the story.
  0 is the planet seen from space; 1..7 are the stations on the trail.
  Shared by the 3D scene (React) and the HTML overlay (vanilla script).
*/

export const STATIONS = [
  "intro",
  "about",
  "ml-ai",
  "engineering",
  "studio",
  "leadership",
  "harvest",
  "contact",
] as const;

export type StationId = (typeof STATIONS)[number];

export const LAST = STATIONS.length - 1;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Raw scroll progress, 0..1. */
export function scrollProgress(): number {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
}

/**
 * Scroll segment (0..LAST) eased so the walk pauses at every station:
 * Guilherme walks through the middle of each segment and stands still
 * around the station, where its card is readable.
 */
export function journeyPosition(progress: number): number {
  const seg = progress * LAST;
  const i = Math.floor(seg);
  if (i >= LAST) return LAST;
  return i + smoothstep(0.25, 0.85, seg - i);
}

/** Index of the station the character is standing at, or -1 while moving. */
export function activeStation(position: number): number {
  const n = Math.round(position);
  return Math.abs(position - n) < 0.06 ? n : -1;
}

/* ---------- Camera framings (used by the camera, and to keep trees out of its way) ---------- */

export type Shot = { back: number; up: number; side: number; ahead: number; lookSide: number; lookUp: number };
export const WALK: Shot = { back: 7.5, up: 3.4, side: 0, ahead: 4, lookSide: 0, lookUp: 0.9 };
// One framing per station, so each building is seen beside Guilherme (the card covers the other side)
export const SHOTS: Shot[] = [
  WALK,
  { back: 7, up: 3.2, side: 3.2, ahead: 2.2, lookSide: -2.4, lookUp: 1.1 }, // about: farmhouse on the left
  { back: 7.8, up: 4.2, side: -3.2, ahead: 2.5, lookSide: 2.8, lookUp: 1.2 }, // fields + windmill on the right
  { back: 7.4, up: 3.6, side: 3.3, ahead: 2.4, lookSide: -2.6, lookUp: 1.2 }, // barn on the left
  { back: 7.6, up: 3.6, side: -3.3, ahead: 2.6, lookSide: 2.8, lookUp: 1.3 }, // drive-in on the right
  { back: 8.2, up: 4.6, side: 3.4, ahead: 2.6, lookSide: -2.8, lookUp: 0.8 }, // bandstand and lake on the left
  { back: 7.2, up: 3.4, side: -3, ahead: 2.2, lookSide: 2.4, lookUp: 1.1 }, // market stall on the right
  { back: 9.5, up: 5.4, side: 1.2, ahead: 5, lookSide: 3.4, lookUp: 0.6 }, // contact: the campfire corner at the end of the trail, beside the card
];
