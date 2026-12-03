/*
  The tiny planet: its size, the winding trail, the terrain height field,
  and helpers to stand things upright anywhere on it. Pure math, no React.
*/
import * as THREE from "three";
import { SimplexNoise } from "three/examples/jsm/math/SimplexNoise.js";
import { smoothstep, type StationId } from "./journey";

export const RP = 20; // planet radius
export const WATER = RP - 0.45; // sea level
export const PATH_WIDTH = 1.5;

/* ---------- Seeded randomness: the planet is the same on every visit ---------- */

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const noise = new SimplexNoise({ random: rng(42) });
export const noise3 = (x: number, y: number, z: number) => noise.noise3d(x, y, z);

export function fbm(v: THREE.Vector3, scale: number, octaves = 3) {
  let a = 1;
  let f = scale;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += a * noise.noise3d(v.x * f, v.y * f, v.z * f);
    norm += a;
    a *= 0.5;
    f *= 2.1;
  }
  return sum / norm;
}

/* ---------- Directions on the sphere ---------- */

const D2R = Math.PI / 180;
export function fromLatLon(lat: number, lon: number) {
  const la = lat * D2R;
  const lo = lon * D2R;
  return new THREE.Vector3(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo));
}

/** Great-circle distance between two unit directions, in world units on the surface. */
export const surfaceDistance = (a: THREE.Vector3, b: THREE.Vector3) =>
  RP * Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));

/* ---------- The trail ---------- */

// Waypoints (lat, lon). Stations are marked; the others shape the curves.
const WAYPOINTS: [number, number, StationId?][] = [
  [4, -44, "intro"],
  [10, -30],
  [9, -18],
  [18, -6, "about"],
  [30, 10],
  [27, 28],
  [38, 46, "ml-ai"],
  [33, 66],
  [17, 78],
  [12, 96, "engineering"],
  [-2, 110],
  [-6, 126],
  [-18, 140, "studio"],
  [-32, 152],
  [-34, 170],
  [-40, 188, "leadership"],
  [-30, 204],
  [-16, 212],
  [-12, 230, "harvest"],
  [2, 244],
  [10, 258],
  [24, 270, "contact"],
  [28, 280],
];

const SAMPLES = 900;

function buildTrail() {
  const pts = WAYPOINTS.map(([la, lo]) => fromLatLon(la, lo).multiplyScalar(RP));
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
  const raw = curve.getSpacedPoints(SAMPLES - 1).map((p) => p.normalize());

  const lengths = [0];
  for (let i = 1; i < raw.length; i++) lengths.push(lengths[i - 1] + surfaceDistance(raw[i - 1], raw[i]));
  const total = lengths[lengths.length - 1];

  // Re-sample at even arc length on the sphere
  const dirs: THREE.Vector3[] = [];
  let j = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const target = (i / (SAMPLES - 1)) * total;
    while (j < lengths.length - 2 && lengths[j + 1] < target) j++;
    const f = (target - lengths[j]) / Math.max(1e-6, lengths[j + 1] - lengths[j]);
    dirs.push(raw[j].clone().lerp(raw[j + 1], THREE.MathUtils.clamp(f, 0, 1)).normalize());
  }

  // Where each station sits on the trail (0..1)
  const stationU: Record<string, number> = {};
  WAYPOINTS.forEach(([la, lo, id]) => {
    if (!id) return;
    const d = fromLatLon(la, lo);
    let best = 0;
    let bestDot = -2;
    dirs.forEach((p, i) => {
      const k = p.dot(d);
      if (k > bestDot) {
        bestDot = k;
        best = i;
      }
    });
    stationU[id] = best / (SAMPLES - 1);
  });

  return { dirs, total, stationU };
}

export const trail = buildTrail();
export const TRAIL_LENGTH = trail.total;

export type Frame = { dir: THREE.Vector3; forward: THREE.Vector3; right: THREE.Vector3 };

/** Position and orientation on the trail at u (0..1). */
export function trailFrame(u: number, out?: Frame): Frame {
  const f = out ?? { dir: new THREE.Vector3(), forward: new THREE.Vector3(), right: new THREE.Vector3() };
  const x = THREE.MathUtils.clamp(u, 0, 1) * (SAMPLES - 1);
  const i = Math.min(Math.floor(x), SAMPLES - 2);
  const t = x - i;
  const a = trail.dirs[i];
  const b = trail.dirs[i + 1];
  f.dir.copy(a).lerp(b, t).normalize();
  // Tangent from a wider window, so it turns smoothly
  const i0 = Math.max(0, i - 4);
  const i1 = Math.min(SAMPLES - 1, i + 5);
  f.forward.subVectors(trail.dirs[i1], trail.dirs[i0]);
  f.forward.addScaledVector(f.dir, -f.forward.dot(f.dir)).normalize();
  f.right.crossVectors(f.forward, f.dir).normalize();
  return f;
}

