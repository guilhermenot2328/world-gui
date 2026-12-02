import { useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Kit, blob, mat } from "./geo";
import { INK, KitView } from "./toon";
import { C } from "./palette";
import { LAKE, RP, WATER, heightAt, orient, rng } from "./planet";
import { burst, say, tip } from "./fx";

const _dir = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** A point wandering around `home` on the planet: returns direction and heading. */
function wander(home: THREE.Vector3, radius: number, t: number, seed: number) {
  const ref = Math.abs(home.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3().crossVectors(home, ref).normalize();
  const b = new THREE.Vector3().crossVectors(home, a).normalize();
  const ang = t + seed * 2.1;
  const r = radius * (0.65 + 0.35 * Math.sin(t * 0.7 + seed));
  _dir.copy(home).multiplyScalar(RP).addScaledVector(a, Math.cos(ang) * r).addScaledVector(b, Math.sin(ang) * r).normalize();
  _fwd.copy(a).multiplyScalar(-Math.sin(ang)).addScaledVector(b, Math.cos(ang));
  return { dir: _dir, forward: _fwd };
}

/** Click to make an animal hop and say something. */
function useHop(lines: string[]) {
  const s = useRef({ y: 0, v: 0, n: 0 });
  const hop = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return;
    if (s.current.y === 0) s.current.v = 4.5;
    say(e.point.clone().addScaledVector(e.point.clone().normalize(), 0.9), e.camera, lines[s.current.n++ % lines.length]);
    burst(e.point, [C.paper, C.sun300], 8);
  };
  const step = (dt: number) => {
    const st = s.current;
    st.v -= 16 * dt;
    st.y = Math.max(0, st.y + st.v * dt);
    if (st.y === 0 && st.v < 0) st.v = 0;
    return st.y;
  };
  return { hop, step };
}

/** Cursor + hover label for an animal. */
const pointer = (label: string) => ({
  onPointerOver: (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = "pointer";
    tip(label, e.nativeEvent.clientX, e.nativeEvent.clientY);
  },
  onPointerMove: (e: ThreeEvent<PointerEvent>) => tip(label, e.nativeEvent.clientX, e.nativeEvent.clientY),
  onPointerOut: () => {
    document.body.style.cursor = "";
    tip(null);
  },
});

/* ---------- Sheep ---------- */

function sheepKit() {
  const k = new Kit();
  const r = rng(3);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    k.add(C.wool, blob(0.24, { detail: 1, amp: 0.25, seed: i }), mat([Math.cos(a) * 0.22, 0.62 + (r() - 0.5) * 0.12, Math.sin(a) * 0.3]));
  }
  k.add(C.wool, blob(0.36, { detail: 2, amp: 0.2, seed: 11 }), mat([0, 0.68, 0], [0, 0, 0], [1, 0.85, 1.25]));
  for (const x of [-0.16, 0.16]) for (const z of [-0.22, 0.22]) k.cyl(C.ink, 0.045, 0.04, 0.42, [x, 0.22, z], undefined, 6);
  return k;
}

function Sheep({ home, seed }: { home: THREE.Vector3; seed: number }) {
  const body = useMemo(sheepKit, []);
  const root = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const { hop, step } = useHop(["Baa.", "Baaa?", "…baa."]);
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime * 0.12;
    const w = wander(home, 2.4, t, seed);
    const y = step(dt);
    root.current?.position.copy(w.dir).multiplyScalar(RP + heightAt(w.dir) + y);
    root.current?.quaternion.copy(orient(w.dir, w.forward, 0, _q));
    // Graze: head dips now and then
    if (head.current) head.current.rotation.x = Math.max(0, Math.sin(state.clock.elapsedTime * 0.6 + seed)) * 0.7;
  });
  return (
    <group ref={root} onClick={hop} {...pointer("Sheep · say hi")}>
      <KitView kit={body} outline={INK.thin} />
      <group ref={head} position={[0, 0.72, 0.42]}>
        <mesh position={[0, -0.05, 0.12]} scale={[0.8, 0.9, 1.1]} castShadow>
          <sphereGeometry args={[0.17, 14, 12]} />
          <meshToonMaterial color="#4a3f5c" />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.15, 0.02, 0.06]} rotation={[0, 0, s * 1.1]} scale={[0.5, 1, 0.3]}>
            <sphereGeometry args={[0.1, 8, 6]} />
            <meshToonMaterial color="#4a3f5c" />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`e${s}`} position={[s * 0.07, 0.0, 0.24]}>
            <sphereGeometry args={[0.03, 8, 6]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        ))}
        <mesh position={[0, 0.1, 0.05]}>
          <icosahedronGeometry args={[0.13, 1]} />
          <meshToonMaterial color={C.wool} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------- Chickens ---------- */

function chickenKit(color: string) {
  const k = new Kit();
  k.add(color, blob(0.2, { detail: 2, amp: 0.12, seed: 2 }), mat([0, 0.3, 0], [0, 0, 0], [0.9, 0.9, 1.15]));
  k.add(color, blob(0.1, { detail: 1, amp: 0.2, seed: 5 }), mat([0, 0.38, -0.22], [0.6, 0, 0], [0.9, 1.5, 0.6]));
  for (const x of [-0.06, 0.06]) k.cyl(C.orange, 0.015, 0.015, 0.16, [x, 0.08, 0], undefined, 5);
  return k;
}

