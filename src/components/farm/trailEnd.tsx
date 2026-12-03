/*
  The end of the trail, where it is always dusk: string lights over the last
  steps, a campfire with log seats, and a telescope pointed at the stars.
  The lights and the fire glow brighter as the evening comes.
*/
import { useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Interactive } from "./Interactive";
import { say } from "./fx";
import { Kit, blob, lathe, mat, taperedTube } from "./geo";
import { INK, KitView } from "./toon";
import { C } from "./palette";
import { daylight } from "./daylight";
import { rng } from "./planet";

const sayAbove = (e: ThreeEvent<MouseEvent>, text: string, h = 1.2) =>
  say(e.point.clone().addScaledVector(e.point.clone().normalize(), h), e.camera, text);

/** How lit the evening lights are: a little by day, fully at dusk. */
const glowAmount = () => 0.25 + 0.75 * THREE.MathUtils.smoothstep(daylight.night, 0.05, 0.7);

/* ---------- String lights over the end of the trail ---------- */

const BULB_COLORS = ["#ffe6a8", "#ffb3c1", "#bfe7ff", "#ffd27a", "#d9c8ff"];

export function TrailLights() {
  const { kit, bulbs } = useMemo(() => {
    const k = new Kit();
    const SPAN = 1.6;
    for (const x of [-SPAN, SPAN]) {
      k.add(C.woodDark, taperedTube([new THREE.Vector3(x, -0.15, 0), new THREE.Vector3(x, 1.2, 0), new THREE.Vector3(x * 1.01, 2.35, 0)], 0.07, 0.055, { flare: 0.5, radial: 8, segments: 8 }));
      k.sphere(C.woodDark, 0.075, [x, 2.38, 0], 1, 10);
      // A little flower garland twined round each post
      const r = rng(x > 0 ? 3 : 7);
      for (let i = 0; i < 5; i++) k.add(C.grass500, blob(0.09, { detail: 1, amp: 0.2, seed: i }), mat([x + (r() - 0.5) * 0.12, 0.5 + i * 0.35, (r() - 0.5) * 0.12]));
      for (let i = 0; i < 3; i++) k.sphere(i % 2 ? C.berry300 : C.paper, 0.045, [x + (r() - 0.5) * 0.15, 0.7 + i * 0.5, 0.07], 1, 8);
    }
    // The wire sags between the posts
    const sag = (t: number) => new THREE.Vector3(THREE.MathUtils.lerp(-SPAN, SPAN, t), 2.25 - Math.sin(t * Math.PI) * 0.45, 0);
    const wire = Array.from({ length: 13 }, (_, i) => sag(i / 12));
    k.add(C.ink, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 40, 0.012, 5, false));
    const bulbs = Array.from({ length: 9 }, (_, i) => {
      const p = sag((i + 1) / 10);
      p.y -= 0.07;
      return { p, color: new THREE.Color(BULB_COLORS[i % BULB_COLORS.length]) };
    });
    // Little caps that hold each bulb
    for (const b of bulbs) k.cyl(C.ink, 0.025, 0.025, 0.05, [b.p.x, b.p.y + 0.06, 0], undefined, 6);
    return { kit: k, bulbs };
  }, []);

  const mats = useMemo(() => bulbs.map((b) => new THREE.MeshBasicMaterial({ color: b.color.clone(), toneMapped: false })), [bulbs]);
  const twinkle = useRef({ t: 0 });
  useFrame((state, dt) => {
    twinkle.current.t = Math.max(0, twinkle.current.t - dt);
    const g = glowAmount();
    const t = state.clock.elapsedTime;
    mats.forEach((m, i) => {
      const chase = twinkle.current.t > 0 ? 0.6 + 0.8 * Math.max(0, Math.sin(t * 9 - i * 0.9)) : 1;
      m.color.copy(bulbs[i].color).multiplyScalar((0.85 + g * 1.6) * chase);
    });
  });

  return (
    <Interactive
      label="String lights · make them twinkle"
      colors={BULB_COLORS}
      onHit={(e) => {
        twinkle.current.t = 3;
        sayAbove(e, "Nearly there. Just the campfire left.", 1);
      }}
    >
      <KitView kit={kit} outline={INK.thin} />
      {bulbs.map((b, i) => (
        <mesh key={i} position={b.p} material={mats[i]} scale={[1, 1.25, 1]}>
          <sphereGeometry args={[0.055, 10, 8]} />
        </mesh>
      ))}
    </Interactive>
  );
}

