/*
  Small things that make the planet feel lived in: mushrooms, stumps and logs,
  haystacks, lanterns along the trail, far-away cottages, a well, beehives
  with bees, and a dock with a rowboat and lily pads on the lake.
*/
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Kit, blob, lathe, mat, prism, pumpkin, roundedBox, taperedTube } from "./geo";
import { INK, KitInstances, KitView, Instances, toon } from "./toon";
import { Interactive } from "./Interactive";
import { say } from "./fx";
import { C } from "./palette";
import { layout } from "./layout";
import { lanternGlass } from "./daylight";
import {
  LAKE,
  RP,
  WATER,
  heightAt,
  orient,
  randomDir,
  rng,
  surfaceDistance,
} from "./planet";

const matrix = (pos: THREE.Vector3, quat: THREE.Quaternion, s: number | [number, number, number]) =>
  new THREE.Matrix4().compose(pos, quat, Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));

/* ---------- Kits ---------- */

function mushroomKit(cap: string, spots: string, seed: number) {
  const k = new Kit();
  const r = rng(seed);
  const caps: [number, number, number, number][] = [
    [0, 0, 0, 1],
    [0.28, 0, 0.12, 0.6],
    [-0.22, 0, -0.1, 0.45],
  ];
  for (const [x, , z, s] of caps) {
    k.add(C.paper, lathe([[0.07, 0], [0.06, 0.18], [0.055, 0.32], [0, 0.32]], 8), mat([x, 0, z], [0, 0, 0], s));
    k.add(cap, lathe([[0.22, 0], [0.2, 0.06], [0.14, 0.13], [0.06, 0.17], [0, 0.18]], 12), mat([x, 0.3 * s, z], [0, 0, 0], s));
    for (let i = 0; i < 4; i++) {
      const a = r() * Math.PI * 2;
      k.sphere(spots, 0.025, [x + Math.cos(a) * 0.12 * s, (0.3 + 0.12) * s, z + Math.sin(a) * 0.12 * s], [1, 0.4, 1], 5);
    }
  }
  return k;
}

function stumpKit() {
  const k = new Kit();
  k.add(C.wood, lathe([[0.42, 0], [0.34, 0.08], [0.3, 0.3], [0.3, 0.42], [0, 0.42]], 14));
  k.cyl(C.woodLight, 0.26, 0.26, 0.02, [0, 0.42, 0], undefined, 14);
  k.add(C.woodDark, new THREE.TorusGeometry(0.15, 0.012, 4, 16), mat([0, 0.435, 0], [Math.PI / 2, 0, 0]));
  k.add(C.moss, blob(0.12, { detail: 1, amp: 0.3, seed: 2 }), mat([0.25, 0.08, 0.15], [0, 0, 0], [1.4, 0.6, 1]));
  return k;
}

function logKit() {
  const k = new Kit();
  k.cyl(C.wood, 0.2, 0.22, 1.5, [0, 0.2, 0], [0, 0, Math.PI / 2], 12);
  for (const x of [-0.76, 0.76]) k.cyl(C.woodLight, 0.18, 0.18, 0.02, [x, 0.2, 0], [0, 0, Math.PI / 2], 12);
  k.add(C.moss, blob(0.14, { detail: 1, amp: 0.3, seed: 5 }), mat([0.2, 0.38, 0], [0, 0, 0], [2, 0.5, 1]));
  k.add(C.berry300, blob(0.06, { detail: 0, amp: 0.2, seed: 1 }), mat([-0.3, 0.42, 0.05]));
  return k;
}

function haystackKit() {
  const k = new Kit();
  k.add(C.sun300, lathe([[0.8, 0], [0.75, 0.4], [0.55, 0.9], [0.25, 1.2], [0, 1.25]], 16));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    k.cone(C.sun500, 0.05, 0.3, [Math.cos(a) * 0.76, 0.12, Math.sin(a) * 0.76], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], 4);
  }
  return k;
}

