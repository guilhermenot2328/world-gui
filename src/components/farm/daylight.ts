/*
  The day passes as you walk: morning at the farmhouse, bright midday at the
  fields and barn, golden hour by the bandstand, sunset at the market and dusk
  at the mailbox, when the lanterns and windows light up.

  `daylightAt(position)` blends keyframes by journey position (0..LAST); the
  scene reads the shared `daylight` object every frame (sky, sun, fill light,
  glowing glass).
*/
import * as THREE from "three";
import { C } from "./palette";

type Key = {
  at: number;
  top: string;
  mid: string;
  low: string;
  horizon: string;
  sunGlow: string;
  /** Height of the sun glow on screen (0 = bottom, 1 = top). */
  sunY: number;
  sun: string;
  sunIntensity: number;
  fill: string;
  fillIntensity: number;
  /** How high the sun stands over Guilherme (1 = high, smaller = low and long shadows). */
  elevation: number;
  /** 0 = day, 1 = night: lanterns, windows, stars, fireflies. */
  night: number;
};

const KEYS: Key[] = [
  { at: 0, top: "#67b7da", mid: "#a3d6e6", low: "#eadfd2", horizon: "#f6cfbd", sunGlow: "#fff4d6", sunY: 0.82, sun: "#ffe6c2", sunIntensity: 2.75, fill: "#dcd2ff", fillIntensity: 1.3, elevation: 1, night: 0 },
  { at: 1, top: "#67b7da", mid: "#a3d6e6", low: "#eadfd2", horizon: "#f6cfbd", sunGlow: "#fff4d6", sunY: 0.82, sun: "#ffe6c2", sunIntensity: 2.75, fill: "#dcd2ff", fillIntensity: 1.3, elevation: 1, night: 0 },
  { at: 2.6, top: "#4fa9d8", mid: "#94d0e8", low: "#dcecef", horizon: "#f3e6d3", sunGlow: "#fffbe8", sunY: 0.86, sun: "#fff0d6", sunIntensity: 2.9, fill: "#d8dcff", fillIntensity: 1.35, elevation: 1.2, night: 0 },
  { at: 4, top: "#5aa6d4", mid: "#a8cfe0", low: "#f0dcc2", horizon: "#f7c9a2", sunGlow: "#fff0cc", sunY: 0.74, sun: "#ffdcae", sunIntensity: 2.8, fill: "#dccfff", fillIntensity: 1.25, elevation: 0.85, night: 0 },
  { at: 5, top: "#6a98cb", mid: "#c6c0d8", low: "#f6c99c", horizon: "#f7a878", sunGlow: "#ffd58f", sunY: 0.58, sun: "#ffc27e", sunIntensity: 2.6, fill: "#d6c2f2", fillIntensity: 1.15, elevation: 0.6, night: 0.12 },
  { at: 6, top: "#5a6db0", mid: "#b08fbb", low: "#f29f88", horizon: "#f6b16f", sunGlow: "#ffb070", sunY: 0.42, sun: "#ffa070", sunIntensity: 2.2, fill: "#bba8e8", fillIntensity: 1.05, elevation: 0.42, night: 0.5 },
  { at: 7, top: "#2f3672", mid: "#5f5296", low: "#b87196", horizon: "#f2926f", sunGlow: "#ff9a6e", sunY: 0.3, sun: "#ff9478", sunIntensity: 1.5, fill: "#9a94e0", fillIntensity: 1.05, elevation: 0.3, night: 1 },
];

const colorKeys = ["top", "mid", "low", "horizon", "sunGlow", "sun", "fill"] as const;
const numberKeys = ["sunY", "sunIntensity", "fillIntensity", "elevation", "night"] as const;

type ColorKey = (typeof colorKeys)[number];
type NumberKey = (typeof numberKeys)[number];
export type Daylight = Record<ColorKey, THREE.Color> & Record<NumberKey, number>;

const parsed = KEYS.map((k) => ({
  at: k.at,
  colors: Object.fromEntries(colorKeys.map((c) => [c, new THREE.Color(k[c])])) as Record<ColorKey, THREE.Color>,
  numbers: Object.fromEntries(numberKeys.map((n) => [n, k[n]])) as Record<NumberKey, number>,
}));

/** The live daylight, updated once per frame by the scene. */
export const daylight: Daylight = {
  ...(Object.fromEntries(colorKeys.map((c) => [c, new THREE.Color()])) as Record<ColorKey, THREE.Color>),
  ...(Object.fromEntries(numberKeys.map((n) => [n, 0])) as Record<NumberKey, number>),
};

/** Blend the keyframes for a journey position. */
export function daylightAt(position: number, out: Daylight = daylight) {
  let i = 0;
  while (i < parsed.length - 2 && position > parsed[i + 1].at) i++;
  const a = parsed[i];
  const b = parsed[i + 1];
  const t = THREE.MathUtils.clamp((position - a.at) / (b.at - a.at), 0, 1);
  const k = t * t * (3 - 2 * t);
  for (const c of colorKeys) out[c].copy(a.colors[c]).lerp(b.colors[c], k);
  for (const n of numberKeys) out[n] = THREE.MathUtils.lerp(a.numbers[n], b.numbers[n], k);
  return out;
}
daylightAt(0);

/* ---------- Things that glow at dusk ---------- */

/** Lantern glass: a soft cream by day, bright and blooming at night. */
export const lanternGlass = new THREE.MeshBasicMaterial({ color: C.glow, toneMapped: false });
const glassDay = new THREE.Color("#efe3bd");
const glassNight = new THREE.Color(C.glow).multiplyScalar(2.4);

/** Window panes light up warm as the evening comes. */
export const windowGlow = new THREE.Color("#ffc46b");

export function updateGlow(night: number) {
  lanternGlass.color.copy(glassDay).lerp(glassNight, THREE.MathUtils.smoothstep(night, 0.05, 0.6));
}