/* ---------- Campfire with log seats ---------- */

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, "rgba(255,190,110,0.85)");
  g.addColorStop(0.45, "rgba(255,150,90,0.3)");
  g.addColorStop(1, "rgba(255,140,90,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function Campfire() {
  const kit = useMemo(() => {
    const k = new Kit();
    // Stone ring and a bed of ash
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      k.add(i % 3 ? C.stone : C.stoneDark, blob(0.13, { detail: 1, amp: 0.3, seed: i + 30, flat: true }), mat([Math.cos(a) * 0.48, 0.05, Math.sin(a) * 0.48], [0, -a, 0], [1.3, 0.75, 1]));
    }
    k.cyl(C.stoneDark, 0.42, 0.44, 0.03, [0, 0.015, 0], undefined, 16);
    // Firewood stacked like a little tent
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      k.cyl(C.woodDark, 0.045, 0.055, 0.62, [Math.cos(a) * 0.17, 0.2, Math.sin(a) * 0.17], [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55], 7);
    }
    // Three log seats around the fire
    for (const a of [0.4, 2.3, 4.2]) {
      const x = Math.cos(a) * 1.25;
      const z = Math.sin(a) * 1.25;
      const g = new THREE.CylinderGeometry(0.17, 0.18, 1.05, 12);
      k.add(C.wood, g, mat([x, 0.15, z], [0, -a, Math.PI / 2]));
      for (const s of [-1, 1]) {
        const ex = x + Math.sin(a) * s * 0.53;
        const ez = z - Math.cos(a) * s * 0.53;
        k.add(C.woodLight, new THREE.CylinderGeometry(0.15, 0.15, 0.02, 12), mat([ex, 0.15, ez], [0, -a, Math.PI / 2]));
      }
      k.add(C.moss, blob(0.08, { detail: 1, amp: 0.3, seed: Math.round(a * 10) }), mat([x, 0.31, z], [0, 0, 0], [1.6, 0.5, 1]));
    }
    // A kettle on a little stand, and a bucket of marshmallow sticks
    k.add(C.ink, lathe([[0.13, 0], [0.15, 0.08], [0.12, 0.17], [0.05, 0.2], [0, 0.2]], 12), mat([0.85, 0, -0.75]));
    k.add(C.ink, new THREE.TorusGeometry(0.09, 0.012, 5, 12, Math.PI), mat([0.85, 0.2, -0.75]));
    k.add(C.woodLight, lathe([[0.1, 0], [0.12, 0.2], [0, 0.2]], 10), mat([-0.95, 0, -0.7]));
    for (let i = 0; i < 4; i++) k.cyl(C.woodDark, 0.008, 0.008, 0.6, [-0.95 + (i - 1.5) * 0.03, 0.4, -0.7], [0.15 * (i - 1.5), 0, 0.1 * (i - 1.5)], 4);
    for (let i = 0; i < 4; i++) k.sphere(C.paper, 0.03, [-0.95 + (i - 1.5) * 0.03 + 0.1 * (i - 1.5) * 0.3, 0.7, -0.7 + 0.15 * (i - 1.5) * 0.3], [1, 1.3, 1], 8);
    return k;
  }, []);

  const flames = useRef<THREE.Group>(null);
  const sparks = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Mesh>(null);
  const flare = useRef({ t: 0 });
  const glowTex = useMemo(glowTexture, []);
  const flameMats = useMemo(
    () => ["#ff8a4c", "#ffb347", "#ffe08a"].map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: true, opacity: 0.95 })),
    [],
  );
  const base = useMemo(() => ["#ff8a4c", "#ffb347", "#ffe08a"].map((c) => new THREE.Color(c)), []);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    flare.current.t = Math.max(0, flare.current.t - dt * 0.6);
    const big = 1 + flare.current.t * 0.8;
    const g = glowAmount();
    flames.current?.children.forEach((f, i) => {
      const k = 0.85 + 0.15 * Math.sin(t * (9 + i * 3) + i) + 0.08 * Math.sin(t * 23 + i * 2);
      f.scale.set(1 + 0.08 * Math.sin(t * 7 + i), k * big, 1 + 0.08 * Math.cos(t * 6 + i));
      f.rotation.y = t * (0.6 + i * 0.3);
    });
    flameMats.forEach((m, i) => m.color.copy(base[i]).multiplyScalar(1.1 + g * 1.4));
    if (glow.current) {
      const m = glow.current.material as THREE.MeshBasicMaterial;
      m.opacity = (0.35 + 0.65 * g) * (0.9 + 0.1 * Math.sin(t * 11));
      glow.current.scale.setScalar(1 + flare.current.t * 0.4);
    }
    // Sparks drift up and fade, then start again
    sparks.current?.children.forEach((s, i) => {
      const k = (t * (0.35 + (i % 3) * 0.1) + i * 0.37) % 1;
      s.position.set(Math.sin(i * 2.4 + t * 0.8) * 0.15 * (1 + k), 0.4 + k * (1.6 + flare.current.t), Math.cos(i * 1.7 + t * 0.6) * 0.15 * (1 + k));
      s.scale.setScalar((1 - k) * (0.6 + g * 0.6));
    });
  });

  return (
    <Interactive
      hoverScale={0.03}
      label="Campfire · add a log"
      colors={["#ffb347", "#ff8a4c", "#ffe08a"]}
      onHit={(e) => {
        flare.current.t = 1;
        sayAbove(e, "Thanks for walking all the way here. Pull up a log.", 1.2);
      }}
    >
      <KitView kit={kit} outline={INK.thin} />
      {/* Warm light on the ground around the fire */}
      <mesh ref={glow} rotation-x={-Math.PI / 2} position-y={0.035} renderOrder={1}>
        <planeGeometry args={[3.6, 3.6]} />
        <meshBasicMaterial map={glowTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <group ref={flames} position-y={0.08}>
        {[
          [0.24, 0.75],
          [0.18, 0.6],
          [0.11, 0.42],
        ].map(([r, h], i) => (
          <mesh key={i} material={flameMats[i]} position-y={h / 2}>
            <coneGeometry args={[r, h, 7]} />
          </mesh>
        ))}
      </group>
      <group ref={sparks}>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} material={flameMats[2]}>
            <sphereGeometry args={[0.025, 6, 4]} />
          </mesh>
        ))}
      </group>
    </Interactive>
  );
}