function lanternKit() {
  const k = new Kit();
  // Post with a round finial; the arm grows out of the post and curls over the trail
  k.add(C.woodDark, taperedTube([new THREE.Vector3(0, -0.15, 0), new THREE.Vector3(0, 0.7, 0), new THREE.Vector3(0, 1.42, 0)], 0.05, 0.04, { flare: 0.6, radial: 8, segments: 8 }));
  k.sphere(C.woodDark, 0.055, [0, 1.45, 0], 1, 10);
  k.add(
    C.woodDark,
    taperedTube([new THREE.Vector3(0, 1.26, 0), new THREE.Vector3(0.1, 1.38, 0), new THREE.Vector3(0.24, 1.43, 0), new THREE.Vector3(0.34, 1.37, 0)], 0.024, 0.018, {
      flare: 0,
      radial: 6,
      segments: 12,
    }),
  );
  // Hook, cap and base of the lamp (the glowing glass is a separate instanced box)
  k.cyl(C.ink, 0.008, 0.008, 0.1, [0.34, 1.3, 0], undefined, 4);
  k.add(C.ink, new THREE.ConeGeometry(0.12, 0.08, 4), mat([0.34, 1.265, 0], [0, Math.PI / 4, 0]));
  k.box(C.ink, [0.15, 0.035, 0.15], [0.34, 1.02, 0], undefined, 0.01);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.cyl(C.ink, 0.008, 0.008, 0.2, [0.34 + x * 0.065, 1.13, z * 0.065], undefined, 4);
  return k;
}

function cottageKit(wall: string, roof: string) {
  const k = new Kit();
  // Stone plinth reaching into the ground, so a slope never shows a gap under the walls
  k.box(C.stoneDark, [1.52, 0.4, 1.22], [0, -0.1, 0], undefined, 0.05);
  k.add(wall, roundedBox(1.4, 1.0, 1.1, 0.06), mat([0, 0.5, 0]));
  const s = new THREE.Shape();
  s.moveTo(-0.85, 0);
  s.lineTo(0.85, 0);
  s.lineTo(0, 0.75);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
  g.translate(0, 0, -0.65);
  k.add(roof, g, mat([0, 1.0, 0]));
  k.box(C.woodDark, [0.3, 0.55, 0.05], [0.25, 0.3, 0.56], undefined, 0.02);
  k.box(C.glass, [0.28, 0.26, 0.05], [-0.3, 0.6, 0.56], undefined, 0.02);
  k.box(C.stone, [0.22, 0.5, 0.22], [-0.4, 1.55, -0.2], undefined, 0.03);
  return k;
}


/* ---------- Little scenes: wheelbarrows, picnics, birdhouses, pumpkins, cairns ---------- */

function wheelbarrowKit() {
  const k = new Kit();
  // Tray full of flowers, tipped forward onto its wheel
  const tray = new Kit();
  tray.add(C.berry500, lathe([[0.34, 0], [0.42, 0.06], [0.5, 0.3], [0.48, 0.32], [0, 0.32]], 4).scale(1.25, 1, 0.85).rotateY(Math.PI / 4), mat([0, 0, 0]));
  tray.add(C.soil500, new THREE.CylinderGeometry(0.42, 0.42, 0.04, 4).scale(1.25, 1, 0.85).rotateY(Math.PI / 4), mat([0, 0.29, 0]));
  const r = rng(51);
  for (let i = 0; i < 7; i++) {
    const x = (r() - 0.5) * 0.7;
    const z = (r() - 0.5) * 0.4;
    tray.add(C.grass500, blob(0.13, { detail: 1, amp: 0.2, seed: i + 60 }), mat([x, 0.36, z], [0, 0, 0], [1.2, 0.7, 1]));
    tray.add([C.sun500, C.paper, C.lilac500, C.berry300][i % 4], new THREE.CylinderGeometry(0.06, 0.045, 0.025, 5), mat([x + 0.03, 0.47, z]));
  }
  for (const { color, geometry } of tray.geometries()) k.add(color, geometry, mat([0.05, 0.38, 0], [0, 0, -0.12]));
  // Wheel at the front, handles and legs at the back
  k.add(C.ink, new THREE.TorusGeometry(0.17, 0.05, 8, 18), mat([0.68, 0.2, 0], [0, 0, 0]));
  k.cyl(C.sun500, 0.07, 0.07, 0.1, [0.68, 0.2, 0], [Math.PI / 2, 0, 0], 10);
  for (const z of [-0.24, 0.24]) {
    k.cyl(C.wood, 0.03, 0.03, 1.35, [0.0, 0.42, z], [0, 0, Math.PI / 2 - 0.22], 6);
    k.cyl(C.woodDark, 0.028, 0.028, 0.4, [-0.38, 0.2, z], [0, 0, 0.1], 6);
  }
  return k;
}