/** Shortest surface distance from a direction to the trail. */
export function distanceToTrail(dir: THREE.Vector3) {
  let best = -2;
  // Coarse pass, then refine around the best sample
  let bi = 0;
  for (let i = 0; i < SAMPLES; i += 6) {
    const k = trail.dirs[i].dot(dir);
    if (k > best) {
      best = k;
      bi = i;
    }
  }
  for (let i = Math.max(0, bi - 6); i < Math.min(SAMPLES, bi + 7); i++) {
    const k = trail.dirs[i].dot(dir);
    if (k > best) best = k;
  }
  return RP * Math.acos(THREE.MathUtils.clamp(best, -1, 1));
}

/* ---------- Station layout: what stands where ---------- */

export type Spot = { u: number; side: number; along?: number; yaw?: number; scale?: number };

/** Turn a trail coordinate (u, metres to the side, metres along) into a direction. */
export function spotDir(s: Spot) {
  const fr = trailFrame(s.u);
  return fr.dir
    .clone()
    .multiplyScalar(RP)
    .addScaledVector(fr.right, s.side)
    .addScaledVector(fr.forward, s.along ?? 0)
    .normalize();
}

const U = trail.stationU;

/** The main building of each station; pads around them are flattened. */
export const LANDMARKS: Record<Exclude<StationId, "intro">, Spot & { pad: number; foot: number }> = {
  about: { u: U.about, side: -5, along: 1.2, pad: 4.6, foot: 3.1 },
  "ml-ai": { u: U["ml-ai"], side: 5.4, along: 0.8, pad: 4.6, foot: 3.0 },
  engineering: { u: U.engineering, side: -5.4, along: 1, pad: 4.6, foot: 3.1 },
  studio: { u: U.studio, side: 5.6, along: 1.4, pad: 4.8, foot: 3.5 },
  leadership: { u: U.leadership, side: -4.6, along: 1, pad: 3.8, foot: 2.5 },
  harvest: { u: U.harvest, side: 4.4, along: 1, pad: 3.8, foot: 2.2 },
  contact: { u: U.contact, side: -2.6, along: 0.8, pad: 2.6, foot: 1.0 },
};

/** Big features you can see from space. */
export const LAKE = spotDir({ u: U.leadership, side: -11, along: 4 });
const PEAKS = [
  { dir: fromLatLon(68, 120), h: 6.5, r: 5.5 },
  { dir: fromLatLon(60, 175), h: 4.8, r: 4.5 },
  { dir: fromLatLon(74, 30), h: 4.2, r: 4.2 },
  { dir: fromLatLon(-70, 40), h: 5.6, r: 5 },
  { dir: fromLatLon(-62, 100), h: 4, r: 4 },
  { dir: fromLatLon(-58, -60), h: 4.5, r: 4.5 },
];
export const PEAK_DIRS = PEAKS.map((p) => p.dir);

/* ---------- Smaller places around the stations ---------- */

const near = (s: Spot, du: number, side: number, along = 0, yaw = 0, scale = 1): Spot => ({ u: s.u + du, side, along, yaw, scale });
const L = LANDMARKS;

/**
 * Everything else that stands on a spot of its own. `pad` is the radius of
 * ground it needs: the terrain under it is levelled so it neither floats nor sinks.
 */
export const PLACES = {
  gate: { u: U.intro + 0.012, side: 0, yaw: Math.PI, pad: 1.9, foot: 1.8 },
  aboutBench: { ...near(L.about, 0, -2.2, -3.5, 0.3), pad: 1.0, foot: 0.8 },
  well: { ...near(L.about, -0.008, 4.2, 0, -0.6), pad: 1.1, foot: 1.0 },
  windmill: { ...near(L["ml-ai"], 0, 9, -3, -0.4), pad: 1.6, foot: 1.4 },
  beehives: { ...near(L["ml-ai"], -0.04, 4.4, 0, -0.3), pad: 1.2, foot: 1.0 },
  tractor: { ...near(L.engineering, 0.035, -2.4, 0, 1.2), pad: 1.4, foot: 1.3 },
  truck: { ...near(L.studio, 0.05, 7.8, 0, 1.9), pad: 1.7, foot: 1.6 },
  lampA: { ...near(L.leadership, -0.006, -1.7), pad: 0.35, foot: 0.25 },
  lampB: { ...near(L.leadership, 0.01, -1.55), pad: 0.35, foot: 0.25 },
  // Across the trail from the bandstand, facing it
  leaderBench: { ...near(L.leadership, 0, 2.6, 1), pad: 1.0, foot: 0.8 },
  silo: { ...near(L.harvest, 0.02, 7.6), pad: 1.3, foot: 1.15 },
  signpost: { ...near(L.contact, 0.006, 2.4, 0, -0.5), pad: 0.5, foot: 0.4 },
  sunflowers: { ...near(L.contact, 0.014, -6.6, 0, 0.3), pad: 1.6, foot: 1.5 },
  // The end of the trail: string lights over the last steps, then a campfire and a telescope
  trailLights: { u: 1, side: 0, along: 0.6, pad: 1.8, foot: 1.9 },
  campfire: { u: 1, side: 0.4, along: 3.8, yaw: 0.3, pad: 1.7, foot: 1.6 },
  telescope: { u: 1, side: -2.6, along: 2.4, yaw: -0.8, pad: 0.7, foot: 0.6 },
} satisfies Record<string, Spot & { pad: number; foot: number }>;

