import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Kit, blob, mat } from "./geo";
import { INK, KitInstances, KitView } from "./toon";
import { C } from "./palette";
import { RP, orient, randomDir, rng } from "./planet";
import { daylight } from "./daylight";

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

/* ---------- The sky: a full-screen gradient behind everything ---------- */

const skyShader = {
  uniforms: {
    uTop: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uLow: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunGlow: { value: new THREE.Color() },
    uSunY: { value: 0.8 },
    uAspect: { value: 1 },
    uStars: { value: 0 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = position.xy * 0.5 + 0.5;
      gl_Position = vec4(position.xy, 0.9999, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uTop, uMid, uLow, uHorizon, uSunGlow;
    uniform float uSunY, uAspect, uStars, uTime;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      float y = vUv.y;
      // Same bands as the page's CSS sky: horizon -> low -> mid -> top
      vec3 col = mix(uHorizon, uLow, smoothstep(0.0, 0.22, y));
      col = mix(col, uMid, smoothstep(0.22, 0.58, y));
      col = mix(col, uTop, smoothstep(0.58, 1.0, y));
      // A soft sun: bright core, wide warm halo; it sinks and warms through the day
      vec2 sp = vec2(0.82, uSunY);
      vec2 d = (vUv - sp) * vec2(uAspect, 1.0);
      float r = length(d);
      col = mix(col, uSunGlow, smoothstep(0.42, 0.0, r) * 0.55);
      col = mix(col, uSunGlow * 1.18, smoothstep(0.075, 0.06, r));
      // Stars at dusk, twinkling, only high in the sky
      vec2 cell = floor(vUv * vec2(uAspect, 1.0) * 70.0);
      float h = hash(cell);
      vec2 f = fract(vUv * vec2(uAspect, 1.0) * 70.0) - 0.5;
      float star = step(0.965, h) * smoothstep(0.12, 0.0, length(f + (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.6));
      star *= 0.6 + 0.4 * sin(uTime * (1.5 + h * 3.0) + h * 40.0);
      col += vec3(1.0, 0.96, 0.88) * star * uStars * smoothstep(0.35, 0.8, y) * (1.0 - smoothstep(0.1, 0.0, r));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export function SkyBackdrop() {
  const material = useMemo(() => new THREE.ShaderMaterial({ ...skyShader, uniforms: THREE.UniformsUtils.clone(skyShader.uniforms), depthWrite: false, depthTest: false }), []);
  useFrame((state) => {
    const u = material.uniforms;
    u.uTop.value.copy(daylight.top);
    u.uMid.value.copy(daylight.mid);
    u.uLow.value.copy(daylight.low);
    u.uHorizon.value.copy(daylight.horizon);
    u.uSunGlow.value.copy(daylight.sunGlow);
    u.uSunY.value = daylight.sunY;
    u.uStars.value = THREE.MathUtils.smoothstep(daylight.night, 0.35, 1);
    u.uAspect.value = state.size.width / Math.max(1, state.size.height);
    u.uTime.value = state.clock.elapsedTime;
  });
  return (
    <mesh material={material} frustumCulled={false} renderOrder={-1000}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}