function picnicKit() {
  const k = new Kit();
  // Checked blanket: a base and a few stripes each way
  k.add(C.berry300, roundedBox(1.5, 0.03, 1.15, 0.012));
  for (let i = 0; i < 4; i++) k.box(C.paper, [0.13, 0.034, 1.15], [-0.55 + i * 0.37, 0, 0], undefined, 0);
  for (let i = 0; i < 3; i++) k.box(C.paper, [1.5, 0.036, 0.13], [0, 0, -0.38 + i * 0.38], undefined, 0);
  // Basket with a handle, apples, a teapot and two cups
  k.add(C.woodLight, lathe([[0.16, 0], [0.2, 0.05], [0.21, 0.2], [0, 0.2]], 14).scale(1.35, 1, 1), mat([-0.35, 0.02, -0.2]));
  k.add(C.wood, new THREE.TorusGeometry(0.18, 0.018, 6, 16, Math.PI), mat([-0.35, 0.2, -0.2], [0, 0, 0], [1.3, 1, 1]));
  for (const [x, z] of [[0.15, 0.25], [0.28, 0.32], [0.22, 0.16]]) k.sphere(x > 0.25 ? C.berry500 : C.grass500, 0.06, [x, 0.07, z], 1, 10);
  k.add(C.paper, lathe([[0.09, 0], [0.11, 0.06], [0.09, 0.13], [0.04, 0.15], [0, 0.17]], 12), mat([0.42, 0.02, -0.25]));
  k.cyl(C.paper, 0.015, 0.02, 0.1, [0.53, 0.1, -0.25], [0, 0, -0.9], 5);
  for (const [x, z] of [[0.2, -0.3], [0.55, 0.05]]) k.add(C.sky300, lathe([[0.04, 0], [0.05, 0.07], [0, 0.07]], 10), mat([x, 0.02, z]));
  return k;
}

function birdhouseKit() {
  const k = new Kit();
  k.add(C.woodDark, taperedTube([new THREE.Vector3(0, -0.15, 0), new THREE.Vector3(0, 0.7, 0), new THREE.Vector3(0.02, 1.35, 0)], 0.05, 0.04, { flare: 0.5, radial: 6, segments: 6 }));
  k.add(C.peach, roundedBox(0.3, 0.3, 0.28, 0.03), mat([0, 1.5, 0]));
  k.add(C.roof, prism(0.32, 0.17, 0.34, 0.04), mat([0, 1.65, 0]));
  k.cyl(C.ink, 0.055, 0.055, 0.02, [0, 1.52, 0.145], [Math.PI / 2, 0, 0], 12);
  k.cyl(C.wood, 0.012, 0.012, 0.12, [0, 1.43, 0.19], [Math.PI / 2, 0, 0], 5);
  // A little bird on the roof
  k.add(C.sky500, blob(0.06, { detail: 1, amp: 0.05, seed: 4 }), mat([0.05, 1.86, 0.02], [0, 0, 0], [1.3, 1, 1]));
  k.sphere(C.sky500, 0.04, [0.12, 1.9, 0.02], 1, 8);
  k.cone(C.sun500, 0.015, 0.04, [0.165, 1.9, 0.02], [0, 0, -Math.PI / 2], 5);
  k.cone(C.sky500, 0.03, 0.07, [-0.04, 1.88, 0.02], [0, 0, Math.PI / 2 + 0.4], 5);
  return k;
}

