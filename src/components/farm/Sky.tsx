import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Kit, blob, mat } from "./geo";
import { INK, KitInstances, KitView } from "./toon";
import { C } from "./palette";
import { RP, orient, randomDir, rng } from "./planet";

/** A round puffball cloud: it reads well from any angle, which matters on a tiny planet. */
function cloudKit(seed: number) {
  const k = new Kit();
  const r = rng(seed);
  k.add("#ffffff", blob(0.95, { detail: 2, amp: 0.12, seed }), mat([0, 0.25, 0]));
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r();
    const rad = 0.55 + r() * 0.25;
    k.add("#ffffff", blob(rad, { detail: 1, amp: 0.15, seed: seed + i }), mat([Math.cos(a) * 0.8, 0.05 + r() * 0.25, Math.sin(a) * 0.8], [0, 0, 0], [1, 0.85, 1]));
  }
  return k;
}

/** Puffy clouds orbiting the planet. */
export function Clouds() {
  const group = useRef<THREE.Group>(null);
  const kits = useMemo(() => [cloudKit(1), cloudKit(2)], []);
  const mats = useMemo(() => {
    const r = rng(55);
    const out: THREE.Matrix4[][] = [[], []];
    for (let i = 0; i < 18; i++) {
      const d = randomDir(r);
      const alt = RP + 8.5 + r() * 4;
      const s = 0.8 + r() * 0.9;
      out[i % 2].push(new THREE.Matrix4().compose(d.clone().multiplyScalar(alt), orient(d, new THREE.Vector3(1, 0.3, 0.2), r() * 6), new THREE.Vector3(s * 1.3, s * 0.9, s)));
    }
    return out;
  }, []);
  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.012;
  });
  return (
    <group ref={group}>
      {kits.map((kit, i) => (
        <KitInstances key={i} kit={kit} matrices={mats[i]} outline={INK.normal} shadow={false} />
      ))}
    </group>
  );
}

/** A small moon that circles the planet: mostly seen from space. */
export function Moon() {
  const ref = useRef<THREE.Group>(null);
  const kit = useMemo(() => {
    const k = new Kit();
    k.add(C.paper2, blob(2.2, { detail: 3, amp: 0.06, seed: 21 }));
    const r = rng(8);
    for (let i = 0; i < 7; i++) {
      // Craters: flattened discs sitting on the surface, squashed along the normal
      const n = randomDir(r);
      const s = 0.3 + r() * 0.25;
      k.add(
        C.sun300,
        new THREE.SphereGeometry(1, 14, 8),
        new THREE.Matrix4().compose(n.clone().multiplyScalar(2.12), orient(n, new THREE.Vector3(1, 0, 0)), new THREE.Vector3(s, 0.12, s)),
      );
    }
    return k;
  }, []);
  useFrame((state) => {
    const t = state.clock.elapsedTime * 0.03 + 2.2;
    ref.current?.position.set(Math.cos(t) * 46, 14 + Math.sin(t * 0.7) * 6, Math.sin(t) * 46);
  });
  return (
    <group ref={ref}>
      <KitView kit={kit} outline={INK.bold} shadow={false} />
    </group>
  );
}
