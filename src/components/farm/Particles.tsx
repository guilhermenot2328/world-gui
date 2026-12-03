import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { drainBursts, drainDust } from "./fx";
import { daylight } from "./daylight";
import { toon } from "./toon";
import { journey } from "./state";
import { C } from "./palette";

const MAX = 220;

/** Click bursts: little petals and sparkles that pop out, tumble and fade. */
export function Bursts() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.OctahedronGeometry(0.07, 0).scale(1, 0.35, 0.7), []);
  const parts = useMemo(
    () =>
      Array.from({ length: MAX }, () => ({
        life: 0,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        up: new THREE.Vector3(),
        rot: new THREE.Euler(),
        spin: new THREE.Vector3(),
      })),
    [],
  );
  const cursor = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    for (const b of drainBursts()) {
      for (let i = 0; i < b.count; i++) {
        const idx = cursor.current;
        const p = parts[idx];
        cursor.current = (idx + 1) % MAX;
        p.life = 1;
        p.pos.copy(b.point);
        p.up.copy(b.up);
        const side = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        p.vel.copy(side).multiplyScalar(1.6 + Math.random() * 1.8).addScaledVector(b.up, 2.2 + Math.random() * 2);
        p.spin.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
        m.setColorAt(idx, color.set(b.colors[i % b.colors.length]));
      }
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    let alive = 0;
    parts.forEach((p, i) => {
      if (p.life > 0) {
        alive++;
        p.life -= dt * 0.9;
        p.vel.addScaledVector(p.up, -7 * dt).multiplyScalar(1 - 1.8 * dt);
        p.pos.addScaledVector(p.vel, dt);
        p.rot.x += p.spin.x * dt;
        p.rot.y += p.spin.y * dt;
        p.rot.z += p.spin.z * dt;
        dummy.position.copy(p.pos);
        dummy.rotation.copy(p.rot);
        dummy.scale.setScalar(Math.max(0, Math.sin(Math.min(1, p.life) * Math.PI) * 1.3));
      } else {
        dummy.scale.setScalar(0);
      }
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.visible = alive > 0;
  });

  return <instancedMesh ref={mesh} args={[geo, toon("#ffffff"), MAX]} frustumCulled={false} />;
}


/* ---------- Dust: soft puffs where Guilherme's feet land ---------- */

const DUST = 36;

export function Dust() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.IcosahedronGeometry(0.05, 1), []);
  const parts = useMemo(() => Array.from({ length: DUST }, () => ({ life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 1 })), []);
  const cursor = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const side = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    for (const puff of drainDust()) {
      for (let i = 0; i < 3; i++) {
        const p = parts[cursor.current];
        cursor.current = (cursor.current + 1) % DUST;
        p.life = 1;
        p.size = 0.7 + Math.random() * 0.6;
        side.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
        side.addScaledVector(puff.up, -side.dot(puff.up)).normalize();
        p.pos.copy(puff.point).addScaledVector(side, 0.05);
        p.vel.copy(side).multiplyScalar(0.35 + Math.random() * 0.3).addScaledVector(puff.up, 0.25 + Math.random() * 0.2);
      }
    }
    let alive = 0;
    parts.forEach((p, i) => {
      if (p.life > 0) {
        alive++;
        p.life -= dt * 1.5;
        p.vel.multiplyScalar(1 - 3 * dt);
        p.pos.addScaledVector(p.vel, dt);
        const k = 1 - Math.max(0, p.life);
        dummy.position.copy(p.pos);
        dummy.scale.setScalar(Math.max(0, p.size * (0.5 + k * 1.3) * Math.sin(Math.max(0, p.life) * Math.PI)));
      } else dummy.scale.setScalar(0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.visible = alive > 0;
  });

  return <instancedMesh ref={mesh} args={[geo, toon("#efdcbd"), DUST]} frustumCulled={false} />;
}

/**
 * Ambient life around Guilherme: drifting petals in the breeze and, near the
 * flowers, a few fluttering butterflies. Recycled around the camera's focus.
 */