function Chicken({ home, seed, color }: { home: THREE.Vector3; seed: number; color: string }) {
  const body = useMemo(() => chickenKit(color), [color]);
  const root = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const { hop, step } = useHop(["Bawk!", "Bok bok.", "Bawk?"]);
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const w = wander(home, 1.3, t * 0.25, seed);
    const y = step(dt);
    root.current?.position.copy(w.dir).multiplyScalar(RP + heightAt(w.dir) + y);
    root.current?.quaternion.copy(orient(w.dir, w.forward, 0, _q));
    // Peck peck
    if (head.current) head.current.rotation.x = Math.max(0, Math.sin(t * 7 + seed * 3)) * 0.9 * (Math.sin(t * 0.8 + seed) > 0 ? 1 : 0);
  });
  return (
    <group ref={root} onClick={hop} {...pointer("Chicken · say hi")}>
      <KitView kit={body} outline={INK.thin} />
      <group ref={head} position={[0, 0.42, 0.14]}>
        <mesh position={[0, 0.1, 0.05]}>
          <sphereGeometry args={[0.11, 12, 10]} />
          <meshToonMaterial color={color} />
        </mesh>
        <mesh position={[0, 0.22, 0.04]} scale={[0.4, 1, 1]}>
          <sphereGeometry args={[0.06, 8, 6]} />
          <meshToonMaterial color={C.berry500} />
        </mesh>
        <mesh position={[0, 0.09, 0.17]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.035, 0.09, 6]} />
          <meshToonMaterial color={C.sun500} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.06, 0.13, 0.1]}>
            <sphereGeometry args={[0.018, 6, 6]} />
            <meshBasicMaterial color={C.ink} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ---------- Ducks on the lake ---------- */

function Duck({ seed }: { seed: number }) {
  const kit = useMemo(() => {
    const k = new Kit();
    k.add(C.paper, blob(0.22, { detail: 2, amp: 0.1, seed }), mat([0, 0.12, 0], [0, 0, 0], [0.85, 0.7, 1.2]));
    k.cone(C.paper, 0.1, 0.22, [0, 0.22, -0.28], [-0.9, 0, 0], 8);
    k.sphere(C.paper, 0.13, [0, 0.38, 0.18], 1, 12);
    k.cone(C.orange, 0.05, 0.14, [0, 0.36, 0.33], [Math.PI / 2, 0, 0], 8);
    k.sphere(C.ink, 0.022, [-0.07, 0.42, 0.27], 1, 6);
    k.sphere(C.ink, 0.022, [0.07, 0.42, 0.27], 1, 6);
    return k;
  }, [seed]);
  const root = useRef<THREE.Group>(null);
  const { hop: quack } = useHop(["Quack.", "Quack quack."]);
  useFrame((state) => {
    const t = state.clock.elapsedTime * 0.15;
    const w = wander(LAKE, 2.2, t, seed);
    root.current?.position.copy(w.dir).multiplyScalar(WATER + Math.sin(state.clock.elapsedTime * 2 + seed) * 0.02);
    root.current?.quaternion.copy(orient(w.dir, w.forward, 0, _q));
  });
  return (
    <group ref={root} onClick={quack} {...pointer("Duck · say hi")}>
      <KitView kit={kit} outline={INK.thin} shadow={false} />
    </group>
  );
}

/* ---------- Birds circling the planet ---------- */

function Bird({ seed }: { seed: number }) {
  const r = useMemo(() => rng(seed), [seed]);
  const cfg = useMemo(() => {
    const axis = new THREE.Vector3(r() - 0.5, 1, r() - 0.5).normalize();
    const start = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), r()).cross(axis).normalize();
    return { axis, start, alt: RP + 6 + r() * 4, speed: 0.08 + r() * 0.05, phase: r() * Math.PI * 2 };
  }, [r]);
  const root = useRef<THREE.Group>(null);
  const wl = useRef<THREE.Mesh>(null);
  const wr = useRef<THREE.Mesh>(null);
  const p = useMemo(() => new THREE.Vector3(), []);
  const n = useMemo(() => new THREE.Vector3(), []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const a = cfg.phase + t * cfg.speed;
    p.copy(cfg.start).applyAxisAngle(cfg.axis, a);
    n.copy(cfg.start).applyAxisAngle(cfg.axis, a + 0.01).sub(p).normalize();
    root.current?.position.copy(p).multiplyScalar(cfg.alt + Math.sin(t * 0.8 + cfg.phase) * 0.6);
    root.current?.quaternion.copy(orient(p, n, 0, _q));
    const flap = Math.sin(t * 9 + cfg.phase) * 0.6;
    if (wl.current) wl.current.rotation.z = flap;
    if (wr.current) wr.current.rotation.z = -flap;
  });
  return (
    <group ref={root} scale={0.9}>
      <mesh scale={[0.6, 0.5, 1.3]}>
        <sphereGeometry args={[0.16, 10, 8]} />
        <meshToonMaterial color={C.ink} />
      </mesh>
      <mesh ref={wl} position={[-0.05, 0, 0]}>
        <boxGeometry args={[0.6, 0.02, 0.18]} />
        <meshToonMaterial color={C.ink} />
      </mesh>
      <mesh ref={wr} position={[0.05, 0, 0]}>
        <boxGeometry args={[0.6, 0.02, 0.18]} />
        <meshToonMaterial color={C.ink} />
      </mesh>
    </group>
  );
}

export function Critters({ pasture, coop }: { pasture: THREE.Vector3; coop: THREE.Vector3 }) {
  return (
    <group>
      {[0, 1, 2, 3, 4].map((i) => (
        <Sheep key={`s${i}`} home={pasture} seed={i * 1.7} />
      ))}
      {[0, 1, 2].map((i) => (
        <Chicken key={`c${i}`} home={coop} seed={i * 2.3} color={i === 1 ? C.soil300 : C.paper} />
      ))}
      {[0, 1, 2].map((i) => (
        <Duck key={`d${i}`} seed={i * 2.9 + 1} />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Bird key={`b${i}`} seed={100 + i * 17} />
      ))}
    </group>
  );
}
