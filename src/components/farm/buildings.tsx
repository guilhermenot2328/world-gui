import { useMemo, useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Interactive } from "./Interactive";
import { say } from "./fx";

/** Speech bubble a little above where you clicked. */
const sayAbove = (e: ThreeEvent<MouseEvent>, text: string, h = 1.2) =>
  say(e.point.clone().addScaledVector(e.point.clone().normalize(), h), e.camera, text);
import { Kit, blob, lathe, mat, prism, pumpkin, roundedBox, taperedTube } from "./geo";
import { INK, KitView, M, labelTexture, toon } from "./toon";
import { C } from "./palette";
import { lanternGlass } from "./daylight";
import { LANDMARKS, rng, spotTransform, trail, type Spot } from "./planet";

/** Stands its children on the planet at a trail spot, facing the trail. */
export function Place({ spot, lift = 0, children }: { spot: Spot; lift?: number; children: ReactNode }) {
  const t = useMemo(() => spotTransform(spot, lift), [spot, lift]);
  return (
    <group position={t.pos} quaternion={t.quat} scale={spot.scale ?? 1}>
      {children}
    </group>
  );
}

const DARK_ROOF = "#5b4a7a";

/* =========================================================
   Gate at the start of the trail
   ========================================================= */

export function Gate() {
  const kit = useMemo(() => {
    const k = new Kit();
    for (const x of [-1.6, 1.6]) {
      k.add(C.wood, taperedTube([new THREE.Vector3(x, -0.2, 0), new THREE.Vector3(x * 1.02, 1.4, 0), new THREE.Vector3(x, 2.9, 0)], 0.17, 0.14, { flare: 0.4 }));
      k.add(C.stone, blob(0.35, { detail: 1, amp: 0.3, seed: x > 0 ? 3 : 5, flat: true }), mat([x, 0.1, 0], [0, 0, 0], [1.2, 0.6, 1.2]));
    }
    k.add(C.woodDark, taperedTube([new THREE.Vector3(-2, 2.75, 0), new THREE.Vector3(0, 2.92, 0), new THREE.Vector3(2, 2.75, 0)], 0.14, 0.14, { flare: 0 }));
    for (const x of [-0.8, 0.8]) k.cyl(C.ink, 0.012, 0.012, 0.32, [x, 2.55, 0], [0, 0, 0], 4);
    k.box(C.woodLight, [2.2, 0.62, 0.1], [0, 2.1, 0], [0, 0, 0], 0.05);
    // Climbing flowers on the posts
    const r = rng(77);
    for (let i = 0; i < 14; i++) {
      const x = (i % 2 ? 1.6 : -1.6) + (r() - 0.5) * 0.25;
      k.add(C.grass500, blob(0.13, { detail: 1, amp: 0.2, seed: i }), mat([x, 0.5 + r() * 2.2, (r() - 0.5) * 0.3]));
      if (i % 3 === 0) k.sphere(C.berry500, 0.06, [x, 0.6 + r() * 2.1, 0.15], 1, 8);
    }
    return k;
  }, []);
  const sign = useMemo(() => labelTexture("GUILHERME'S FARM", { w: 1024, h: 256, bg: C.woodLight, size: 104 }), []);
  return (
    <Interactive hoverScale={0.03} label="Guilherme's Farm" onHit={(e) => sayAbove(e, "Welcome. Follow the trail.", 0.8)}>
      <KitView kit={kit} />
      <mesh position={[0, 2.1, 0.056]}>
        <planeGeometry args={[2.1, 0.52]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.1, -0.056]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[2.1, 0.52]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </Interactive>
  );
}

/* =========================================================
   01 · About — the farmhouse
   ========================================================= */

