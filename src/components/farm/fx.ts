/*
  Small interaction effects shared by the whole scene:
  a hover label that follows the cursor, speech bubbles anchored in 3D,
  and particle bursts on click. The scene emits, the HTML overlay draws.
*/
import * as THREE from "three";

/** Hover label next to the cursor ("Windmill — click to spin"). null hides it. */
export function tip(text: string | null, x = 0, y = 0) {
  window.dispatchEvent(new CustomEvent("farm:tip", { detail: { text, x, y } }));
}

const _v = new THREE.Vector3();

/** A speech bubble above a point in the world, shown for a moment. */
export function say(point: THREE.Vector3, camera: THREE.Camera, text: string) {
  _v.copy(point).project(camera);
  const x = ((_v.x + 1) / 2) * window.innerWidth;
  const y = ((1 - _v.y) / 2) * window.innerHeight;
  window.dispatchEvent(new CustomEvent("farm:say", { detail: { text, x, y } }));
}

/* ---------- Particle bursts ---------- */

export type Burst = { point: THREE.Vector3; up: THREE.Vector3; colors: string[]; count: number };
const queue: Burst[] = [];

/** Pop a little shower of petals/sparkles at a point. */
export function burst(point: THREE.Vector3, colors: string[] = ["#ffe2a3", "#f5bccb", "#fbf3e4"], count = 16) {
  queue.push({ point: point.clone(), up: point.clone().normalize(), colors, count });
}

export function drainBursts() {
  return queue.splice(0, queue.length);
}

/* ---------- Dust kicked up by footsteps ---------- */

export type Puff = { point: THREE.Vector3; up: THREE.Vector3 };
const puffs: Puff[] = [];

/** A small puff of dust where a foot lands. */
export function dust(point: THREE.Vector3, up: THREE.Vector3) {
  if (puffs.length < 12) puffs.push({ point: point.clone(), up: up.clone() });
}

export function drainDust() {
  return puffs.splice(0, puffs.length);
}