function pumpkinPatchKit() {
  const k = new Kit();
  const r = rng(33);
  const spots: [number, number, number][] = [
    [0, 0, 0.3],
    [0.42, 0.18, 0.2],
    [-0.36, 0.22, 0.22],
    [0.1, -0.38, 0.16],
  ];
  spots.forEach(([x, z, rad], i) => {
    k.add(i === 1 ? C.sun500 : C.orange, pumpkin(rad), mat([x, rad * 0.7, z], [0, r() * 3, 0]));
    k.cyl(C.grass700, 0.025, 0.035, 0.1, [x, rad * 1.4, z], [0.3, 0, 0.2], 6);
  });
  // Leaves and a curling vine
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    k.add(i % 2 ? C.grass500 : C.grass700, blob(0.13, { detail: 1, amp: 0.25, seed: i + 70 }), mat([Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.5], [0, 0, 0], [1.4, 0.35, 1]));
  }
  k.add(C.grass700, new THREE.TorusGeometry(0.35, 0.015, 5, 24, Math.PI * 1.4), mat([0.05, 0.04, 0], [Math.PI / 2, 0, 0]));
  return k;
}

function cairnKit() {
  const k = new Kit();
  const sizes = [0.32, 0.25, 0.19, 0.13];
  let y = 0;
  sizes.forEach((rad, i) => {
    const h = rad * 0.55;
    k.add(i % 2 ? C.stoneDark : C.stone, blob(rad, { detail: 1, amp: 0.25, seed: i + 90, flat: true }), mat([(i % 2 ? 1 : -1) * 0.03, y + h * 0.5, 0], [0, i, 0], [1, 0.55, 0.9]));
    y += h * 0.95;
  });
  k.add(C.moss, blob(0.1, { detail: 1, amp: 0.3, seed: 3 }), mat([0.2, 0.05, 0.1], [0, 0, 0], [1.5, 0.5, 1]));
  return k;
}

/* ---------- Scattered, instanced details ---------- */

export function Scatter() {
  const data = useMemo(() => {
    const { mushA, mushB, stumps, logs, hay, cottages, lanterns, lamps, wheelbarrows, picnics, birdhouses, pumpkinPatches, cairns } = layout();
    return {
      mushA,
      mushB,
      stumps,
      logs,
      hay,
      cottages,
      lanterns,
      lamps,
      scenes: [
        { kit: wheelbarrowKit(), matrices: wheelbarrows },
        { kit: picnicKit(), matrices: picnics },
        { kit: birdhouseKit(), matrices: birdhouses },
        { kit: pumpkinPatchKit(), matrices: pumpkinPatches },
        { kit: cairnKit(), matrices: cairns },
      ],
      kits: {
        mushA: mushroomKit(C.coral, C.paper, 1),
        mushB: mushroomKit(C.lilac500, C.paper, 2),
        stump: stumpKit(),
        log: logKit(),
        hay: haystackKit(),
        lantern: lanternKit(),
        cottages: [cottageKit(C.paper, C.roof), cottageKit(C.peach, C.roofDark), cottageKit(C.mint, C.coral)],
      },
      lampGeo: new THREE.BoxGeometry(0.12, 0.2, 0.12),
    };
  }, []);

  return (
    <group>
      <KitInstances kit={data.kits.mushA} matrices={data.mushA} outline={INK.thin} shadow={false} />
      <KitInstances kit={data.kits.mushB} matrices={data.mushB} outline={INK.thin} shadow={false} />
      <KitInstances kit={data.kits.stump} matrices={data.stumps} outline={INK.thin} shadow={false} />
      <KitInstances kit={data.kits.log} matrices={data.logs} outline={INK.thin} shadow={false} />
      <KitInstances kit={data.kits.hay} matrices={data.hay} outline={INK.thin} />
      {data.scenes.map((sc, i) => (
        <KitInstances key={`scene${i}`} kit={sc.kit} matrices={sc.matrices} outline={INK.thin} shadow={i !== 4} />
      ))}
      {data.kits.cottages.map((k, i) => (
        <KitInstances key={i} kit={k} matrices={data.cottages[i]} />
      ))}
      <KitInstances kit={data.kits.lantern} matrices={data.lanterns} outline={INK.thin} shadow={false} />
      <Instances geometry={data.lampGeo} material={lanternGlass} matrices={data.lamps} outline={INK.thin} shadow={false} />
    </group>
  );
}