function farmhouseKit() {
  const k = new Kit();
  const W = 3.2;
  const D = 2.7;
  const H = 2.1;
  // Stone foundation
  const r = rng(12);
  k.box(C.stoneDark, [W + 0.2, 0.32, D + 0.2], [0, 0.12, 0], undefined, 0.08);
  for (let i = 0; i < 22; i++) {
    const side = i % 4;
    const t = (r() - 0.5) * (side < 2 ? W : D);
    const pos: [number, number, number] = side === 0 ? [t, 0.15, D / 2 + 0.12] : side === 1 ? [t, 0.15, -D / 2 - 0.12] : side === 2 ? [W / 2 + 0.12, 0.15, t] : [-W / 2 - 0.12, 0.15, t];
    k.add(C.stone, blob(0.17, { detail: 1, amp: 0.25, seed: i, flat: true }), mat(pos, [0, 0, 0], [1.3, 0.8, 0.7]));
  }
  // Walls with siding
  k.box(C.paper, [W, H, D], [0, 0.3 + H / 2, 0], undefined, 0.04);
  for (let y = 0.55; y < 0.3 + H - 0.1; y += 0.26) {
    k.box(C.paper2, [W + 0.02, 0.05, 0.03], [0, y, D / 2 + 0.005], undefined, 0);
    k.box(C.paper2, [0.03, 0.05, D + 0.02], [W / 2 + 0.005, y, 0], undefined, 0);
    k.box(C.paper2, [0.03, 0.05, D + 0.02], [-W / 2 - 0.005, y, 0], undefined, 0);
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(C.woodLight, [0.14, H, 0.14], [x * W / 2, 0.3 + H / 2, z * D / 2], undefined, 0.03);
  // Roof (gable along X) with shingle rows and a ridge
  const roofH = 1.55;
  k.add(C.berry500, prism(W + 0.1, roofH, D + 0.5, 0.35), mat([0, 0.3 + H, 0]));
  const slope = Math.atan2(roofH, (W + 0.8) / 2);
  for (const s of [-1, 1]) {
    for (let i = 1; i < 4; i++) {
      const t = i / 4;
      const x = s * ((W + 0.8) / 2) * (1 - t);
      const y = 0.3 + H + roofH * t;
      k.box("#e0557a", [0.06, 0.07, D + 0.52], [x + s * 0.03, y + 0.03, 0], [0, 0, -s * slope], 0.02);
    }
  }
  k.cyl("#e0557a", 0.1, 0.1, D + 0.6, [0, 0.3 + H + roofH + 0.02, 0], [Math.PI / 2, 0, 0], 10);
  // Round attic window on the gable
  k.add(C.woodLight, new THREE.TorusGeometry(0.28, 0.06, 8, 20), mat([0, 0.3 + H + 0.62, D / 2 + 0.27]));
  k.cyl(C.glass, 0.26, 0.26, 0.04, [0, 0.3 + H + 0.62, D / 2 + 0.25], [Math.PI / 2, 0, 0], 20);
  // Door, frame, step
  k.box(C.woodLight, [0.95, 1.5, 0.08], [0, 0.3 + 0.78, D / 2 + 0.02], undefined, 0.03);
  // Dark doorway behind the door (the door itself is animated, see Farmhouse)
  k.box(C.ink, [0.74, 1.36, 0.04], [0, 0.3 + 0.72, D / 2 + 0.045], undefined, 0);
  k.box(C.stone, [1.2, 0.18, 0.5], [0, 0.09, D / 2 + 0.4], undefined, 0.05);
  // Windows with shutters and flower boxes
  for (const x of [-1, 1]) {
    const wx = x * 1.05;
    const wy = 1.35;
    k.box(C.woodLight, [0.72, 0.72, 0.06], [wx, wy, D / 2 + 0.02], undefined, 0.02);
    k.box(C.glass, [0.58, 0.58, 0.06], [wx, wy, D / 2 + 0.04], undefined, 0.02);
    k.box(C.paper, [0.04, 0.58, 0.03], [wx, wy, D / 2 + 0.08], undefined, 0);
    k.box(C.paper, [0.58, 0.04, 0.03], [wx, wy, D / 2 + 0.08], undefined, 0);
    for (const s of [-1, 1]) k.box(C.lilac500, [0.22, 0.7, 0.05], [wx + s * 0.48, wy, D / 2 + 0.05], undefined, 0.02);
    k.box(C.wood, [0.76, 0.16, 0.2], [wx, wy - 0.45, D / 2 + 0.12], undefined, 0.03);
    for (let i = 0; i < 4; i++) k.sphere([C.berry500, C.sun500, C.paper, C.lilac500][i], 0.07, [wx - 0.27 + i * 0.18, wy - 0.33, D / 2 + 0.15], 1, 8);
    k.add(C.grass500, blob(0.16, { detail: 1, amp: 0.2, seed: x + 4 }), mat([wx, wy - 0.38, D / 2 + 0.12], [0, 0, 0], [2.2, 0.6, 0.8]));
  }
  // Side windows
  for (const s of [-1, 1]) {
    k.box(C.woodLight, [0.06, 0.66, 0.66], [s * (W / 2 + 0.02), 1.4, 0], undefined, 0.02);
    k.box(C.glass, [0.06, 0.52, 0.52], [s * (W / 2 + 0.04), 1.4, 0], undefined, 0.02);
  }
  // Porch: deck, posts, railing, awning
  k.box(C.wood, [W + 0.4, 0.14, 1.1], [0, 0.32, D / 2 + 0.75], undefined, 0.04);
  // Skirt under the deck down into the ground, and two steps up to it
  k.box(C.woodDark, [W + 0.3, 0.42, 1.0], [0, 0.07, D / 2 + 0.75], undefined, 0.03);
  for (let i = 0; i < 2; i++) k.box(C.woodLight, [0.9, 0.12, 0.26], [0, 0.06 + i * 0.12, D / 2 + 1.45 - i * 0.2], undefined, 0.03);
  for (const x of [-1.6, -0.55, 0.55, 1.6]) k.cyl(C.woodLight, 0.06, 0.07, 1.55, [x, 1.1, D / 2 + 1.22], undefined, 8);
  for (const s of [-1, 1]) {
    k.box(C.woodLight, [1.0, 0.07, 0.07], [s * 1.08, 0.95, D / 2 + 1.22], undefined, 0.02);
    for (let i = 0; i < 5; i++) k.cyl(C.woodLight, 0.025, 0.025, 0.5, [s * (0.68 + i * 0.2), 0.68, D / 2 + 1.22], undefined, 6);
  }
  k.box(C.sun500, [W + 0.6, 0.09, 1.35], [0, 1.9, D / 2 + 0.8], [0.22, 0, 0], 0.04);
  for (let i = 0; i < 9; i++) k.box(C.paper, [0.18, 0.1, 1.36], [-1.75 + i * 0.44, 1.92, D / 2 + 0.79], [0.22, 0, 0], 0.02);
  // Chimney of stones
  for (let i = 0; i < 6; i++) k.add(C.stone, blob(0.22, { detail: 1, amp: 0.2, seed: 40 + i, flat: true }), mat([0.95 + (i % 2) * 0.05, 2.7 + i * 0.3, -0.55], [0, i, 0], [1.2, 0.75, 1.2]));
  k.box(C.stoneDark, [0.6, 0.12, 0.6], [0.97, 4.5, -0.55], undefined, 0.04);
  // Lantern by the door
  k.box(C.ink, [0.04, 0.3, 0.04], [0.65, 1.55, D / 2 + 0.06], undefined, 0);
  k.box(C.sun300, [0.16, 0.2, 0.16], [0.65, 1.42, D / 2 + 0.12], undefined, 0.03);
  return k;
}

export function Farmhouse() {
  const kit = useMemo(farmhouseKit, []);
  const smoke = useRef<THREE.Group>(null);
  const door = useRef<THREE.Group>(null);
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ color: C.glow, transparent: true, opacity: 0 }), []);
  const s = useRef({ open: false });
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    smoke.current?.children.forEach((puff, i) => {
      const k = (t * 0.3 + i / 5) % 1;
      puff.position.set(Math.sin(k * 5 + i) * 0.25 + k * 0.4, k * 2.4, 0);
      puff.scale.setScalar(0.18 + k * 0.5);
      ((puff as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    });
    if (door.current) door.current.rotation.y = THREE.MathUtils.damp(door.current.rotation.y, s.current.open ? -1.6 : 0, 6, dt);
    glow.opacity = THREE.MathUtils.damp(glow.opacity, s.current.open ? 0.85 : 0, 4, dt);
  });
  return (
    <Interactive
      hoverScale={0.02}
      label="Farmhouse · knock on the door"
      onHit={(e) => {
        s.current.open = !s.current.open;
        sayAbove(e, s.current.open ? "Come on in." : "See you later.");
      }}
    >
      <KitView kit={kit} />
      {/* Door on its hinge, and the warm light inside the windows */}
      <group ref={door} position={[-0.37, 1.02, 1.41]}>
        <M color={C.sky500} outline={INK.thin} position={[0.37, 0, 0]} geometry={useMemo(() => roundedBox(0.74, 1.36, 0.07, 0.03), [])} />
        <mesh position={[0.62, -0.02, 0.05]} material={toon(C.sun500)}>
          <sphereGeometry args={[0.045, 10, 8]} />
        </mesh>
      </group>
      {[-1.05, 1.05].map((x) => (
        <mesh key={x} position={[x, 1.35, 1.426]} material={glow}>
          <planeGeometry args={[0.56, 0.56]} />
        </mesh>
      ))}
      <group ref={smoke} position={[0.97, 4.7, -0.55]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i}>
            <icosahedronGeometry args={[0.5, 1]} />
            <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
          </mesh>
        ))}
      </group>
    </Interactive>
  );
}

/* =========================================================
   02 · ML & AI — fields, scarecrow and the windmill
   ========================================================= */

function fieldKit(seed: number) {
  const k = new Kit();
  const r = rng(seed);
  const rows = [-1.6, -0.55, 0.5, 1.55];
  rows.forEach((z, ri) => {
    k.box(C.soil500, [4.2, 0.28, 0.8], [0, 0.08, z], undefined, 0.12);
    k.box(C.soil300, [4.0, 0.06, 0.12], [0, 0.23, z], undefined, 0.03);
    for (let i = 0; i < 6; i++) {
      const x = -1.75 + i * 0.7 + (r() - 0.5) * 0.12;
      if (ri === 0) {
        // Pumpkins
        k.add(C.orange, pumpkin(0.26 + r() * 0.08), mat([x, 0.38, z]));
        k.cyl(C.grass700, 0.03, 0.04, 0.14, [x, 0.6, z], [0.2, 0, 0.3], 6);
        k.add(C.grass500, blob(0.12, { detail: 1, amp: 0.2, seed: i }), mat([x + 0.22, 0.28, z + 0.12], [0, 0, 0], [1.4, 0.5, 1]));
      } else if (ri === 1) {
        // Cabbages: layered leaves
        k.add(C.mint, blob(0.24, { detail: 2, amp: 0.15, seed: seed + i }), mat([x, 0.38, z]));
        k.add(C.grass300, blob(0.3, { detail: 1, amp: 0.3, seed: seed + i + 9 }), mat([x, 0.3, z], [0, 0, 0], [1.2, 0.45, 1.2]));
      } else if (ri === 2) {
        // Carrots: leafy tops and orange shoulders
        k.cone(C.orange, 0.09, 0.2, [x, 0.3, z], [Math.PI, 0, 0], 8);
        for (let l = 0; l < 3; l++) k.cone(C.grass500, 0.05, 0.38, [x + (l - 1) * 0.05, 0.55, z], [0, 0, (l - 1) * 0.35], 5);
      } else {
        // Corn
        k.cyl(C.grass500, 0.04, 0.06, 1.5, [x, 0.95, z], [0, 0, (r() - 0.5) * 0.1], 6);
        k.add(C.sun500, blob(0.09, { detail: 1, amp: 0.15, seed: i }), mat([x + 0.08, 1.05, z], [0, 0, -0.3], [0.8, 2.2, 0.8]));
        for (let l = 0; l < 3; l++) k.add(C.grass300, blob(0.12, { detail: 1, amp: 0.1, seed: l }), mat([x + (l % 2 ? 0.2 : -0.2), 0.7 + l * 0.35, z], [0, 0, (l % 2 ? -1 : 1) * 0.9], [0.4, 2.6, 0.3]));
      }
    }
  });
  return k;
}

