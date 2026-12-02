import * as THREE from "three";

/** Live journey state, written once per frame by the scene and read by everyone else. */
export const journey = {
  /** Eased station position, 0..LAST. */
  position: 0,
  /** Where Guilherme is on the trail, 0..1 along its length. */
  u: 0,
  /** Signed walking speed in world units per second (> 0 forward). */
  speed: 0,
  /** Seconds since the walk stopped. */
  idle: 0,
  /** 1 = seen from space, 0 = following Guilherme on the trail. */
  macro: 1,
  /** True once the 3D scene is running; the HTML overlay then follows its smoothed position. */
  live: false,
  /** Where Guilherme stands right now (world space) and his frame. */
  pos: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0),
  forward: new THREE.Vector3(0, 0, -1),
  right: new THREE.Vector3(1, 0, 0),
  /** Current camera position, so Guilherme can turn to look at it. */
  camera: new THREE.Vector3(),
};

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Loading progress, reported to the HTML loader. */
export function reportProgress(value: number, label: string) {
  window.dispatchEvent(new CustomEvent("farm:progress", { detail: { value, label } }));
}
