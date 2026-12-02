/*
  Modelling kit: organic geometry helpers and a "Kit" that merges a whole
  prop into one mesh per colour (few draw calls, crisp cartoon outlines).
*/
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { noise3, rng } from "./planet";

/* ---------- Organic shapes ---------- */

/** A lumpy, smooth blob: foliage, bushes, clouds, wool, rocks. */
export function blob(radius: number, { detail = 3, amp = 0.18, freq = 1.6, seed = 1, flat = false } = {}) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(radius, detail);
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  g = mergeVertices(g);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const o = seed * 13.37;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    const k = noise3(n.x * freq + o, n.y * freq + o, n.z * freq - o) * 0.75 + noise3(n.x * freq * 2.3 - o, n.y * freq * 2.3, n.z * freq * 2.3 + o) * 0.25;
    v.addScaledVector(n, k * amp * radius);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  if (flat) g = g.toNonIndexed();
  g.computeVertexNormals();
  return withUv(g);
}

/** A tube along a curve whose radius tapers from r0 to r1, with a flared root. */
export function taperedTube(points: THREE.Vector3[], r0: number, r1: number, { radial = 8, segments = 16, flare = 0.5 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, segments, 1, radial, false);
  const p = g.attributes.position as THREE.BufferAttribute;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, c);
    let r = THREE.MathUtils.lerp(r0, r1, t);
    if (t < 0.15) r *= 1 + (1 - t / 0.15) * flare;
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(p, idx).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Lathe from a profile of [radius, height] pairs. */
export function lathe(profile: [number, number][], segments = 24) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

export const roundedBox = (w: number, h: number, d: number, r = 0.08, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, r);

/** A pumpkin: sphere with soft ribs. */
export function pumpkin(r: number) {
  const g = new THREE.SphereGeometry(r, 24, 16);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const lon = Math.atan2(v.z, v.x);
    const rib = 1 - 0.07 * Math.abs(Math.sin(lon * 4));
    p.setXYZ(i, v.x * rib, v.y * 0.72, v.z * rib);
  }
  g.computeVertexNormals();
  return g;
}

export function prism(w: number, h: number, d: number, overhang = 0) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 - overhang, 0);
  s.lineTo(w / 2 + overhang, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
  g.translate(0, 0, -d / 2);
  return g;
}

/* ---------- Kit: build a prop, get one mesh per colour ---------- */

function withUv(g: THREE.BufferGeometry) {
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}

function normalize(g: THREE.BufferGeometry) {
  let out = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(out.attributes)) if (!["position", "normal", "uv"].includes(name)) out.deleteAttribute(name);
  if (!out.attributes.normal) out.computeVertexNormals();
  out = withUv(out);
  out.morphAttributes = {};
  return out;
}

type V3 = [number, number, number];
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();

export function mat(pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 | number = 1) {
  const s = typeof scale === "number" ? [scale, scale, scale] : scale;
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos), _q.setFromEuler(_e.set(...rot)), new THREE.Vector3(...(s as V3)));
}

export class Kit {
  parts = new Map<string, THREE.BufferGeometry[]>();
  /** Optional parent transform applied to everything added (for sub-assemblies). */
  base = new THREE.Matrix4();

  add(color: string, geo: THREE.BufferGeometry, m = new THREE.Matrix4()) {
    const g = normalize(geo).applyMatrix4(new THREE.Matrix4().multiplyMatrices(this.base, m));
    const list = this.parts.get(color) ?? [];
    list.push(g);
    this.parts.set(color, list);
    return this;
  }

  box(color: string, size: V3, pos: V3, rot?: V3, r = 0.04) {
    const geo = r > 0 ? roundedBox(size[0], size[1], size[2], Math.min(r, Math.min(...size) / 2 - 0.001)) : new THREE.BoxGeometry(...size);
    return this.add(color, geo, mat(pos, rot));
  }

  sphere(color: string, r: number, pos: V3, scale: V3 | number = 1, seg = 16) {
    return this.add(color, new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.75))), mat(pos, [0, 0, 0], scale));
  }

  cyl(color: string, rt: number, rb: number, h: number, pos: V3, rot?: V3, seg = 16) {
    return this.add(color, new THREE.CylinderGeometry(rt, rb, h, seg), mat(pos, rot));
  }

  cone(color: string, r: number, h: number, pos: V3, rot?: V3, seg = 16) {
    return this.add(color, new THREE.ConeGeometry(r, h, seg), mat(pos, rot));
  }

  /** Merge into a group: one Mesh per colour. Materials come from the caller. */
  build(material: (color: string) => THREE.Material) {
    const group = new THREE.Group();
    for (const [color, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material(color));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.color = color;
      group.add(mesh);
    }
    return group;
  }

  private mergedCache: { geometry: THREE.BufferGeometry | null; separate: { color: string; geometry: THREE.BufferGeometry }[] } | null = null;

  /**
   * The whole prop as ONE geometry with per-vertex colours: one draw call
   * (plus one for its outline and one for its shadow) instead of one per colour.
   * Colours listed in `keep` stay as separate geometries (e.g. window glass,
   * whose material lights up at dusk).
   */
  merged(keep: readonly string[] = []) {
    if (this.mergedCache) return this.mergedCache;
    const all: THREE.BufferGeometry[] = [];
    const separate: { color: string; geometry: THREE.BufferGeometry }[] = [];
    const c = new THREE.Color();
    for (const [color, list] of this.parts) {
      const g = mergeGeometries(list, false);
      if (!g) continue;
      if (keep.includes(color)) {
        g.computeBoundingSphere();
        separate.push({ color, geometry: g });
        continue;
      }
      c.set(color);
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = c.r;
        arr[i * 3 + 1] = c.g;
        arr[i * 3 + 2] = c.b;
      }
      g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
      all.push(g);
    }
    const geometry = all.length ? mergeGeometries(all, false) : null;
    geometry?.computeBoundingSphere();
    this.mergedCache = { geometry, separate };
    return this.mergedCache;
  }

  /** Merged geometries per colour (for instancing a prop many times). */
  geometries() {
    const out: { color: string; geometry: THREE.BufferGeometry }[] = [];
    for (const [color, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      if (merged) {
        merged.computeBoundingSphere();
        out.push({ color, geometry: merged });
      }
    }
    return out;
  }
}

export { rng };