function scarecrowKit() {
  const k = new Kit();
  k.cyl(C.woodDark, 0.06, 0.07, 2.2, [0, 1.0, 0], undefined, 8);
  k.cyl(C.woodDark, 0.05, 0.05, 1.6, [0, 1.6, 0], [0, 0, Math.PI / 2], 8);
  k.box(C.berry500, [0.62, 0.7, 0.36], [0, 1.45, 0], undefined, 0.12);
  for (const s of [-1, 1]) k.box(C.berry500, [0.6, 0.24, 0.24], [s * 0.5, 1.6, 0], undefined, 0.08);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.cone(C.sun300, 0.04, 0.22, [s * 0.86, 1.6 + (i - 1) * 0.06, 0], [0, 0, s * (Math.PI / 2)], 5);
  k.sphere(C.peach, 0.27, [0, 2.05, 0], 1, 16);
  k.sphere(C.ink, 0.035, [-0.09, 2.08, 0.24], 1, 8);
  k.sphere(C.ink, 0.035, [0.09, 2.08, 0.24], 1, 8);
  k.cyl(C.sun300, 0.5, 0.5, 0.04, [0, 2.25, 0], undefined, 20);
  k.cyl(C.sun300, 0.22, 0.26, 0.24, [0, 2.38, 0], undefined, 16);
  return k;
}

export function Fields() {
  const field = useMemo(() => fieldKit(31), []);
  const scarecrow = useMemo(scarecrowKit, []);
  const pop = useRef({ t: 9 });
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    pop.current.t += dt;
    const k = pop.current.t * 5;
    if (g.current) g.current.scale.y = 1 + (k < Math.PI ? Math.sin(k) * 0.25 : 0);
  });
  return (
    <group>
      <Interactive hoverScale={0.02} label="Vegetable patch · give it a shake" colors={[C.orange, C.grass300, C.sun300]} onHit={() => (pop.current.t = 0)}>
        <group ref={g}>
          <KitView kit={field} />
        </group>
      </Interactive>
      <Interactive position={[2.7, 0, 0.2]} rotation={[0, -0.4, 0]} label="Scarecrow" onHit={(e) => sayAbove(e, "…the crows aren't impressed.", 1.4)}>
        <KitView kit={scarecrow} />
      </Interactive>
    </group>
  );
}

function windmillKit() {
  const k = new Kit();
  // Stone base, plastered tower that tapers and bulges a little
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    k.add(C.stone, blob(0.32, { detail: 1, amp: 0.25, seed: i, flat: true }), mat([Math.cos(a) * 1.15, 0.2, Math.sin(a) * 1.15], [0, -a, 0], [1.3, 0.8, 0.8]));
  }
  k.add(C.paper, lathe([[1.15, 0], [1.12, 0.6], [1.0, 2.0], [0.82, 3.6], [0.85, 3.8], [0, 3.8]], 28));
  k.add(C.lilac500, lathe([[1.06, 1.25], [1.04, 1.5], [0, 1.5]], 28));
  // Balcony
  k.add(C.woodDark, new THREE.TorusGeometry(1.15, 0.06, 8, 32), mat([0, 2.6, 0], [Math.PI / 2, 0, 0]));
  k.add(C.wood, new THREE.CylinderGeometry(1.15, 1.15, 0.08, 32), mat([0, 2.3, 0]));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.cyl(C.woodDark, 0.025, 0.025, 0.3, [Math.cos(a) * 1.15, 2.45, Math.sin(a) * 1.15], undefined, 5);
  }
  // Cap
  k.add(C.berry500, lathe([[0.95, 0], [0.95, 0.12], [0.85, 0.45], [0.55, 0.85], [0.2, 1.05], [0, 1.1]], 28), mat([0, 3.75, 0]));
  k.sphere(C.sun500, 0.12, [0, 4.9, 0], 1, 10);
  // Door and windows facing the trail
  k.box(C.wood, [0.6, 1.0, 0.1], [0, 0.6, 1.08], [0.08, 0, 0], 0.04);
  k.box(C.glass, [0.32, 0.42, 0.08], [0, 3.0, 0.88], [0.12, 0, 0], 0.03);
  k.box(C.glass, [0.32, 0.42, 0.08], [0, 1.9, 1.0], [0.1, 0, 0], 0.03);
  return k;
}

function sailKit() {
  const k = new Kit();
  k.cyl(C.woodDark, 0.16, 0.2, 0.4, [0, 0, 0], [Math.PI / 2, 0, 0], 12);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const sub = new Kit();
    sub.box(C.woodDark, [0.08, 2.3, 0.06], [0, 1.25, 0], undefined, 0.02);
    sub.box(C.wood, [0.05, 1.9, 0.05], [0.52, 1.35, 0.02], undefined, 0.01);
    for (let j = 0; j < 6; j++) sub.box(C.wood, [0.58, 0.04, 0.04], [0.27, 0.5 + j * 0.34, 0.02], undefined, 0.01);
    sub.box(C.paper2, [0.48, 1.7, 0.02], [0.27, 1.35, 0.04], undefined, 0);
    for (const { color, geometry } of sub.geometries()) k.add(color, geometry, mat([0, 0, 0.2], [0, 0, a]));
  }
  return k;
}

export function Windmill() {
  const tower = useMemo(windmillKit, []);
  const sails = useMemo(sailKit, []);
  const ref = useRef<THREE.Group>(null);
  const spin = useRef({ speed: 0.6 });
  useFrame((_, dt) => {
    spin.current.speed = THREE.MathUtils.damp(spin.current.speed, 0.6, 0.5, dt);
    if (ref.current) ref.current.rotation.z -= spin.current.speed * dt;
  });
  return (
    <Interactive hoverScale={0.02} label="Windmill · give it a spin" onHit={() => (spin.current.speed = 12)}>
      <KitView kit={tower} />
      <group ref={ref} position={[0, 3.55, 0.95]}>
        <KitView kit={sails} />
      </group>
    </Interactive>
  );
}

/* =========================================================
   03 · Engineering — barn, weathervane and tractor
   ========================================================= */

