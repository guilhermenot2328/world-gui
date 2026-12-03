/*
  Where every scattered thing goes: cottages, trees, bushes, rocks, haystacks,
  logs, stumps, mushrooms, lanterns, flowers, grass and pebbles.

  One pass, in order of size, so nothing grows through anything else: each
  item claims its footprint and later items keep clear of it. Everything is
  grounded on the lowest point under its base, so nothing floats on a slope.
  Pure math (no React), computed once and shared by the components.
*/
import * as THREE from "three";
import {
  FOOTPRINTS,
  MEADOWS,
  Occupancy,
  PATH_WIDTH,
  RP,
  groundAt,
  groundedTransform,
  heightAt,
  isOpenGround,
  orient,
  randomDir,
  rng,
  trailFrame,
  trail,
} from "./planet";
import { SHOTS } from "./journey";

export const TREE_KINDS = 8;

const m4 = (t: { pos: THREE.Vector3; quat: THREE.Quaternion }, s: number | [number, number, number]) =>
  new THREE.Matrix4().compose(t.pos, t.quat, Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));

/** Grass and flowers may grow closer to buildings than trees, but never on the trail, a footprint or in the lake. */
function isGrassy(dir: THREE.Vector3, trailClear: number) {
  const g = groundAt(dir);
  return g.trail > trailClear && g.pad > 0.35 && g.h > -0.15 && g.lake < 0.05;
}