/* ---------- The well (by the farmhouse) ---------- */

export function Well() {
  const kit = useMemo(() => {
    const k = new Kit();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.add(C.stone, blob(0.2, { detail: 1, amp: 0.25, seed: i, flat: true }), mat([Math.cos(a) * 0.55, 0.22, Math.sin(a) * 0.55], [0, -a, 0], [1, 1.2, 0.8]));
      k.add(C.stoneDark, blob(0.18, { detail: 1, amp: 0.25, seed: i + 20, flat: true }), mat([Math.cos(a + 0.26) * 0.55, 0.52, Math.sin(a + 0.26) * 0.55], [0, -a, 0], [1, 0.9, 0.8]));
    }
    k.cyl(C.waterDeep, 0.45, 0.45, 0.04, [0, 0.5, 0], undefined, 16);
    for (const x of [-0.62, 0.62]) k.cyl(C.woodDark, 0.05, 0.06, 1.5, [x, 1.0, 0], undefined, 8);
    k.cyl(C.wood, 0.05, 0.05, 1.4, [0, 1.45, 0], [0, 0, Math.PI / 2], 8);
    k.add(C.roof, new THREE.CylinderGeometry(0.95, 0.95, 1.5, 3, 1, false), mat([0, 2.0, 0], [Math.PI / 2, 0, Math.PI / 6], [1, 1, 0.6]));
    return k;
  }, []);
  const bucket = useRef<THREE.Group>(null);
  const s = useRef({ t: 9 });
  useFrame((_, dt) => {
    s.current.t += dt;
    const k = s.current.t;
    const down = k < 1.2 ? k / 1.2 : k < 2.4 ? 1 - (k - 1.2) / 1.2 : 0;
    if (bucket.current) bucket.current.position.y = 1.2 - down * 0.85;
  });
  return (
    <Interactive
      label="Well · draw some water"
      colors={[C.water, C.sky300, "#ffffff"]}
      onHit={(e) => {
        s.current.t = 0;
        say(e.point.clone().addScaledVector(e.point.clone().normalize(), 1.4), e.camera, "Fresh water. Very fresh.");
      }}
    >
      <KitView kit={kit} />
      <group ref={bucket} position={[0, 1.2, 0]}>
        <mesh position={[0, 0.13, 0]} material={toon(C.ink)}>
          <cylinderGeometry args={[0.008, 0.008, 0.3, 4]} />
        </mesh>
        <mesh material={toon(C.woodLight)}>
          <cylinderGeometry args={[0.12, 0.1, 0.16, 10]} />
        </mesh>
      </group>
    </Interactive>
  );
}

/* ---------- Beehives with bees (by the fields) ---------- */