function barnKit() {
  const k = new Kit();
  const s = new THREE.Shape();
  s.moveTo(-1.8, 0);
  s.lineTo(1.8, 0);
  s.lineTo(1.8, 2.1);
  s.lineTo(1.3, 3.05);
  s.lineTo(0, 3.6);
  s.lineTo(-1.3, 3.05);
  s.lineTo(-1.8, 2.1);
  s.closePath();
  const body = new THREE.ExtrudeGeometry(s, { depth: 3.2, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
  body.translate(0, 0, -1.6);
  k.add(C.berry500, body);
  // Vertical boards
  // Vertical boards (none across the doorway)
  for (let x = -1.6; x <= 1.61; x += 0.4) if (Math.abs(x) > 0.95) k.box("#e0557a", [0.05, 2.0, 0.03], [x, 1.05, 1.66], undefined, 0);
  // Roof: two slopes per side
  const roofPanel = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0) + 0.25;
    const ang = Math.atan2(y1 - y0, x1 - x0);
    k.box(DARK_ROOF, [len, 0.12, 3.55], [(x0 + x1) / 2, (y0 + y1) / 2 + 0.06, 0], [0, 0, ang], 0.04);
  };
  roofPanel(-1.9, 2.0, -1.3, 3.1);
  roofPanel(-1.35, 3.08, 0.05, 3.66);
  roofPanel(1.9, 2.0, 1.3, 3.1);
  roofPanel(1.35, 3.08, -0.05, 3.66);
  // White trim on the front gable and corners
  const trim = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    k.box(C.paper, [len, 0.12, 0.06], [(x0 + x1) / 2, (y0 + y1) / 2, 1.68], [0, 0, Math.atan2(y1 - y0, x1 - x0)], 0.02);
  };
  trim(-1.8, 2.1, -1.3, 3.05);
  trim(-1.3, 3.05, 0, 3.6);
  trim(1.8, 2.1, 1.3, 3.05);
  trim(1.3, 3.05, 0, 3.6);
  for (const x of [-1.8, 1.8]) k.box(C.paper, [0.12, 2.1, 0.12], [x, 1.05, 1.62], undefined, 0.03);
  // Big doors with the classic X, hayloft
  // Door frame and the dark, hay-filled inside (the doors themselves swing, see Barn)
  // A frame of three bars around the opening (not a solid board), the dark inside
  // set back behind it, and hay piled just inside the doorway
  k.box(C.paper, [1.9, 0.12, 0.1], [0, 1.94, 1.69], undefined, 0.03);
  for (const x of [-0.9, 0.9]) k.box(C.paper, [0.12, 1.9, 0.1], [x, 0.95, 1.69], undefined, 0.03);
  k.box(C.ink, [1.7, 1.86, 0.02], [0, 0.95, 1.655], undefined, 0);
  for (let i = 0; i < 3; i++) k.add(C.sun300, blob(0.26, { detail: 1, amp: 0.2, seed: i }), mat([-0.45 + i * 0.45, 0.14, 1.665], [0, 0, 0], [1.2, 0.6, 0.12]));
  k.box(C.paper, [0.95, 0.75, 0.08], [0, 2.7, 1.68], undefined, 0.03);
  k.box(C.sun300, [0.75, 0.55, 0.08], [0, 2.7, 1.7], undefined, 0.02);
  // Hay peeking out of the loft
  for (let i = 0; i < 5; i++) k.cone(C.sun500, 0.08, 0.3, [-0.25 + i * 0.12, 2.48, 1.78], [Math.PI / 2 + 0.3, 0, (i - 2) * 0.2], 5);
  // Lean-to shed on the side
  k.box(C.wood, [1.2, 1.4, 2.4], [-2.35, 0.7, 0], undefined, 0.04);
  k.box(DARK_ROOF, [1.45, 0.1, 2.7], [-2.35, 1.5, 0], [0, 0, 0.35], 0.03);
  return k;
}

function tractorKit() {
  const k = new Kit();
  const tire = (x: number, z: number, r: number, w: number) => {
    k.add(C.ink, new THREE.TorusGeometry(r * 0.72, r * 0.3, 10, 22), mat([x, r, z], [0, Math.PI / 2, 0]));
    k.cyl(C.sun500, r * 0.5, r * 0.5, w, [x, r, z], [0, 0, Math.PI / 2], 16);
    k.cyl(C.berry500, r * 0.16, r * 0.16, w + 0.04, [x, r, z], [0, 0, Math.PI / 2], 10);
  };
  tire(-0.62, -0.45, 0.55, 0.3);
  tire(0.62, -0.45, 0.55, 0.3);
  tire(-0.5, 0.95, 0.32, 0.22);
  tire(0.5, 0.95, 0.32, 0.22);
  k.add(C.berry500, roundedBox(0.8, 0.6, 1.5, 0.18), mat([0, 0.72, 0.55]));
  k.box(C.ink, [0.62, 0.05, 0.6], [0, 1.04, 0.75], undefined, 0.02);
  for (let i = 0; i < 4; i++) k.box(C.paper2, [0.66, 0.04, 0.04], [0, 0.82, 1.31 - i * 0.002], [0, 0, 0], 0.01);
  k.box(C.paper2, [0.6, 0.3, 0.06], [0, 0.72, 1.32], undefined, 0.03);
  k.add(C.berry500, roundedBox(1.0, 0.5, 0.9, 0.15), mat([0, 0.75, -0.4]));
  k.box(C.woodDark, [0.5, 0.12, 0.45], [0, 1.08, -0.45], undefined, 0.05);
  k.box(C.woodDark, [0.5, 0.45, 0.1], [0, 1.3, -0.7], undefined, 0.04);
  k.cyl(C.ink, 0.035, 0.035, 0.5, [0.15, 1.2, -0.05], [0.4, 0, 0], 8);
  k.add(C.ink, new THREE.TorusGeometry(0.15, 0.025, 6, 16), mat([0.15, 1.38, 0.03], [-1.1, 0, 0]));
  k.cyl(C.stoneDark, 0.05, 0.05, 0.55, [-0.25, 1.25, 0.9], undefined, 8);
  // Sun canopy on four posts
  for (const x of [-0.45, 0.45]) for (const z of [-0.85, 0.1]) k.cyl(C.ink, 0.025, 0.025, 1.1, [x, 1.55, z], undefined, 6);
  k.box(C.sun300, [1.1, 0.08, 1.2], [0, 2.1, -0.38], undefined, 0.04);
  return k;
}

function barnDoorKit(side: number) {
  const k = new Kit();
  k.box(C.berry500, [0.85, 1.8, 0.08], [side * 0.425, 0, 0], undefined, 0.03);
  const ang = Math.atan2(1.8, 0.85);
  k.box(C.paper, [0.1, 1.95, 0.04], [side * 0.425, 0, 0.05], [0, 0, side * (Math.PI / 2 - ang)], 0.015);
  k.box(C.paper, [0.85, 0.1, 0.04], [side * 0.425, 0.85, 0.05], undefined, 0.015);
  k.box(C.paper, [0.85, 0.1, 0.04], [side * 0.425, -0.85, 0.05], undefined, 0.015);
  k.box(C.paper, [0.08, 1.8, 0.04], [side * 0.81, 0, 0.05], undefined, 0.015);
  return k;
}

