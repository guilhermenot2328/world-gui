import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Outlines } from "@react-three/drei";
import { C } from "./palette";
import {
  PATH_WIDTH,
  RP,
  WATER,
  fbm,
  groundAt,
  heightAt,
  rng,
  trail,
  trailFrame,
} from "./planet";
import { layout } from "./layout";
import { Kit, blob, mat, taperedTube } from "./geo";
import { INK, Instances, KitInstances, toon } from "./toon";
import { journey } from "./state";

/* =========================================================
   Ground, water, sky glow and the trail
   ========================================================= */

function useTerrain() {
  return useMemo(() => {
    let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 60);
    g.deleteAttribute("normal");
    g.deleteAttribute("uv");
    g = mergeVertices(g);
    const p = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    const dir = new THREE.Vector3();
    const col = new THREE.Color();
    const tmp = new THREE.Color();
    const grassA = new THREE.Color(C.grass500);
    const grassB = new THREE.Color(C.grass300);
    const grassC = new THREE.Color(C.grass700);
    const sand = new THREE.Color(C.peach);
    const lilac = new THREE.Color(C.lilac300);
    const snow = new THREE.Color(C.snow);
    const soil = new THREE.Color(C.soil500);

    for (let i = 0; i < p.count; i++) {
      dir.fromBufferAttribute(p, i).normalize();
      const gr = groundAt(dir);
      const r = RP + gr.h;
      p.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);

      // Meadow colours: soft patches of two greens, darker in hollows
      const patch = fbm(dir, 3.2, 2);
      col.copy(grassA).lerp(grassB, THREE.MathUtils.smoothstep(patch, -0.1, 0.45));
      col.lerp(grassC, THREE.MathUtils.smoothstep(-patch, 0.35, 0.7) * 0.6);
      // Worn grass next to the trail
      col.lerp(tmp.set(C.paper2), (1 - THREE.MathUtils.smoothstep(gr.trail, PATH_WIDTH * 0.6, PATH_WIDTH * 1.6)) * 0.35);
      // Mountains: lilac slopes, snowy tops
      col.lerp(lilac, THREE.MathUtils.smoothstep(gr.h, 1.9, 2.6));
      col.lerp(snow, THREE.MathUtils.smoothstep(gr.h, 3.3, 3.6));
      // Lake shore and bed
      if (gr.lake > 0.02) {
        col.lerp(sand, THREE.MathUtils.smoothstep(gr.h, 0.15, -0.25));
        col.lerp(soil, THREE.MathUtils.smoothstep(gr.h, -0.6, -1.1));
      }
      col.toArray(colors, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
}

function useTrailRibbon() {
  return useMemo(() => {
    const n = trail.dirs.length;
    const pos = new Float32Array(n * 2 * 3);
    const colors = new Float32Array(n * 2 * 3);
    const idx: number[] = [];
    const fr = trailFrame(0);
    const a = new THREE.Vector3();
    const edge = new THREE.Color(C.soil300);
    const mid = new THREE.Color("#f2c88e");
    for (let i = 0; i < n; i++) {
      trailFrame(i / (n - 1), fr);
      // Width breathes a little so it reads as a trodden path, not a road
      const w = PATH_WIDTH * (0.5 + 0.08 * fbm(fr.dir, 9, 1));
      for (let s = 0; s < 2; s++) {
        a.copy(fr.dir).multiplyScalar(RP).addScaledVector(fr.right, s === 0 ? -w : w).normalize();
        a.multiplyScalar(RP + heightAt(a) + 0.05);
        a.toArray(pos, (i * 2 + s) * 3);
        (s === 0 ? edge : mid).clone().lerp(mid, 0.55).toArray(colors, (i * 2 + s) * 3);
      }
      if (i < n - 1) {
        const k = i * 2;
        idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, []);
}

const atmosphereShader = {
  uniforms: { uColor: { value: new THREE.Color("#bdefff") }, uOpacity: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vView = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      float rim = 1.0 - abs(dot(vNormal, vView));
      float a = pow(rim, 3.0) * 0.9 * uOpacity;
      gl_FragColor = vec4(uColor, a);
    }
  `,
};

function Water() {
  const mat = useMemo(() => {
    const m = toon(C.water).clone();
    m.transparent = true;
    m.opacity = 0.92;
    return m;
  }, []);
  return (
    <mesh material={mat} receiveShadow>
      <sphereGeometry args={[WATER, 96, 64]} />
    </mesh>
  );
}

export function Ground() {
  const terrain = useTerrain();
  const ribbon = useTrailRibbon();
  const atmo = useMemo(
    () => new THREE.ShaderMaterial({ ...atmosphereShader, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending }),
    [],
  );
  // The glow only makes sense from space; it would draw a band across the sky on the ground
  useFrame(() => {
    const o = THREE.MathUtils.smoothstep(journey.macro, 0.35, 0.8);
    atmo.uniforms.uOpacity.value = o;
    atmo.visible = o > 0.01;
  });
  return (
    <group>
      <mesh geometry={terrain} material={toon("#ffffff", { vertexColors: true })} receiveShadow>
        <Outlines thickness={INK.bold} color={C.ink} />
      </mesh>
      <mesh geometry={ribbon} material={toon("#ffffff", { vertexColors: true, side: THREE.DoubleSide })} receiveShadow />
      <Water />
      <mesh material={atmo} scale={1.16}>
        <sphereGeometry args={[RP, 64, 48]} />
      </mesh>
    </group>
  );
}

/* =========================================================
   Vegetation and rocks, scattered over the whole planet
   ========================================================= */

function treeKit(kind: "round" | "pine" | "candy" | "fruit", canopy: string, seed: number) {
  const k = new Kit();
  const r = rng(seed);
  if (kind === "pine") {
    k.add(C.woodDark, taperedTube([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 0.7, 0), new THREE.Vector3(0.03, 1.3, 0)], 0.18, 0.1, { flare: 0.6 }));
    [
      [1.0, 1.05, 0.75],
      [0.82, 1.65, 0.72],
      [0.6, 2.2, 0.7],
      [0.38, 2.68, 0.85],
    ].forEach(([rad, y, sy], i) => k.add(canopy, blob(rad, { detail: 2, amp: 0.16, seed: seed + i }), mat([0, y, 0], [0, 0, 0], [1, sy, 1])));
    return k;
  }
  const lean = (r() - 0.5) * 0.3;
  k.add(
    C.wood,
    taperedTube(
      [new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(lean * 0.5, 0.8, 0.05), new THREE.Vector3(lean, 1.7, -0.05)],
      kind === "candy" ? 0.15 : 0.22,
      0.1,
      { flare: 0.8 },
    ),
  );
  // Two branches reaching into the crown
  for (const s of [-1, 1]) {
    k.add(
      C.wood,
      taperedTube([new THREE.Vector3(lean * 0.5, 1.05, 0), new THREE.Vector3(lean * 0.5 + s * 0.45, 1.5, 0.1 * s), new THREE.Vector3(lean * 0.5 + s * 0.75, 1.85, 0.15 * s)], 0.09, 0.04, {
        flare: 0,
        radial: 6,
        segments: 8,
      }),
    );
  }
  const crown: [number, number, number, number][] =
    kind === "candy"
      ? [
          [1.15, lean, 2.5, 0],
          [0.7, lean + 0.7, 2.2, 0.3],
          [0.65, lean - 0.7, 2.3, -0.3],
        ]
      : [
          [0.95, lean, 2.35, 0],
          [0.7, lean + 0.7, 2.05, 0.25],
          [0.68, lean - 0.65, 2.1, -0.25],
          [0.55, lean + 0.1, 2.95, 0.1],
        ];
  crown.forEach(([rad, x, y, z], i) => k.add(canopy, blob(rad, { detail: 2, amp: 0.2, seed: seed * 7 + i }), mat([x, y, z])));
  if (kind === "fruit") {
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2;
      const y = 1.9 + r() * 1.1;
      const rad = 0.85 + r() * 0.15;
      k.sphere(i % 3 ? C.berry500 : C.orange, 0.11, [lean + Math.cos(a) * rad, y, Math.sin(a) * rad], 1, 10);
    }
  }
  return k;
}

function bushKit(seed: number, flowers: string | null) {
  const k = new Kit();
  const r = rng(seed);
  const parts: [number, number, number, number][] = [
    [0.55, 0, 0.35, 0],
    [0.42, 0.5, 0.25, 0.1],
    [0.4, -0.45, 0.25, -0.1],
  ];
  parts.forEach(([rad, x, y, z], i) => k.add(i ? C.grass500 : C.grass700, blob(rad, { detail: 2, amp: 0.22, seed: seed + i }), mat([x, y, z])));
  if (flowers) {
    for (let i = 0; i < 7; i++) {
      const a = r() * Math.PI * 2;
      k.sphere(flowers, 0.07, [Math.cos(a) * 0.5, 0.45 + r() * 0.3, Math.sin(a) * 0.45], 1, 8);
    }
  }
  return k;
}

function rockKit(seed: number) {
  const k = new Kit();
  k.add(C.stone, blob(0.6, { detail: 1, amp: 0.3, seed, flat: true }), mat([0, 0.15, 0], [0, 0, 0], [1, 0.6, 0.9]));
  k.add(C.stoneDark, blob(0.3, { detail: 1, amp: 0.3, seed: seed + 3, flat: true }), mat([0.55, 0.05, 0.2], [0, 0, 0], [1, 0.7, 1]));
  return k;
}

const TREE_TYPES: { kind: "round" | "pine" | "candy" | "fruit"; canopy: string }[] = [
  // (TREE_KINDS in layout.ts must match this list's length)
  { kind: "round", canopy: C.grass500 },
  { kind: "round", canopy: C.sage },
  { kind: "pine", canopy: C.moss },
  { kind: "pine", canopy: C.teal },
  { kind: "candy", canopy: C.berry300 },
  { kind: "candy", canopy: C.lilac300 },
  { kind: "fruit", canopy: C.grass500 },
  { kind: "round", canopy: C.peach },
];

/** Grass blades sway in the wind (vertex shader patch keeps toon lighting). */
function useGrassMaterial() {
  return useMemo(() => {
    const m = new THREE.MeshToonMaterial({ color: "#ffffff", gradientMap: toon(C.grass500).gradientMap, side: THREE.DoubleSide });
    const uniforms = { uTime: { value: 0 } };
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           #ifdef USE_INSTANCING
             float seed = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5 + instanceMatrix[3].y * 0.3;
           #else
             float seed = 0.0;
           #endif
           transformed.x += sin(uTime * 1.8 + seed) * 0.12 * position.y;
           transformed.z += cos(uTime * 1.3 + seed) * 0.06 * position.y;`,
        );
    };
    return { material: m, uniforms };
  }, []);
}

export function Vegetation() {
  const data = useMemo(() => {
    const L = layout();
    const petalColors = [C.berry500, C.sun500, C.paper, C.lilac500, C.berry300, C.orange].map((c) => new THREE.Color(c));
    const greens = [C.grass500, C.grass700, C.grass300, C.mint].map((c) => new THREE.Color(c));
    const treeMats = L.trees;
    const bushMats = L.bushes;
    const rockMats = L.rocks;
    const stems = L.flowers;
    const heads = L.flowers;
    const headColors = L.flowerPick.map((k) => petalColors[Math.floor(k * petalColors.length)]);
    const blades = L.blades;
    const bladeColors = L.bladePick.map((k) => greens[Math.floor(k * greens.length)]);
    const pebbles = L.pebbles;

    const trees = TREE_TYPES.map((t, i) => treeKit(t.kind, t.canopy, 10 + i));
    const bushes = [bushKit(3, null), bushKit(5, C.berry500), bushKit(8, C.paper)];
    const rocks = [rockKit(4), rockKit(9)];

    const stemGeo = new THREE.CylinderGeometry(0.018, 0.025, 0.42, 5).translate(0, 0.21, 0);
    // A five-petal flower head: a pentagonal disc with soft, cheap geometry
    const headGeo = new THREE.CylinderGeometry(0.14, 0.1, 0.04, 5).translate(0, 0.44, 0);
    const centerGeo = new THREE.SphereGeometry(0.05, 8, 6).translate(0, 0.46, 0);
    const bladeGeo = new THREE.ConeGeometry(0.045, 0.42, 3, 1, true).translate(0, 0.19, 0);
    const pebbleGeo = blob(1, { detail: 1, amp: 0.25, seed: 2, flat: true });

    return { treeMats, bushMats, rockMats, stems, heads, headColors, blades, bladeColors, pebbles, trees, bushes, rocks, stemGeo, headGeo, centerGeo, bladeGeo, pebbleGeo };
  }, []);

  const grass = useGrassMaterial();
  const headMat = useMemo(() => toon("#ffffff"), []);
  useFrame((state) => {
    grass.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <group>
      {data.trees.map((kit, i) => (
        <KitInstances key={`t${i}`} kit={kit} matrices={data.treeMats[i]} />
      ))}
      {data.bushes.map((kit, i) => (
        <KitInstances key={`b${i}`} kit={kit} matrices={data.bushMats[i]} />
      ))}
      {data.rocks.map((kit, i) => (
        <KitInstances key={`r${i}`} kit={kit} matrices={data.rockMats[i]} />
      ))}
      <Instances geometry={data.stemGeo} material={toon(C.grass700)} matrices={data.stems} outline={false} shadow={false} />
      <Instances geometry={data.headGeo} material={headMat} matrices={data.heads} colors={data.headColors} outline={INK.thin} shadow={false} />
      <Instances geometry={data.centerGeo} material={toon(C.sun500)} matrices={data.heads} outline={false} shadow={false} />
      <Instances geometry={data.bladeGeo} material={grass.material} matrices={data.blades} colors={data.bladeColors} outline={false} shadow={false} />
      <Instances geometry={data.pebbleGeo} material={toon(C.paper2)} matrices={data.pebbles} outline={INK.thin} shadow={false} />
    </group>
  );
}