/* ---------- Telescope ---------- */

export function Telescope() {
  const kit = useMemo(() => {
    const k = new Kit();
    // Tripod
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      k.add(C.woodDark, taperedTube([new THREE.Vector3(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42), new THREE.Vector3(0, 1.05, 0)], 0.035, 0.03, { flare: 0, radial: 6, segments: 4 }));
    }
    k.sphere(C.ink, 0.07, [0, 1.07, 0], 1, 10);
    // Tube pointing up at the sky: brass-yellow with dark bands
    const tube = new Kit();
    tube.add(C.berry500, lathe([[0.075, -0.45], [0.085, -0.1], [0.1, 0.35], [0.11, 0.55], [0, 0.55]], 16));
    tube.add(C.sun500, new THREE.TorusGeometry(0.1, 0.018, 6, 18), mat([0, 0.4, 0], [Math.PI / 2, 0, 0]));
    tube.add(C.sun500, new THREE.TorusGeometry(0.084, 0.015, 6, 18), mat([0, -0.1, 0], [Math.PI / 2, 0, 0]));
    tube.add(C.ink, new THREE.CylinderGeometry(0.035, 0.04, 0.14, 10), mat([0, -0.5, 0]));
    tube.add(C.sky300, new THREE.CylinderGeometry(0.09, 0.09, 0.02, 16), mat([0, 0.555, 0]));
    for (const { color, geometry } of tube.geometries()) k.add(color, geometry, mat([0, 1.12, 0], [0, 0, -0.75]));
    // A star map left on a little stool
    k.cyl(C.woodLight, 0.16, 0.16, 0.05, [0.55, 0.42, 0.25], undefined, 12);
    for (const [x, z] of [[0.45, 0.17], [0.65, 0.17], [0.55, 0.37]]) k.cyl(C.woodDark, 0.02, 0.02, 0.4, [x, 0.2, z], undefined, 5);
    k.box(C.lilac300, [0.22, 0.01, 0.16], [0.55, 0.45, 0.25], [0, 0.4, 0], 0.005);
    return k;
  }, []);
  return (
    <Interactive
      hoverScale={0.05}
      label="Telescope · take a look"
      colors={["#ffffff", C.sun300, C.lilac300]}
      onHit={(e) => sayAbove(e, "Clear skies tonight. Lots of ideas up there.", 1.4)}
    >
      <KitView kit={kit} outline={INK.thin} />
    </Interactive>
  );
}