export function Barn() {
  const kit = useMemo(barnKit, []);
  const doors = useMemo(() => [barnDoorKit(1), barnDoorKit(-1)], []);
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const vane = useRef<THREE.Group>(null);
  const spin = useRef({ v: 0.3, open: false });
  useFrame((state, dt) => {
    spin.current.v = THREE.MathUtils.damp(spin.current.v, 0.3, 0.7, dt);
    if (vane.current) vane.current.rotation.y += Math.sin(state.clock.elapsedTime * 0.4) * 0.004 + spin.current.v * dt * (spin.current.v > 1 ? 1 : 0);
    const a = spin.current.open ? 1.9 : 0;
    if (left.current) left.current.rotation.y = THREE.MathUtils.damp(left.current.rotation.y, -a, 5, dt);
    if (right.current) right.current.rotation.y = THREE.MathUtils.damp(right.current.rotation.y, a, 5, dt);
  });
  return (
    <Interactive
      hoverScale={0.02}
      label="Barn · open the doors"
      onHit={(e) => {
        spin.current.v = 14;
        spin.current.open = !spin.current.open;
        if (spin.current.open) sayAbove(e, "The workshop. Tools, hay and a lot of debugging.", 1.6);
      }}
    >
      <KitView kit={kit} />
      <group ref={left} position={[-0.85, 0.98, 1.74]}>
        <KitView kit={doors[0]} outline={INK.thin} shadow={false} />
      </group>
      <group ref={right} position={[0.85, 0.98, 1.74]}>
        <KitView kit={doors[1]} outline={INK.thin} shadow={false} />
      </group>
      <group position={[0, 3.7, 0]}>
        <M color={C.ink} outline={false} position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.6, 6]} />
        </M>
        <group ref={vane} position={[0, 0.65, 0]}>
          {/* A rooster weathervane */}
          <M color={C.ink} outline={false} scale={[1, 0.8, 0.15]}>
            <sphereGeometry args={[0.18, 12, 10]} />
          </M>
          <M color={C.ink} outline={false} position={[0.15, 0.17, 0]} scale={[1, 1, 0.3]}>
            <sphereGeometry args={[0.09, 10, 8]} />
          </M>
          <M color={C.berry500} outline={false} position={[0.17, 0.27, 0]} scale={[1, 1, 0.3]}>
            <sphereGeometry args={[0.05, 8, 6]} />
          </M>
          <M color={C.ink} outline={false} position={[-0.2, 0.1, 0]} rotation={[0, 0, 0.8]} scale={[1, 1.6, 0.25]}>
            <coneGeometry args={[0.1, 0.25, 6]} />
          </M>
        </group>
      </group>
    </Interactive>
  );
}