export function Beehives() {
  const kit = useMemo(() => {
    const k = new Kit();
    for (const [x, z] of [
      [0, 0],
      [0.9, 0.2],
    ]) {
      k.box(C.woodDark, [0.6, 0.12, 0.5], [x, 0.06, z], undefined, 0.02);
      for (let i = 0; i < 3; i++) k.add(i % 2 ? C.paper2 : C.paper, roundedBox(0.52, 0.22, 0.44, 0.03), mat([x, 0.24 + i * 0.22, z]));
      k.add(C.roof, roundedBox(0.62, 0.08, 0.54, 0.03), mat([x, 0.9, z]));
      k.box(C.ink, [0.18, 0.04, 0.02], [x, 0.18, z + 0.225], undefined, 0);
    }
    return k;
  }, []);
  const bees = useRef<THREE.Group>(null);
  const s = useRef({ buzz: 0 });
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    s.current.buzz = Math.max(0, s.current.buzz - dt * 0.4);
    const r = 0.9 + s.current.buzz * 1.2;
    bees.current?.children.forEach((b, i) => {
      const a = t * (1.6 + i * 0.3 + s.current.buzz * 3) + i * 1.7;
      b.position.set(0.45 + Math.cos(a) * r * (0.6 + (i % 3) * 0.2), 0.9 + Math.sin(a * 2.3) * 0.3 + (i % 2) * 0.3, 0.1 + Math.sin(a) * r * 0.7);
    });
  });
  return (
    <Interactive
      label="Beehives · careful"
      colors={[C.sun500, C.ink]}
      onHit={(e) => {
        s.current.buzz = 1;
        say(e.point.clone().addScaledVector(e.point.clone().normalize(), 1.2), e.camera, "Bzzzz.");
      }}
    >
      <KitView kit={kit} outline={INK.thin} />
      <group ref={bees}>
        {Array.from({ length: 7 }).map((_, i) => (
          <mesh key={i} scale={[1, 0.8, 1.3]} material={toon(C.sun500)}>
            <sphereGeometry args={[0.045, 8, 6]} />
          </mesh>
        ))}
      </group>
    </Interactive>
  );
}

/* ---------- The lake: dock, rowboat, lily pads ---------- */