/** Open ground the animals roam: the sheep's pasture and the chickens' yard (kept free of trees and rocks). */
export const MEADOWS = {
  pasture: { dir: spotDir({ u: (U.about + U["ml-ai"]) / 2, side: 8 }), r: 3.0 },
  coop: { dir: spotDir(near(L.engineering, 0, -2.2, -3.6)), r: 1.7 },
};

/** Every building's spot and real footprint radius, so scattered things keep clear of it. */
export const FOOTPRINTS = [...Object.values(LANDMARKS), ...Object.values(PLACES)].map((p) => ({ dir: spotDir(p), r: p.foot }));

/* ---------- Terrain ---------- */

export type Ground = { h: number; trail: number; pad: number; lake: number };

/** Rolling hills, flattened along the trail. */
function hills(dir: THREE.Vector3, dTrail: number) {
  let h = fbm(dir, 1.6, 3) * 1.1 + 0.35;
  h = Math.max(h, 0) + fbm(dir, 4.5, 2) * 0.18;
  return h * smoothstep(PATH_WIDTH * 0.7, 4.2, dTrail);
}

/**
 * A levelled pad: inside `flat` the ground follows the flat plane the building
 * stands on (on a planet this small, a plane rises above the sphere as you move
 * away from its centre: ~0.4 at 4 m). Out to `blend` it eases back into the hills.
 */
type Pad = { dir: THREE.Vector3; h0: number; flat: number; blend: number; cosOuter: number };
const pads: Pad[] = [];
const makePad = (dir: THREE.Vector3, h0: number, flat: number, blend: number): Pad => ({ dir, h0, flat, blend, cosOuter: Math.cos(blend / RP) });

function applyPads(dir: THREE.Vector3, h: number, list: Pad[]) {
  let open = 1;
  for (const p of list) {
    const c = dir.dot(p.dir);
    if (c < p.cosOuter) continue;
    const d = RP * Math.acos(Math.min(1, c));
    const k = smoothstep(p.flat, p.blend, d);
    open = Math.min(open, k);
    const plane = (RP + p.h0) / Math.max(c, 0.5) - RP;
    h = plane + (h - plane) * k;
  }
  return { h, open };
}

// Stations first (levelled at the trail's height), then the smaller places,
// each levelled at whatever height the ground already has there.
for (const l of Object.values(LANDMARKS)) pads.push(makePad(spotDir(l), 0, l.pad - 1.2, l.pad + 1.6));
for (const p of Object.values(PLACES)) {
  const dir = spotDir(p);
  const h0 = applyPads(dir, hills(dir, distanceToTrail(dir)), pads).h;
  pads.push(makePad(dir, h0, p.pad, p.pad + 1.4));
}

/** Ground height above the base radius, and what kind of place this is. */
export function groundAt(dir: THREE.Vector3): Ground {
  const dTrail = distanceToTrail(dir);
  const levelled = applyPads(dir, hills(dir, dTrail), pads);
  let h = levelled.h;

  // Candy mountains near the poles
  for (const p of PEAKS) {
    const d = surfaceDistance(dir, p.dir);
    h += p.h * Math.exp(-((d / p.r) ** 2)) * (0.85 + 0.15 * fbm(dir, 6, 1));
  }

  // The lake by the bandstand
  const dLake = surfaceDistance(dir, LAKE);
  const lake = 1 - smoothstep(2.6, 6, dLake);
  h -= lake * 1.6;

  return { h, trail: dTrail, pad: levelled.open, lake };
}

export const heightAt = (dir: THREE.Vector3) => groundAt(dir).h;

/* ---------- Standing things up ---------- */

const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _z = new THREE.Vector3();