export function Tractor() {
  const kit = useMemo(tractorKit, []);
  const puff = useRef<THREE.Mesh>(null);
  const body = useRef<THREE.Group>(null);
  const honk = useRef({ t: 9 });
  useFrame((state, dt) => {
    honk.current.t += dt;
    const running = honk.current.t < 2.5;
    const k = (state.clock.elapsedTime * (running ? 2.8 : 0.7)) % 1;
    if (puff.current) {
      puff.current.position.set(-0.25, 1.6 + k * 0.9, 0.9 - k * 0.3);
      puff.current.scale.setScalar((running ? 0.12 : 0.08) + k * 0.22);
      (puff.current.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
    }
    // Engine rumble while it's running
    if (body.current) body.current.position.y = running ? Math.abs(Math.sin(state.clock.elapsedTime * 38)) * 0.025 : 0;
  });
  return (
    <Interactive
      hoverScale={0.05}
      label="Tractor · start the engine"
      colors={["#ffffff", C.stone]}
      onHit={(e) => {
        honk.current.t = 0;
        sayAbove(e, "Vroom.", 1.2);
      }}
    >
      <group ref={body}>
        <KitView kit={kit} />
      </group>
      <mesh ref={puff}>
        <icosahedronGeometry args={[1, 1]} />
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
      </mesh>
    </Interactive>
  );
}

/* =========================================================
   04 · Creative Studio — drive-in screen and truck
   ========================================================= */

const screenShader = {
  uniforms: { uTime: { value: 0 }, uChannel: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uChannel;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv - 0.5;
      p.x *= 1.75;
      float ch = mod(uChannel, 3.0);
      vec3 sky = vec3(0.62, 0.88, 0.96);
      vec3 col;
      if (ch < 0.5) {
        // A tiny animated landscape: rolling hills under a sun
        col = mix(vec3(1.0, 0.85, 0.55), sky, vUv.y);
        float sun = smoothstep(0.17, 0.16, length(p - vec2(0.35, 0.12)));
        col = mix(col, vec3(1.0, 0.8, 0.24), sun);
        float h1 = 0.42 + 0.06 * sin(vUv.x * 9.0 + uTime * 0.6);
        float h2 = 0.3 + 0.05 * sin(vUv.x * 13.0 - uTime * 0.9 + 1.0);
        col = mix(col, vec3(0.79, 0.94, 0.5), step(vUv.y, h1));
        col = mix(col, vec3(0.56, 0.82, 0.31), step(vUv.y, h2));
      } else if (ch < 1.5) {
        // Film countdown
        float a = atan(p.y, p.x) + uTime * 1.5;
        float sweep = step(0.5, fract(a / 6.2831));
        col = mix(vec3(0.85, 0.8, 0.95), vec3(0.65, 0.55, 0.94), sweep);
        float ring = smoothstep(0.02, 0.0, abs(length(p) - 0.3));
        col = mix(col, vec3(0.16, 0.13, 0.25), ring);
        col = mix(col, vec3(0.16, 0.13, 0.25), smoothstep(0.012, 0.0, abs(p.x)) + smoothstep(0.012, 0.0, abs(p.y)));
      } else {
        // Bouncing ball animation
        vec2 b = vec2(sin(uTime * 1.3) * 0.5, abs(sin(uTime * 3.0)) * 0.3 - 0.2);
        col = mix(vec3(1.0, 0.72, 0.79), vec3(1.0, 0.97, 0.9), vUv.y);
        col = mix(col, vec3(0.95, 0.4, 0.55), smoothstep(0.1, 0.095, length(p - b)));
        col = mix(col, vec3(0.16, 0.13, 0.25), step(vUv.y, 0.12));
      }
      gl_FragColor = vec4(col * 1.22, 1.0);
    }
  `,
};

function driveInKit() {
  const k = new Kit();
  // Lattice support behind the screen
  for (const x of [-2.1, -0.7, 0.7, 2.1]) k.box(C.woodDark, [0.18, 4.1, 0.18], [x, 2.05, -0.35], undefined, 0.04);
  for (let i = 0; i < 3; i++) k.box(C.wood, [4.4, 0.1, 0.1], [0, 1.0 + i * 1.2, -0.42], [0, 0, (i % 2 ? 1 : -1) * 0.12], 0.02);
  k.box(C.paper, [4.9, 2.9, 0.25], [0, 2.75, -0.1], undefined, 0.08);
  k.box(C.ink, [4.55, 2.55, 0.05], [0, 2.75, 0.03], undefined, 0.02);
  // Marquee box on top
  k.box(C.berry500, [2.4, 0.55, 0.3], [0, 4.45, -0.1], undefined, 0.1);
  for (let i = 0; i < 4; i++) k.sphere(C.sun300, 0.08, [-0.8 + i * 0.53, 4.45, 0.08], 1, 8);
  // Speaker posts
  for (const x of [-1.6, 1.6]) {
    k.cyl(C.stoneDark, 0.05, 0.05, 1.1, [x, 0.55, 2.4], undefined, 8);
    k.box(C.ink, [0.28, 0.32, 0.16], [x, 1.2, 2.4], undefined, 0.05);
    k.cyl(C.stone, 0.08, 0.08, 0.02, [x, 1.2, 2.49], [Math.PI / 2, 0, 0], 12);
  }
  // Popcorn stand
  k.box(C.paper, [0.8, 0.9, 0.6], [2.9, 0.45, 1.4], undefined, 0.06);
  for (let i = 0; i < 4; i++) k.box(C.berry500, [0.12, 0.92, 0.62], [2.62 + i * 0.19, 0.45, 1.4], undefined, 0.02);
  for (let i = 0; i < 6; i++) k.sphere(C.paper2, 0.11, [2.75 + (i % 3) * 0.13, 1.0 + Math.floor(i / 3) * 0.08, 1.35 + (i % 2) * 0.1], 1, 8);
  return k;
}

function truckKit(color: string) {
  const k = new Kit();
  k.add(color, roundedBox(1.6, 0.75, 1.45, 0.22), mat([0, 0.75, 0.6]));
  k.add(color, roundedBox(1.4, 0.65, 0.95, 0.25), mat([0, 1.38, 0.35]));
  k.add(C.sky100, roundedBox(1.2, 0.42, 0.06, 0.03), mat([0, 1.42, 0.83], [-0.2, 0, 0]));
  for (const s of [-1, 1]) k.add(C.sky100, roundedBox(0.06, 0.38, 0.6, 0.03), mat([s * 0.71, 1.42, 0.35]));
  k.add(color, roundedBox(1.6, 0.55, 1.4, 0.15), mat([0, 0.65, -0.82]));
  k.box(C.wood, [1.4, 0.05, 1.2], [0, 0.95, -0.82], undefined, 0.02);
  for (let i = 0; i < 3; i++) k.add(C.sun300, blob(0.22, { detail: 1, amp: 0.2, seed: i }), mat([-0.4 + i * 0.4, 1.12, -0.85], [0, 0, 0], [1, 0.8, 1.6]));
  k.box(C.paper, [1.5, 0.12, 0.15], [0, 0.45, 1.36], undefined, 0.05);
  for (const s of [-1, 1]) {
    k.cyl(C.sun300, 0.11, 0.11, 0.06, [s * 0.55, 0.85, 1.33], [Math.PI / 2, 0, 0], 12);
    for (const z of [0.8, -0.85]) {
      k.add(C.ink, new THREE.TorusGeometry(0.22, 0.12, 10, 18), mat([s * 0.78, 0.34, z], [0, Math.PI / 2, 0]));
      k.cyl(C.paper, 0.14, 0.14, 0.2, [s * 0.8, 0.34, z], [0, 0, Math.PI / 2], 12);
    }
  }
  return k;
}

export function DriveIn() {
  const kit = useMemo(driveInKit, []);
  const material = useMemo(() => new THREE.ShaderMaterial(screenShader), []);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return (
    <Interactive hoverScale={0.02} label="Drive-in · change the film" colors={[C.berry300, C.sun300, C.lilac300]} onHit={() => (material.uniforms.uChannel.value += 1)}>
      <KitView kit={kit} />
      <mesh position={[0, 2.75, 0.07]} material={material}>
        <planeGeometry args={[4.4, 2.4]} />
      </mesh>
    </Interactive>
  );
}

export function Truck() {
  const kit = useMemo(() => truckKit(C.sky500), []);
  return (
    <Interactive hoverScale={0.04} label="Pickup · honk" onHit={(e) => sayAbove(e, "Beep beep.", 1.2)}>
      <KitView kit={kit} />
    </Interactive>
  );
}

/* =========================================================
   05 · Leadership — bandstand by the lake
   ========================================================= */

function bandstandKit() {
  const k = new Kit();
  const R = 1.9;
  k.add(C.paper, lathe([[R + 0.1, 0], [R + 0.1, 0.35], [R, 0.42], [0, 0.42]], 8), mat([0, 0, 0], [0, Math.PI / 8, 0]));
  k.add(C.lilac300, new THREE.CylinderGeometry(R - 0.12, R - 0.12, 0.05, 8), mat([0, 0.44, 0], [0, Math.PI / 8, 0]));
  for (let i = 0; i < 3; i++) k.box(C.paper2, [1.0, 0.14, 0.32], [0, 0.07 + i * 0.14, R + 0.5 - i * 0.3], undefined, 0.03);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a) * (R - 0.15);
    const z = Math.sin(a) * (R - 0.15);
    k.cyl(C.paper, 0.07, 0.08, 2.2, [x, 1.55, z], undefined, 10);
    k.sphere(C.paper, 0.1, [x, 2.65, z], 1, 8);
    // Railing between posts, except at the front steps
    if (i === 2) continue;
    const a2 = ((i + 1) / 8) * Math.PI * 2;
    const x2 = Math.cos(a2) * (R - 0.15);
    const z2 = Math.sin(a2) * (R - 0.15);
    const len = Math.hypot(x2 - x, z2 - z);
    const ang = Math.atan2(z2 - z, x2 - x);
    k.box(C.paper, [len, 0.06, 0.06], [(x + x2) / 2, 1.05, (z + z2) / 2], [0, -ang, 0], 0.02);
    for (let b = 1; b < 5; b++) {
      const t = b / 5;
      k.cyl(C.paper2, 0.025, 0.025, 0.55, [x + (x2 - x) * t, 0.75, z + (z2 - z) * t], undefined, 6);
    }
  }
  // Bell-shaped roof with a scalloped edge
  k.add(C.lilac500, lathe([[R + 0.45, 0], [R + 0.25, 0.25], [R - 0.3, 0.7], [0.7, 1.25], [0.2, 1.6], [0, 1.65]], 8), mat([0, 2.6, 0], [0, Math.PI / 8, 0]));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    k.sphere(C.paper, 0.12, [Math.cos(a) * (R + 0.42), 2.58, Math.sin(a) * (R + 0.42)], [1, 0.7, 1], 8);
  }
  k.cyl(C.sun500, 0.04, 0.04, 0.5, [0, 4.4, 0], undefined, 6);
  k.sphere(C.sun500, 0.16, [0, 4.7, 0], 1, 12);
  // Microphone on its stand
  k.cyl(C.ink, 0.025, 0.025, 1.25, [0, 1.07, 0.4], undefined, 6);
  k.cyl(C.ink, 0.2, 0.2, 0.04, [0, 0.46, 0.4], undefined, 12);
  k.sphere(C.stone, 0.1, [0, 1.75, 0.4], [1, 1.3, 1], 12);
  return k;
}

function benchKit() {
  const k = new Kit();
  for (const x of [-0.6, 0.6]) {
    k.box(C.ink, [0.08, 0.45, 0.45], [x, 0.22, 0], undefined, 0.02);
    k.box(C.ink, [0.08, 0.5, 0.06], [x, 0.7, -0.2], [-0.15, 0, 0], 0.02);
  }
  for (let i = 0; i < 3; i++) k.box(C.wood, [1.5, 0.06, 0.14], [0, 0.47, -0.16 + i * 0.16], undefined, 0.02);
  for (let i = 0; i < 2; i++) k.box(C.wood, [1.5, 0.12, 0.05], [0, 0.65 + i * 0.18, -0.23 - i * 0.03], [-0.15, 0, 0], 0.02);
  return k;
}

export function Bench() {
  const kit = useMemo(benchKit, []);
  return (
    <Interactive label="Bench · take a break" onHit={(e) => sayAbove(e, "Good spot to watch the sunset.", 1)}>
      <KitView kit={kit} />
    </Interactive>
  );
}

/** Music notes that float up from the bandstand when it plays. */
function Notes({ playing }: { playing: { current: { t: number } } }) {
  const textures = useMemo(() => ["♪", "♫", "♩"].map((n) => labelTexture(n, { w: 128, h: 128, bg: "rgba(0,0,0,0)", fg: C.ink, size: 100, weight: 600 })), []);
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    const t = playing.current!.t;
    group.current?.children.forEach((n, i) => {
      const k = (state.clock.elapsedTime * 0.5 + i / 6) % 1;
      const on = t < 4;
      n.visible = on;
      n.position.set(Math.sin(k * 6 + i * 2) * 0.8 + (i - 2.5) * 0.4, 2.2 + k * 3, 0.6 + Math.cos(i) * 0.6);
      n.scale.setScalar(on ? 0.45 * Math.sin(k * Math.PI) : 0);
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: 6 }).map((_, i) => (
        <sprite key={i}>
          <spriteMaterial map={textures[i % 3]} transparent depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

export function Bandstand() {
  const kit = useMemo(bandstandKit, []);
  const bulbs = useRef<THREE.Group>(null);
  const playing = useRef({ t: 9 });
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    playing.current.t += dt;
    const fast = playing.current.t < 4 ? 3 : 1;
    bulbs.current?.children.forEach((b, i) => b.scale.setScalar(0.75 + Math.max(0, Math.sin(t * 3 * fast - i * 0.6)) * 0.5));
  });
  return (
    <Interactive
      hoverScale={0.02}
      label="Bandstand · play some music"
      colors={[C.lilac300, C.sun300, C.paper]}
      onHit={() => (playing.current.t = 0)}
    >
      <KitView kit={kit} />
      <Notes playing={playing} />
      <group ref={bulbs}>
        {Array.from({ length: 16 }).map((_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 2.2, 2.42, Math.sin(a) * 2.2]}>
              <sphereGeometry args={[0.08, 8, 6]} />
              <meshBasicMaterial color={[C.sun300, C.berry300, C.mint][i % 3]} />
            </mesh>
          );
        })}
      </group>
    </Interactive>
  );
}

export function LampPost() {
  const kit = useMemo(() => {
    const k = new Kit();
    k.cyl(C.ink, 0.12, 0.14, 0.2, [0, 0.1, 0], undefined, 10);
    k.cyl(C.ink, 0.04, 0.05, 2.0, [0, 1.1, 0], undefined, 8);
    k.add(C.ink, new THREE.TorusGeometry(0.18, 0.025, 6, 16, Math.PI), mat([0.18, 2.1, 0]));
    k.cone(C.ink, 0.18, 0.15, [0.36, 2.05, 0], undefined, 10);
    return k;
  }, []);
  const bulb = useMemo(() => new THREE.MeshBasicMaterial({ color: C.glow, toneMapped: false }), []);
  const off = useMemo(() => new THREE.Color(C.stoneDark), []);
  const on = useRef(true);
  // Glows like the trail lanterns: brighter as the evening comes
  useFrame(() => {
    bulb.color.copy(on.current ? lanternGlass.color : off);
  });
  return (
    <Interactive
      label="Lamp · switch it"
      onHit={() => {
        on.current = !on.current;
      }}
    >
      <KitView kit={kit} />
      <mesh position={[0.36, 1.92, 0]} material={bulb}>
        <sphereGeometry args={[0.12, 12, 10]} />
      </mesh>
    </Interactive>
  );
}

/* =========================================================
   06 · Harvest — market stall (projects) and silo
   ========================================================= */

function stallKit() {
  const k = new Kit();
  k.box(C.wood, [3.0, 0.95, 1.0], [0, 0.48, 0.3], undefined, 0.05);
  for (let i = 0; i < 6; i++) k.box(C.woodLight, [0.06, 0.95, 0.03], [-1.25 + i * 0.5, 0.48, 0.82], undefined, 0.01);
  k.box(C.woodLight, [3.15, 0.08, 1.15], [0, 0.98, 0.3], undefined, 0.03);
  for (const x of [-1.45, 1.45]) for (const z of [-0.15, 0.75]) k.cyl(C.woodDark, 0.06, 0.06, 2.4, [x, 1.2, z], undefined, 8);
  // Striped awning, sloping toward the visitor
  for (let i = 0; i < 8; i++) k.box(i % 2 ? C.paper : C.berry500, [0.4, 0.07, 1.55], [-1.4 + i * 0.4, 2.35, 0.45], [0.3, 0, 0], 0.02);
  for (let i = 0; i < 8; i++) k.sphere(i % 2 ? C.paper : C.berry500, 0.2, [-1.4 + i * 0.4, 2.05, 1.18], [1, 0.6, 0.5], 10);
  // Baskets of apples
  for (const x of [-1.1, 1.15]) {
    k.add(C.woodLight, lathe([[0.22, 0], [0.3, 0.22], [0.27, 0.24], [0, 0.24]], 14), mat([x, 1.02, 0.45]));
    for (let i = 0; i < 6; i++) k.sphere(i % 2 ? C.berry500 : C.orange, 0.08, [x + Math.cos(i) * 0.12, 1.28 + (i % 3) * 0.03, 0.45 + Math.sin(i) * 0.12], 1, 8);
  }
  return k;
}

function crateKit() {
  const k = new Kit();
  k.add(C.soil300, roundedBox(0.62, 0.44, 0.48, 0.04), mat([0, 0.22, 0]));
  for (const y of [0.1, 0.34]) k.box(C.soil500, [0.64, 0.06, 0.5], [0, y, 0], undefined, 0.01);
  k.box(C.ink, [0.54, 0.02, 0.4], [0, 0.44, 0], undefined, 0);
  return k;
}

function crateLidKit() {
  const k = new Kit();
  k.add(C.woodLight, roundedBox(0.66, 0.06, 0.52, 0.025), mat([0, 0.03, 0]));
  for (let i = 0; i < 3; i++) k.box(C.soil500, [0.66, 0.065, 0.03], [0, 0.03, -0.17 + i * 0.17], undefined, 0.01);
  return k;
}

/** A project crate: the lid pops off to peek inside (the project lands here later). */
function ProjectCrate({ label, index }: { label: THREE.Texture; index: number }) {
  const crate = useMemo(crateKit, []);
  const lid = useMemo(crateLidKit, []);
  const lidRef = useRef<THREE.Group>(null);
  const s = useRef({ t: 9 });
  useFrame((_, dt) => {
    s.current.t += dt;
    const k = s.current.t;
    if (lidRef.current) {
      const up = k < 2.2 ? Math.sin(Math.min(k, 0.5) * Math.PI) * 0.5 + (k < 2 ? 0.25 : 0) : 0;
      lidRef.current.position.y = THREE.MathUtils.damp(lidRef.current.position.y, 0.45 + up, 10, dt);
      lidRef.current.rotation.x = THREE.MathUtils.damp(lidRef.current.rotation.x, k < 2 ? -0.6 : 0, 8, dt);
    }
  });
  return (
    <Interactive
      position={[-0.7 + index * 0.7, 1.02, 0.35]}
      hoverScale={0.1}
      label={`Project 0${index + 1} · coming soon`}
      colors={[C.sun300, C.paper, C.grass300]}
      onHit={(e) => {
        s.current.t = 0;
        sayAbove(e, "Still growing. Check back soon.", 0.9);
      }}
    >
      <KitView kit={crate} />
      <group ref={lidRef} position={[0, 0.45, -0.24]}>
        <group position={[0, 0, 0.24]}>
          <KitView kit={lid} outline={INK.thin} />
        </group>
      </group>
      <mesh position={[0, 0.22, 0.245]}>
        <planeGeometry args={[0.24, 0.24]} />
        <meshBasicMaterial map={label} />
      </mesh>
    </Interactive>
  );
}

export function MarketStall() {
  const stall = useMemo(stallKit, []);
  const labels = useMemo(() => ["01", "02", "03"].map((t) => labelTexture(t, { w: 256, h: 256, bg: C.paper, size: 120, weight: 600 })), []);
  return (
    <group>
      <Interactive hoverScale={0.02} label="Market stall · my projects">
        <KitView kit={stall} />
      </Interactive>
      {labels.map((tex, i) => (
        <ProjectCrate key={i} label={tex} index={i} />
      ))}
    </group>
  );
}

export function Silo() {
  const kit = useMemo(() => {
    const k = new Kit();
    k.add(C.sky300, lathe([[1.05, 0], [1.05, 3.6], [0, 3.6]], 24));
    for (let i = 1; i < 5; i++) k.add(C.sky500, new THREE.TorusGeometry(1.06, 0.045, 6, 32), mat([0, i * 0.75, 0], [Math.PI / 2, 0, 0]));
    k.add(C.paper, lathe([[1.1, 0], [1.05, 0.35], [0.8, 0.8], [0.4, 1.05], [0, 1.12]], 24), mat([0, 3.6, 0]));
    k.sphere(C.sun500, 0.12, [0, 4.8, 0], 1, 10);
    // Ladder
    for (const x of [-0.18, 0.18]) k.box(C.ink, [0.04, 3.6, 0.04], [x, 1.8, 1.1], undefined, 0);
    for (let i = 0; i < 10; i++) k.box(C.ink, [0.36, 0.03, 0.03], [0, 0.3 + i * 0.33, 1.1], undefined, 0);
    return k;
  }, []);
  return (
    <Interactive hoverScale={0.02} label="Silo">
      <KitView kit={kit} />
    </Interactive>
  );
}

/* =========================================================
   07 · Contact — mailbox, signpost and sunflowers
   ========================================================= */

export function Mailbox() {
  const kit = useMemo(() => {
    const k = new Kit();
    k.add(C.wood, taperedTube([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.02, 0.6, 0), new THREE.Vector3(0, 1.15, 0)], 0.08, 0.07, { flare: 0.5, radial: 8 }));
    k.add(C.berry500, roundedBox(0.55, 0.38, 0.9, 0.06), mat([0, 1.3, 0.05]));
    k.add(C.berry500, new THREE.CylinderGeometry(0.275, 0.275, 0.9, 18, 1, false, -Math.PI / 2, Math.PI), mat([0, 1.48, 0.05], [Math.PI / 2, 0, 0]));
    k.add(C.paper, roundedBox(0.48, 0.48, 0.04, 0.03), mat([0, 1.4, 0.52]));
    k.sphere(C.sun500, 0.04, [0, 1.38, 0.55], 1, 8);
    return k;
  }, []);
  const flag = useRef<THREE.Group>(null);
  const letter = useRef<THREE.Group>(null);
  const s = useRef({ up: false, t: 9 });
  useFrame((_, dt) => {
    const st = s.current;
    st.t += dt;
    if (flag.current) flag.current.rotation.x = THREE.MathUtils.damp(flag.current.rotation.x, st.up ? -Math.PI / 2 : 0, 8, dt);
    if (letter.current) {
      const k = Math.min(st.t / 1.8, 1);
      letter.current.visible = st.up && k < 1;
      letter.current.position.set(Math.sin(k * 6) * 0.3, 1.5 + k * 2.6, 0.5 + k * 1.2);
      letter.current.rotation.set(-0.3, k * 7, Math.sin(k * 12) * 0.3);
    }
  });
  return (
    <Interactive
      hoverScale={0.06}
      label="Mailbox · send a letter"
      onHit={(e) => {
        s.current.up = !s.current.up;
        s.current.t = 0;
        if (s.current.up) sayAbove(e, "Letter sent. The contacts are in the card.", 1);
      }}
    >
      <KitView kit={kit} />
      <group ref={flag} position={[0.3, 1.2, -0.2]}>
        <M color={C.ink} outline={false} position={[0, 0.25, 0]}>
          <boxGeometry args={[0.035, 0.5, 0.035]} />
        </M>
        <M color={C.sun500} outline={INK.thin} position={[0, 0.42, 0.12]}>
          <boxGeometry args={[0.03, 0.18, 0.24]} />
        </M>
      </group>
      <group ref={letter} visible={false}>
        <M color={C.paper} outline={INK.thin}>
          <boxGeometry args={[0.36, 0.24, 0.02]} />
        </M>
        <mesh position={[0, 0, 0.012]} material={toon(C.berry500)}>
          <circleGeometry args={[0.04, 12]} />
        </mesh>
      </group>
    </Interactive>
  );
}

export function Signpost() {
  const kit = useMemo(() => {
    const k = new Kit();
    k.add(C.wood, taperedTube([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 1.0, 0), new THREE.Vector3(0.02, 2.1, 0)], 0.07, 0.06, { flare: 0.5, radial: 8 }));
    const arrow = (y: number, a: number, color: string) => {
      const s = new THREE.Shape();
      s.moveTo(0, -0.14);
      s.lineTo(0.75, -0.14);
      s.lineTo(0.95, 0);
      s.lineTo(0.75, 0.14);
      s.lineTo(0, 0.14);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
      k.add(color, g, mat([0, y, 0], [0, a, 0]));
    };
    arrow(1.85, 0.3, C.sun300);
    arrow(1.5, Math.PI - 0.4, C.mint);
    arrow(1.15, 0.9, C.berry300);
    return k;
  }, []);
  return (
    <Interactive hoverScale={0.05} label="Signpost · which way?" onHit={(e) => sayAbove(e, "Every direction leads back here. It's a small planet.", 1.4)}>
      <KitView kit={kit} />
    </Interactive>
  );
}

export function SunflowerPatch() {
  const kit = useMemo(() => {
    const k = new Kit();
    const r = rng(9);
    for (let i = 0; i < 9; i++) {
      const x = (r() - 0.5) * 2.6;
      const z = (r() - 0.5) * 1.6;
      const h = 1.1 + r() * 0.7;
      k.cyl(C.grass700, 0.035, 0.05, h, [x, h / 2, z], undefined, 6);
      k.add(C.grass500, blob(0.13, { detail: 1, amp: 0.2, seed: i }), mat([x + 0.12, h * 0.5, z], [0, 0, -0.8], [1.6, 0.5, 0.9]));
      for (let p = 0; p < 10; p++) {
        const a = (p / 10) * Math.PI * 2;
        k.sphere(C.sun500, 0.11, [x + Math.cos(a) * 0.2, h + Math.sin(a) * 0.2, z + 0.02], [1, 0.55, 0.3], 6);
      }
      k.sphere(C.woodDark, 0.13, [x, h, z + 0.06], [1, 1, 0.4], 10);
    }
    return k;
  }, []);
  return (
    <Interactive hoverScale={0.05} label="Sunflowers" colors={["#f7c35f", "#93c47d"]}>
      <KitView kit={kit} outline={INK.thin} />
    </Interactive>
  );
}

/* =========================================================
   Fences along parts of the trail
   ========================================================= */

export function useFenceKit() {
  return useMemo(() => {
    const post = new Kit();
    post.add(C.woodLight, taperedTube([new THREE.Vector3(0, -0.15, 0), new THREE.Vector3(0, 0.35, 0), new THREE.Vector3(0, 0.78, 0)], 0.075, 0.065, { flare: 0, radial: 7, segments: 4 }));
    post.sphere(C.woodLight, 0.068, [0, 0.78, 0], 1, 8);
    const rail = new Kit();
    rail.box(C.woodLight, [0.07, 0.08, 1], [0, 0.5, 0], undefined, 0.025);
    rail.box(C.woodLight, [0.07, 0.08, 1], [0, 0.25, 0], undefined, 0.025);
    return { post, rail };
  }, []);
}

export const TRAIL_SAMPLES = trail.dirs.length;
export { LANDMARKS };