export function Ambient() {
  const petals = useRef<THREE.InstancedMesh>(null);
  const flies = useRef<THREE.Group>(null);
  const COUNT = 46;
  const geo = useMemo(() => new THREE.CircleGeometry(0.06, 5).scale(1, 0.6, 1), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.9 }), []);
  const seeds = useMemo(() => Array.from({ length: COUNT }, () => ({ o: new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5), s: Math.random() * 10, k: 0.6 + Math.random() * 0.8 })), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorsSet = useRef(false);
  const v = useMemo(() => ({ p: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(), heading: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 1)) }), []);
  const scare = useRef(0);
  const phases = useMemo(() => [0, 0, 0, 0], []);
  const flaps = useMemo(() => [0, 0, 0, 0], []);
  const fireflies = useRef<THREE.InstancedMesh>(null);
  const FLIES = 28;
  const flyGeo = useMemo(() => new THREE.SphereGeometry(0.035, 6, 4), []);
  const flyMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff1a0").multiplyScalar(2.6), toneMapped: false }), []);
  const flySeeds = useMemo(() => Array.from({ length: FLIES }, () => ({ x: Math.random() * 2 - 1, z: Math.random() * 2 - 1, y: Math.random(), s: Math.random() * 10 })), []);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    // Butterflies take off and keep their distance while Guilherme walks, then settle back
    scare.current = THREE.MathUtils.damp(scare.current, Math.abs(journey.speed) > 0.3 ? 1 : 0, Math.abs(journey.speed) > 0.3 ? 1.2 : 0.6, dt);

    // Fireflies wake up at dusk
    const ff = fireflies.current;
    if (ff) {
      const glow = THREE.MathUtils.smoothstep(daylight.night, 0.3, 0.9) * (1 - journey.macro);
      ff.visible = glow > 0.02;
      if (ff.visible) {
        flySeeds.forEach((f, i) => {
          v.p.copy(journey.pos)
            .addScaledVector(journey.right, f.x * 7 + Math.sin(t * 0.4 + f.s) * 0.8)
            .addScaledVector(journey.forward, f.z * 6 + 2 + Math.cos(t * 0.3 + f.s) * 0.8)
            .addScaledVector(journey.up, 0.4 + f.y * 1.8 + Math.sin(t * 0.9 + f.s) * 0.25);
          dummy.position.copy(v.p);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(glow * (0.55 + 0.45 * Math.sin(t * (2 + f.s * 0.3) + f.s * 7)) ** 2 * 1.4);
          dummy.updateMatrix();
          ff.setMatrixAt(i, dummy.matrix);
        });
        ff.instanceMatrix.needsUpdate = true;
      }
    }
    const m = petals.current;
    if (!m) return;
    const show = 1 - journey.macro;
    m.visible = show > 0.05;
    if (!colorsSet.current) {
      const c = new THREE.Color();
      seeds.forEach((_, i) => m.setColorAt(i, c.set([C.berry300, C.paper, C.sun300, C.lilac300][i % 4])));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      colorsSet.current = true;
    }
    seeds.forEach((sd, i) => {
      // Petals drift sideways on the wind and slowly fall, looping in a box around Guilherme
      const k = (t * 0.06 * sd.k + sd.o.y) % 1;
      const x = ((sd.o.x * 26 + t * 0.9 * sd.k) % 26) - 13;
      const z = sd.o.z * 22 - 6;
      const y = 5.5 - k * 5.5;
      v.p.copy(journey.pos).addScaledVector(journey.right, x).addScaledVector(journey.forward, z).addScaledVector(journey.up, y);
      dummy.position.copy(v.p);
      dummy.rotation.set(t * sd.k + sd.s, t * 0.7 + sd.s, Math.sin(t + sd.s));
      dummy.scale.setScalar(show * Math.sin(k * Math.PI));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;

    // Butterflies: figure-of-eight loops around spots near the trail
    flies.current?.children.forEach((b, i) => {
      const sc = scare.current;
      // Advance each butterfly's own phase: changing speed then never makes it jump
      phases[i] += dt * (0.7 + i * 0.13) * (1 + sc * 0.5);
      const a = phases[i] + i * 2;
      const r = 2.5 + i * 0.6 + sc * 2.5;
      v.p.copy(journey.pos)
        .addScaledVector(journey.right, Math.sin(a) * r + (i % 2 ? 3 : -3) * (1 + sc * 0.8))
        .addScaledVector(journey.forward, Math.sin(a * 2) * 1.6 + 2 + i + sc * 2)
        .addScaledVector(journey.up, 0.8 + Math.sin(a * 3) * 0.3 + i * 0.15 + sc * (1.6 + i * 0.3));
      // Fly toward that spot instead of snapping to it: they glide after Guilherme,
      // face where they're going, and only jump when he is suddenly far away
      const prev = v.prev.copy(b.position);
      if (b.position.distanceToSquared(v.p) > 200 || b.position.lengthSq() < 1) b.position.copy(v.p);
      else b.position.lerp(v.p, 1 - Math.exp(-2.5 * dt));
      v.vel.subVectors(b.position, prev);
      v.vel.addScaledVector(journey.up, -v.vel.dot(journey.up));
      if (v.vel.lengthSq() > 1e-6) v.heading[i].lerp(v.vel.normalize(), 1 - Math.exp(-6 * dt)).normalize();
      b.up.copy(journey.up);
      b.lookAt(v.p.copy(b.position).add(v.heading[i]));
      flaps[i] += dt * (18 + scare.current * 6);
      const flap = Math.sin(flaps[i] + i) * 0.9;
      const wings = b.children[0];
      wings.children[0].rotation.y = flap;
      wings.children[1].rotation.y = -flap;
      b.visible = show > 0.5;
    });
  });

  const wingGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(0.12, 0.12, 0.2, 0.05, 0.16, -0.02);
    s.bezierCurveTo(0.2, -0.12, 0.06, -0.14, 0, 0);
    return new THREE.ShapeGeometry(s);
  }, []);

  return (
    <>
      <instancedMesh ref={petals} args={[geo, mat, COUNT]} frustumCulled={false} />
      <instancedMesh ref={fireflies} args={[flyGeo, flyMat, FLIES]} frustumCulled={false} />
      <group ref={flies}>
        {[C.sun500, C.berry300, C.lilac300, C.sky300].map((col, i) => (
          <group key={i}>
            {/* Wings lie flat; each flaps around the body axis */}
            <group rotation={[-Math.PI / 2, 0, 0]}>
              <mesh geometry={wingGeo}>
                <meshBasicMaterial color={col} side={THREE.DoubleSide} />
              </mesh>
              <mesh geometry={wingGeo} scale={[-1, 1, 1]}>
                <meshBasicMaterial color={col} side={THREE.DoubleSide} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </>
  );
}