function build() {
  const r = rng(404);
  /** Big things keep this much room around them (crowns, roofs). */
  const space = new Occupancy();
  /** What grass and flowers must not grow through (trunks, walls, rocks, logs…). */
  const solid = new Occupancy();

  for (const f of FOOTPRINTS) {
    space.claim(f.dir, f.r);
    solid.claim(f.dir, f.r);
  }
  for (const m of Object.values(MEADOWS)) space.claim(m.dir, m.r);
  // Keep the line between Guilherme and the camera clear at every station,
  // so no tree or boulder ends up in front of the lens
  Object.values(trail.stationU).forEach((u, i) => {
    const shot = SHOTS[i];
    if (!shot || i === 0) return;
    const fr = trailFrame(u);
    for (let k = 0.35; k <= 1.45; k += 0.15) {
      const d = fr.dir.clone().multiplyScalar(RP).addScaledVector(fr.forward, -shot.back * k).addScaledVector(fr.right, shot.side * k).normalize();
      space.claim(d, 1.8 + 1.4 * k);
    }
  });

  const pick = (clear: number, maxH: number, tries = 80) => {
    for (let i = 0; i < tries; i++) {
      const d = randomDir(r);
      if (isOpenGround(d, clear) && heightAt(d) < maxH) return d;
    }
    return null;
  };

  /* ----- Lanterns along the trail, alternating sides ----- */
  const lanterns: THREE.Matrix4[] = [];
  const lamps: THREE.Matrix4[] = [];
  const every = 9 / trail.total;
  for (let u = 0.02, i = 0; u < 0.995; u += every, i++) {
    const fr = trailFrame(u);
    const side = i % 2 ? 1 : -1;
    const d = fr.dir.clone().multiplyScalar(RP).addScaledVector(fr.right, side * (PATH_WIDTH * 0.8 + 0.35)).normalize();
    if (!space.free(d, 0.15, 0.25)) continue; // a building, bench or lamp is already here
    const facing = fr.right.clone().multiplyScalar(-side);
    const t = groundedTransform(d, 0, { r: 0.12, sink: 0.06 });
    // Local +X (the lantern arm) must point over the trail: choose +Z = facing × up
    const q = orient(d, new THREE.Vector3().crossVectors(facing, d));
    lanterns.push(m4({ pos: t.pos, quat: q }, 1));
    lamps.push(m4({ pos: new THREE.Vector3(0.34, 1.12, 0).applyQuaternion(q).add(t.pos), quat: q }, 1));
    space.claim(d, 0.4);
    solid.claim(d, 0.12);
  }

  /* ----- Far-away cottages, on fairly level ground ----- */
  const cottages: THREE.Matrix4[][] = [[], [], []];
  for (let i = 0, made = 0; i < 600 && made < 9; i++) {
    const d = pick(7, 1.2);
    if (!d || !space.free(d, 1.3, 0.6)) continue;
    const t = groundedTransform(d, r() * 6.28, { r: 0.85, sink: 0.04 });
    if (t.slope > 0.45) continue;
    cottages[made % 3].push(m4(t, 0.9 + r() * 0.35));
    space.claim(d, 1.3);
    solid.claim(d, 1.0);
    made++;
  }

  /* ----- Trees: crowns don't overlap each other or a roof ----- */
  const trees: THREE.Matrix4[][] = Array.from({ length: TREE_KINDS }, () => []);
  for (let i = 0, made = 0; i < 1400 && made < 85; i++) {
    const d = pick(3.4, 2.2, 1);
    if (!d) continue;
    const s = 0.75 + r() * 0.55;
    const crown = 1.05 * s;
    if (!space.free(d, crown, 0.15)) continue;
    const kind = Math.floor(r() * TREE_KINDS);
    trees[kind].push(m4(groundedTransform(d, r() * 6.28, { r: 0.28 * s, sink: 0.1 }), s));
    space.claim(d, crown);
    solid.claim(d, 0.3 * s);
    made++;
  }

  /* ----- Haystacks, logs, stumps and mushrooms ----- */
  const props = (n: number, clear: number, size: () => number, foot: number, opts: { sink: number; tilt: number }) => {
    const out: THREE.Matrix4[] = [];
    for (let i = 0, made = 0; i < n * 12 && made < n; i++) {
      const d = pick(clear, 1.8, 1);
      if (!d) continue;
      const s = size();
      if (!space.free(d, foot * s, 0.1)) continue;
      out.push(m4(groundedTransform(d, r() * 6.28, { r: foot * s * 0.8, ...opts }), s));
      space.claim(d, foot * s);
      solid.claim(d, foot * s * 0.9);
      made++;
    }
    return out;
  };
  const hay = props(12, 3.2, () => 0.8 + r() * 0.5, 0.8, { sink: 0.06, tilt: 0 });
  const logs = props(14, 3, () => 0.8 + r() * 0.4, 0.8, { sink: 0.05, tilt: 1 });
  const stumps = props(18, 2.6, () => 0.8 + r() * 0.5, 0.42, { sink: 0.05, tilt: 0.6 });
  const mushA = props(26, 2.2, () => 0.9 + r() * 0.8, 0.3, { sink: 0.02, tilt: 0.6 });
  const mushB = props(22, 2.2, () => 0.8 + r() * 0.7, 0.3, { sink: 0.02, tilt: 0.6 });
  // Little scenes that make the planet feel lived in
  const wheelbarrows = props(6, 2.8, () => 0.9 + r() * 0.2, 0.85, { sink: 0.03, tilt: 0.6 });
  const picnics = props(4, 3.2, () => 0.95 + r() * 0.15, 1.0, { sink: 0.0, tilt: 1 });
  const birdhouses = props(8, 2.6, () => 0.9 + r() * 0.25, 0.3, { sink: 0.08, tilt: 0 });
  const pumpkinPatches = props(8, 2.6, () => 0.85 + r() * 0.35, 0.75, { sink: 0.04, tilt: 0.6 });
  const cairns = props(7, 2.6, () => 0.8 + r() * 0.4, 0.38, { sink: 0.04, tilt: 0.5 });

  /* ----- Bushes and rocks fill the gaps ----- */
  const bushes: THREE.Matrix4[][] = [[], [], []];
  const rocks: THREE.Matrix4[][] = [[], []];
  for (let i = 0; i < 700; i++) {
    const d = randomDir(r);
    if (!isOpenGround(d, 2)) continue;
    const roll = r();
    if (roll < 0.62) {
      const s = 0.7 + r() * 0.6;
      if (!isOpenGround(d, 1.4 + 0.85 * s) || !space.free(d, 0.85 * s, 0)) continue;
      bushes[Math.floor(r() * 3)].push(m4(groundedTransform(d, r() * 6.28, { r: 0.6 * s, sink: 0.08, tilt: 0.3 }), s));
      space.claim(d, 0.85 * s);
      solid.claim(d, 0.7 * s);
    } else if (roll < 0.85) {
      const s = 0.6 + r() * 0.9;
      // Big boulders stay well back from the trail, where they'd block the view
      if (!isOpenGround(d, 1.4 + 1.6 * s) || !space.free(d, 0.7 * s, 0)) continue;
      rocks[Math.floor(r() * 2)].push(m4(groundedTransform(d, r() * 6.28, { r: 0.55 * s, sink: 0.12, tilt: 0.7 }), s));
      space.claim(d, 0.7 * s);
      solid.claim(d, 0.65 * s);
    }
  }

  /* ----- Flowers and grass, denser near the trail where the camera is ----- */
  const nearTrail = (k: number) => {
    const fr = trailFrame(r());
    const side = (r() < 0.5 ? -1 : 1) * (PATH_WIDTH * 0.75 + r() * k);
    return fr.dir.clone().multiplyScalar(RP).addScaledVector(fr.right, side).addScaledVector(fr.forward, (r() - 0.5) * 2).normalize();
  };
  const flowers: THREE.Matrix4[] = [];
  const flowerPick: number[] = [];
  for (let i = 0; i < 900; i++) {
    const d = i < 650 ? nearTrail(7) : randomDir(r);
    if (!isGrassy(d, PATH_WIDTH * 0.7) || !solid.free(d, 0.15)) continue;
    flowers.push(m4(groundedTransform(d, r() * 6.28, { r: 0.08, sink: 0.04 }), 0.7 + r() * 0.6));
    flowerPick.push(r());
  }
  const blades: THREE.Matrix4[] = [];
  const bladePick: number[] = [];
  for (let i = 0; i < 9000; i++) {
    const d = i < 6500 ? nearTrail(9) : randomDir(r);
    if (!isGrassy(d, PATH_WIDTH * 0.62) || !solid.free(d)) continue;
    blades.push(
      new THREE.Matrix4().compose(
        d.clone().multiplyScalar(RP + heightAt(d) - 0.04),
        orient(d, new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5), r() * 6.28),
        new THREE.Vector3(1, 0.6 + r() * 0.9, 1),
      ),
    );
    bladePick.push(r());
  }

  /* ----- Pebbles along the trail edges ----- */
  const pebbles: THREE.Matrix4[] = [];
  for (let i = 0; i < 380; i++) {
    const fr = trailFrame(r());
    const side = (r() < 0.5 ? -1 : 1) * PATH_WIDTH * (0.5 + r() * 0.12);
    const d = fr.dir.clone().multiplyScalar(RP).addScaledVector(fr.right, side).normalize();
    const s = 0.05 + r() * 0.06;
    pebbles.push(m4(groundedTransform(d, r() * 6.28, { r: s, sink: 0.02, tilt: 1 }), [s * 1.3, s * 0.7, s]));
  }

  return { lanterns, lamps, cottages, trees, hay, logs, stumps, mushA, mushB, wheelbarrows, picnics, birdhouses, pumpkinPatches, cairns, bushes, rocks, flowers, flowerPick, blades, bladePick, pebbles };
}

let cached: ReturnType<typeof build> | null = null;
/** The scattered layout of the planet (computed once). */
export function layout() {
  return (cached ??= build());
}
