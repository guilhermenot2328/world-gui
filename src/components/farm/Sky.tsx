import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Kit, blob, mat, roundedBox } from "./geo";
import { INK, KitInstances, KitView, toonGradient } from "./toon";
import { C } from "./palette";
import { RP, orient, randomDir, rng } from "./planet";
import { daylight } from "./daylight";
import { journey } from "./state";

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

/** A long, flat cloud: a row of puffs on a soft base, for variety among the round ones. */
function longCloudKit(seed: number) {
  const k = new Kit();
  const r = rng(seed);
  k.add("#ffffff", blob(0.7, { detail: 2, amp: 0.1, seed }), mat([0, 0.05, 0], [0, 0, 0], [3.2, 0.55, 1.2]));
  for (let i = 0; i < 5; i++) {
    const x = -1.6 + i * 0.8 + (r() - 0.5) * 0.2;
    const rad = 0.45 + Math.sin((i / 4) * Math.PI) * 0.35 + r() * 0.1;
    k.add("#ffffff", blob(rad, { detail: 1, amp: 0.14, seed: seed + i }), mat([x, 0.2 + rad * 0.35, (r() - 0.5) * 0.3], [0, 0, 0], [1, 0.85, 0.95]));
  }
  return k;
}

/** Puffy clouds orbiting the planet, at a few heights, slowly drifting. */
export function Clouds() {
  const group = useRef<THREE.Group>(null);
  const kits = useMemo(() => [cloudKit(1), cloudKit(2), longCloudKit(3)], []);
  const mats = useMemo(() => {
    const r = rng(55);
    const out: THREE.Matrix4[][] = [[], [], []];
    const placed: THREE.Vector3[] = [];
    for (let i = 0, made = 0; i < 400 && made < 34; i++) {
      const d = randomDir(r);
      // Keep them spread out, so the sky never turns into one white lump
      if (placed.some((p) => p.dot(d) > 0.965)) continue;
      placed.push(d);
      const kind = made % 3;
      const alt = RP + 9.5 + r() * 5;
      const s = (kind === 2 ? 0.9 : 0.75) + r() * 0.9;
      out[kind].push(new THREE.Matrix4().compose(d.clone().multiplyScalar(alt), orient(d, new THREE.Vector3(1, 0.3, 0.2), r() * 6), new THREE.Vector3(s * 1.3, s * 0.9, s)));
      made++;
    }
    return out;
  }, []);
  // Clouds catch the sky's light: a soft glow in its colour keeps them airy,
  // pink and gold at sunset instead of turning into dark lumps at dusk
  const material = useMemo(() => new THREE.MeshToonMaterial({ color: "#ffffff", vertexColors: true, gradientMap: toonGradient() }), []);
  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.012;
    material.emissive.copy(daylight.sunGlow).multiplyScalar(0.22 + 0.38 * daylight.night);
  });
  return (
    <group ref={group}>
      {kits.map((kit, i) => (
        <KitInstances key={i} kit={kit} matrices={mats[i]} outline={INK.thin} shadow={false} material={material} />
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
    uNight: { value: 0 },
    uSpace: { value: 1 },
    uTime: { value: 0 },
    uInvProj: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
    uUp: { value: new THREE.Vector3(0, 1, 0) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying vec2 vNdc;
    void main() {
      vUv = position.xy * 0.5 + 0.5;
      vNdc = position.xy;
      gl_Position = vec4(position.xy, 0.9999, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uTop, uMid, uLow, uHorizon, uSunGlow, uUp;
    uniform float uSunY, uAspect, uStars, uNight, uSpace, uTime;
    uniform mat4 uInvProj, uCamWorld;
    varying vec2 vUv;
    varying vec2 vNdc;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float noise(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
        f.z);
    }
    float fbm(vec3 p) {
      float s = 0.0, a = 0.55;
      for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.07; a *= 0.48; }
      return s;
    }
    // Cloud density along a sky direction: big, puffy, flat-bottomed banks low over
    // the horizon, slowly drifting. Domain warping rounds the shapes into billows.
    float clouds(vec3 dir, float el) {
      vec3 p = dir * 2.3;
      p += uUp * dot(p, uUp) * 2.4;              // squash vertically: wide, flat clouds
      p += vec3(uTime * 0.01, 0.0, uTime * 0.006);
      vec3 w = vec3(noise(p * 1.7 + 3.1), noise(p * 1.7 + 7.7), noise(p * 1.7 + 1.3));
      float n = fbm(p + (w - 0.5) * 0.55);
      n += 0.08 * noise(p * 6.0);               // small puffs along the edges
      // A flat base: density fades out just below each bank
      float band = smoothstep(0.0, 0.07, el) * (1.0 - smoothstep(0.24, 0.5, el));
      return n * band;
    }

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

      // Painted clouds, fixed to the sky (they turn with the camera, not with the screen)
      vec4 v = uInvProj * vec4(vNdc, 1.0, 1.0);
      vec3 dir = normalize(mat3(uCamWorld) * normalize(v.xyz / v.w));
      float el = dot(dir, uUp);
      float c = clouds(dir, el);
      float edge = 0.47;
      float body = smoothstep(edge, edge + 0.012, c);
      // Lit tops, a cooler shaded underside, and a thin ink line like the rest of the world
      float lit = smoothstep(edge, edge + 0.16, clouds(normalize(dir + uUp * 0.025), el + 0.025));
      vec3 sky = col;
      vec3 shade = mix(mix(uMid, vec3(1.0), 0.45), uLow, 0.25);
      vec3 light = mix(vec3(1.0), uSunGlow, 0.35);
      vec3 cloud = mix(shade, light, lit);
      cloud = mix(cloud, cloud * vec3(0.62, 0.6, 0.78), uNight * 0.55);
      // Far, low clouds melt a little into the haze; none from space
      float alpha = body * (1.0 - uSpace) * mix(0.75, 0.97, smoothstep(0.02, 0.2, el));
      col = mix(col, cloud, alpha);
      float ink = smoothstep(edge - 0.006, edge, c) * (1.0 - smoothstep(edge + 0.004, edge + 0.01, c));
      col = mix(col, vec3(0.17, 0.13, 0.22), ink * 0.35 * (1.0 - uSpace));

      // The sun's core shines in front of thin clouds but behind thick ones
      col = mix(col, uSunGlow * 1.18, smoothstep(0.075, 0.06, r) * (1.0 - body * 0.85));

      // Stars at dusk, twinkling, only high in the sky and never over clouds
      vec2 cell = floor(vUv * vec2(uAspect, 1.0) * 70.0);
      float h = hash(cell);
      vec2 f = fract(vUv * vec2(uAspect, 1.0) * 70.0) - 0.5;
      float star = step(0.965, h) * smoothstep(0.12, 0.0, length(f + (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.6));
      star *= 0.6 + 0.4 * sin(uTime * (1.5 + h * 3.0) + h * 40.0);
      col += vec3(1.0, 0.96, 0.88) * star * uStars * smoothstep(0.35, 0.8, y) * (1.0 - smoothstep(0.1, 0.0, r)) * (1.0 - body);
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
    u.uNight.value = daylight.night;
    u.uSpace.value = THREE.MathUtils.smoothstep(journey.macro, 0.2, 0.7);
    u.uAspect.value = state.size.width / Math.max(1, state.size.height);
    u.uTime.value = state.clock.elapsedTime;
    u.uInvProj.value.copy(state.camera.projectionMatrixInverse);
    u.uCamWorld.value.copy(state.camera.matrixWorld);
    u.uUp.value.copy(state.camera.up);
  });
  return (
    <mesh material={material} frustumCulled={false} renderOrder={-1000}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}

/* ---------- Hot air balloons drifting around the planet ---------- */

function balloonKit(a: string, b: string, seed: number) {
  const k = new Kit();
  const profile = [
    [0.18, 0],
    [0.3, 0.1],
    [0.62, 0.45],
    [0.98, 1.1],
    [1.08, 1.6],
    [0.95, 2.15],
    [0.55, 2.5],
    [0, 2.6],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  // Gores in two alternating colours
  const GORES = 10;
  for (let i = 0; i < GORES; i++) {
    k.add(i % 2 ? a : b, new THREE.LatheGeometry(profile, 4, (i / GORES) * Math.PI * 2, (Math.PI * 2) / GORES));
  }
  k.add(C.paper, new THREE.TorusGeometry(0.19, 0.035, 6, 16), mat([0, 0.02, 0], [Math.PI / 2, 0, 0]));
  // Wicker basket and ropes
  k.add(C.woodLight, roundedBox(0.46, 0.34, 0.46, 0.06), mat([0, -0.72, 0]));
  k.add(C.wood, roundedBox(0.5, 0.06, 0.5, 0.03), mat([0, -0.55, 0]));
  for (const [x, z] of [
    [0.2, 0.2],
    [-0.2, 0.2],
    [0.2, -0.2],
    [-0.2, -0.2],
  ]) {
    const from = new THREE.Vector3(x, -0.55, z);
    const to = new THREE.Vector3(x * 0.85, 0.02, z * 0.85);
    const len = from.distanceTo(to);
    const mid = from.clone().add(to).multiplyScalar(0.5);
    // Lay the cylinder along +Z first, then aim it from the basket to the envelope
    const g = new THREE.CylinderGeometry(0.012, 0.012, len, 4).rotateX(Math.PI / 2);
    g.lookAt(to.clone().sub(from));
    k.add(C.ink, g, mat([mid.x, mid.y, mid.z]));
  }
  // A few sandbags hanging off the rim
  const r = rng(seed);
  for (let i = 0; i < 3; i++) k.sphere(C.soil300, 0.06, [0.25, -0.62 - r() * 0.05, -0.15 + i * 0.15], [1, 1.3, 1], 8);
  return k;
}

export function Balloons() {
  const group = useRef<THREE.Group>(null);
  const items = useMemo(() => {
    const kits = [balloonKit(C.berry500, C.sun300, 1), balloonKit(C.sky500, C.paper, 2), balloonKit(C.lilac500, C.peach, 3)];
    const dirs = [new THREE.Vector3(0.6, 0.55, 0.58), new THREE.Vector3(-0.7, 0.15, 0.7), new THREE.Vector3(0.1, -0.45, -0.89)];
    return kits.map((kit, i) => {
      const d = dirs[i].normalize();
      return { kit, dir: d, alt: RP + 11.5 + i * 0.9, quat: orient(d, new THREE.Vector3(1, 0, 0), i), phase: i * 2.1 };
    });
  }, []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    if (group.current) group.current.rotation.y -= dt * 0.018;
    items.forEach((it, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.position.copy(it.dir).multiplyScalar(it.alt + Math.sin(t * 0.5 + it.phase) * 0.35);
      g.quaternion.copy(it.quat);
      g.rotateY(Math.sin(t * 0.2 + it.phase) * 0.3);
      g.rotateZ(Math.sin(t * 0.7 + it.phase) * 0.04);
    });
  });
  return (
    <group ref={group}>
      {items.map((it, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} scale={1.15}>
          <KitView kit={it.kit} outline={INK.normal} shadow={false} />
        </group>
      ))}
    </group>
  );
}