/** Orientation with +Y along `up` and +Z toward `forward` (projected), turned by `yaw`. */
export function orient(up: THREE.Vector3, forward: THREE.Vector3, yaw = 0, out = new THREE.Quaternion()) {
  _z.copy(forward).addScaledVector(up, -forward.dot(up));
  if (_z.lengthSq() < 1e-8) _z.set(1, 0, 0).addScaledVector(up, -up.x);
  _z.normalize();
  if (yaw) _z.applyAxisAngle(up, yaw);
  _x.crossVectors(up, _z).normalize();
  _m.makeBasis(_x, up, _z);
  return out.setFromRotationMatrix(_m);
}

/** World transform for something standing on the ground at a trail spot, facing the trail. */
export function spotTransform(s: Spot, lift = 0) {
  const dir = spotDir(s);
  const fr = trailFrame(s.u);
  const pos = dir.clone().multiplyScalar(RP + heightAt(dir) + lift);
  const facing = s.side === 0 ? fr.forward.clone().negate() : fr.right.clone().multiplyScalar(-Math.sign(s.side));
  const quat = orient(dir, facing, s.yaw ?? 0);
  return { pos, quat, dir };
}

/** Same as spotTransform for any direction (scatter), with a free yaw. */
export function dirTransform(dir: THREE.Vector3, yaw: number, lift = 0) {
  const ref = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const pos = dir.clone().multiplyScalar(RP + heightAt(dir) + lift);
  const quat = orient(dir, ref, yaw);
  return { pos, quat };
}

export function randomDir(r: () => number) {
  const z = r() * 2 - 1;
  const t = r() * Math.PI * 2;
  const s = Math.sqrt(1 - z * z);
  return new THREE.Vector3(s * Math.cos(t), z, s * Math.sin(t));
}

/** Is this spot free for decoration (not on the trail, a pad or under water)? */
export function isOpenGround(dir: THREE.Vector3, trailClear = 2.2) {
  const g = groundAt(dir);
  return g.trail > trailClear && g.pad > 0.98 && g.h > -0.15 && g.lake < 0.05;
}

/* ---------- Grounding things on uneven ground ---------- */

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _s = new THREE.Vector3();

/**
 * Samples the ground over a disc of radius r around `dir`: the lowest and
 * highest point, the height at the centre and the ground's normal.
 */
export function footprint(dir: THREE.Vector3, r: number) {
  _a.set(Math.abs(dir.y) > 0.9 ? 1 : 0, Math.abs(dir.y) > 0.9 ? 0 : 1, 0).cross(dir).normalize();
  _b.crossVectors(dir, _a).normalize();
  const at = (x: number, z: number) => heightAt(_s.copy(dir).multiplyScalar(RP).addScaledVector(_a, x).addScaledVector(_b, z).normalize());
  const center = heightAt(dir);
  let min = center;
  let max = center;
  const ring: number[] = [];
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    const h = at(Math.cos(t) * r, Math.sin(t) * r);
    ring.push(h);
    min = Math.min(min, h);
    max = Math.max(max, h);
  }
  // Slope from opposite ring samples (0/4 along a, 2/6 along b)
  const normal = dir
    .clone()
    .addScaledVector(_a, -(ring[0] - ring[4]) / (2 * r))
    .addScaledVector(_b, -(ring[2] - ring[6]) / (2 * r))
    .normalize();
  return { center, min, max, normal };
}

/**
 * Stand something on the ground so no part of its base floats: it rests on the
 * lowest point under a disc of radius r, sunk a little. With `tilt` > 0 it also
 * leans with the slope (logs, rocks, stumps) instead of standing plumb.
 */
export function groundedTransform(dir: THREE.Vector3, yaw: number, { r = 0.3, sink = 0.03, tilt = 0 } = {}) {
  const f = footprint(dir, Math.max(r, 0.05));
  const up = dir.clone().lerp(f.normal, tilt).normalize();
  const h = THREE.MathUtils.lerp(f.min, f.center, tilt) - sink;
  const ref = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  return { pos: dir.clone().multiplyScalar(RP + h), quat: orient(up, ref, yaw), slope: f.max - f.min };
}

/* ---------- Keeping things out of each other ---------- */

/** Round footprints already taken on the surface, so nothing grows through anything else. */
export class Occupancy {
  private items: { dir: THREE.Vector3; r: number; cos: number }[] = [];
  claim(dir: THREE.Vector3, r: number) {
    this.items.push({ dir, r, cos: Math.cos(r / RP) });
  }
  /** Is a disc of radius r (plus a gap) at `dir` clear of everything claimed? */
  free(dir: THREE.Vector3, r = 0, gap = 0) {
    for (const it of this.items) {
      const c = dir.dot(it.dir);
      if (r === 0 && gap === 0 ? c > it.cos : c > Math.cos((r + it.r + gap) / RP)) return false;
    }
    return true;
  }
}