export function LakeLife({ shoreToward }: { shoreToward: THREE.Vector3 }) {
  const setup = useMemo(() => {
    // Walk from the lake centre toward the bandstand until we reach the shore
    const dir = new THREE.Vector3();
    let shore = LAKE.clone();
    for (let t = 0; t <= 1; t += 0.01) {
      dir.copy(LAKE).lerp(shoreToward, t).normalize();
      if (heightAt(dir) > -0.25) {
        shore = dir.clone();
        break;
      }
    }
    const toLake = LAKE.clone().sub(shore);
    const dockQ = orient(shore, toLake);
    const dockPos = shore.clone().multiplyScalar(WATER + 0.25);

    const r = rng(17);
    const pads: THREE.Matrix4[] = [];
    const flowers: THREE.Matrix4[] = [];
    for (let i = 0; i < 60 && pads.length < 16; i++) {
      const d = LAKE.clone().multiplyScalar(RP).add(randomDir(r).multiplyScalar(3.2)).normalize();
      if (heightAt(d) > -0.6 || surfaceDistance(d, shore) < 1.5) continue;
      const q = orient(d, new THREE.Vector3(1, 0, 0), r() * 6.28);
      const p = d.clone().multiplyScalar(WATER + 0.02);
      pads.push(matrix(p, q, 0.7 + r() * 0.6));
      if (i % 3 === 0) flowers.push(matrix(p.clone().addScaledVector(d, 0.05), q, 1));
    }
    const boatDir = LAKE.clone().multiplyScalar(RP).addScaledVector(toLake.clone().normalize(), -0.5).normalize();
    return { dockQ, dockPos, pads, flowers, boatDir, toLake };
  }, [shoreToward]);

  const dock = useMemo(() => {
    const k = new Kit();
    for (let i = 0; i < 9; i++) k.box(i % 2 ? C.woodLight : C.wood, [1.1, 0.07, 0.32], [0, 0, i * 0.34], undefined, 0.02);
    for (const x of [-0.5, 0.5]) for (const z of [0.2, 1.5, 2.8]) k.cyl(C.woodDark, 0.06, 0.07, 1.2, [x, -0.45, z], undefined, 8);
    return k;
  }, []);
  const boat = useMemo(() => {
    const k = new Kit();
    const hull = lathe([[0, 0], [0.35, 0.02], [0.5, 0.18], [0.52, 0.3], [0.48, 0.32]], 18);
    hull.scale(1, 1, 2.2);
    k.add(C.coral, hull);
    k.box(C.woodLight, [0.8, 0.05, 0.25], [0, 0.22, 0], undefined, 0.02);
    for (const s of [-1, 1]) k.cyl(C.woodDark, 0.025, 0.025, 1.3, [s * 0.6, 0.35, 0.1], [0.4, 0, s * 1.1], 6);
    return k;
  }, []);
  const padGeo = useMemo(() => new THREE.CylinderGeometry(0.35, 0.35, 0.03, 12, 1, false, 0.3, Math.PI * 1.85), []);
  const flowerGeo = useMemo(() => new THREE.ConeGeometry(0.1, 0.14, 6).translate(0, 0.07, 0), []);

  const boatRef = useRef<THREE.Group>(null);
  const rock = useRef({ v: 0, a: 0 });

  // Ripples: rings that open and fade around the boat and a few lily pads
  const ripples = useMemo(() => {
    const geo = new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2);
    const anchors = [setup.boatDir, setup.boatDir, ...setup.pads.slice(0, 6).map((m) => new THREE.Vector3().setFromMatrixPosition(m).normalize())];
    return anchors.map((dir, i) => ({
      dir,
      boat: i < 2,
      phase: i * 0.37,
      mesh: new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false })),
    }));
  }, [setup]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (const r of ripples) {
      const k = (t * (r.boat ? 0.45 : 0.3) + r.phase) % 1;
      r.mesh.position.copy(r.dir).multiplyScalar(WATER + 0.03);
      r.mesh.quaternion.copy(orient(r.dir, setup.toLake));
      r.mesh.scale.setScalar(r.boat ? 0.9 + k * 1.8 : 0.3 + k * 0.9);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) ** 1.6 * (r.boat ? 0.55 : 0.4);
    }
  });

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const b = boatRef.current;
    if (!b) return;
    const rk = rock.current;
    rk.v += (-rk.a * 30 - rk.v * 2.5) * dt;
    rk.a += rk.v * dt;
    b.position.copy(setup.boatDir).multiplyScalar(WATER + 0.02 + Math.sin(t * 1.4) * 0.03);
    b.quaternion.copy(orient(setup.boatDir, setup.toLake, Math.sin(t * 0.3) * 0.4));
    b.rotateZ(Math.sin(t * 1.1) * 0.04 + rk.a);
  });

  return (
    <group>
      <group position={setup.dockPos} quaternion={setup.dockQ}>
        <Interactive label="Dock">
          <KitView kit={dock} />
        </Interactive>
      </group>
      <group ref={boatRef}>
        <Interactive
          label="Rowboat · give it a nudge"
          colors={[C.water, "#ffffff"]}
          onHit={(e) => {
            rock.current.v += 2.2;
            say(e.point.clone().addScaledVector(e.point.clone().normalize(), 1), e.camera, "Row, row…");
          }}
        >
          <KitView kit={boat} />
        </Interactive>
      </group>
      {ripples.map((r, i) => (
        <primitive key={i} object={r.mesh} renderOrder={3} />
      ))}
      <Instances geometry={padGeo} material={toon(C.moss)} matrices={setup.pads} outline={INK.thin} shadow={false} />
      <Instances geometry={flowerGeo} material={toon(C.berry300)} matrices={setup.flowers} outline={INK.thin} shadow={false} />
    </group>
  );
}
