import { useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { M, INK, toon } from "./toon";
import { lathe, roundedBox } from "./geo";
import { C } from "./palette";
import { journey } from "./state";
import { orient } from "./planet";
import { burst, dust, say, tip } from "./fx";

const O = INK.thin;
const SCALE = 0.86; // ~1.7 units tall: adult proportions, about 4 heads high

/* ---------- Proportions (model units, before SCALE) ---------- */
const HIP_Y = 1.0;
const THIGH = 0.45;
const SHIN = 0.45;
const ANKLE_TO_SOLE = 0.0475 + 0.04; // shoe centre below the ankle + half the shoe height
/** Lowers the model so the soles touch y = 0 exactly (no floating). */
const FOOT_OFFSET = -(HIP_Y - THIGH - SHIN - ANKLE_TO_SOLE);
const LEG = THIGH + SHIN;
const SHOULDER_X = 0.27;
const SHOULDER_Y = 1.46;

/* =========================================================
   Hair: one sculpted shell instead of a pile of blobs.
   A sphere slightly bigger than the head is trimmed along a clean
   hairline (forehead, around the ears, nape) and then swollen into a
   quiff that rises from the forehead and sweeps up to his right.
   ========================================================= */
function hairGeometry() {
  const R = 0.232;
  let g: THREE.BufferGeometry = new THREE.SphereGeometry(R, 72, 54);
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  g = mergeVertices(g).toNonIndexed();

  const p = g.attributes.position as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  // The hairline as a height that varies smoothly around the head:
  // high on the forehead, dipping at the temples, just above the ears, low at the nape.
  const LINE: [number, number][] = [
    [0, 0.56],
    [0.55, 0.48],
    [0.95, 0.26],
    [1.35, 0.14],
    [1.75, 0.08],
    [2.2, -0.18],
    [2.7, -0.3],
    [Math.PI, -0.34],
  ];
  const hairline = (az: number) => {
    const a = Math.abs(az);
    for (let i = 1; i < LINE.length; i++) {
      if (a <= LINE[i][0]) {
        const [a0, y0] = LINE[i - 1];
        const [a1, y1] = LINE[i];
        const t = (a - a0) / (a1 - a0);
        return y0 + (y1 - y0) * t * t * (3 - 2 * t);
      }
    }
    return LINE[LINE.length - 1][1];
  };
  // A side part: the line sits a little higher on one side of the forehead
  const keep = (v: THREE.Vector3) => {
    const az = Math.atan2(v.x, v.z);
    const part = 0.06 * Math.exp(-(((az + 0.4) / 0.35) ** 2));
    return v.y > hairline(az) + part;
  };

  // Keep every triangle that touches the hair region, then slide the vertices
  // that fall outside up onto the hairline itself: a smooth edge, no stair-steps.
  const kept: number[] = [];
  const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const lineY = (v: THREE.Vector3) => {
    const az = Math.atan2(v.x, v.z);
    return hairline(az) + 0.06 * Math.exp(-(((az + 0.4) / 0.35) ** 2));
  };
  for (let i = 0; i < p.count; i += 3) {
    for (let k = 0; k < 3; k++) tri[k].fromBufferAttribute(p, i + k).normalize();
    if (!tri.some(keep)) continue;
    for (const v of tri) {
      if (!keep(v)) {
        const y = lineY(v);
        const xz = Math.sqrt(Math.max(0, 1 - y * y)) / Math.max(1e-6, Math.hypot(v.x, v.z));
        v.set(v.x * xz, y, v.z * xz);
      }
      kept.push(v.x * R, v.y * R, v.z * R);
    }
  }
  let out: THREE.BufferGeometry = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(kept, 3));
  out = mergeVertices(out);

  // A close, smooth cut: a touch fuller on the crown, tight on the sides and nape.
  const crown = new THREE.Vector3(0, 1, -0.2).normalize();
  const pp = out.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) {
    n.fromBufferAttribute(pp, i).normalize();
    let s = 1 + 0.13 * Math.exp(-(1 - n.dot(crown)) / 0.45);
    s -= 0.04 * Math.max(0, Math.abs(n.x) - 0.6) + 0.05 * Math.max(0, -n.y);
    // Thin out towards the hairline so the edge lies flush on the skin, no helmet rim
    const d = n.y - lineY(n);
    s -= 0.075 * (1 - THREE.MathUtils.smoothstep(d, 0, 0.2));
    pp.setXYZ(i, n.x * R * s, n.y * R * s, n.z * R * s);
  }
  out.computeVertexNormals();
  return out;
}

/* ---------- Hair locks ---------- */

/** Centre and radii of the scalp (head-local), which the hair locks follow. */
const SCALP_C = new THREE.Vector3(0, 0.012, -0.008);
const SCALP_R = new THREE.Vector3(0.216, 0.246, 0.226);

/**
 * One clump of hair: a flattened ribbon that follows a curve, swelling from a
 * thin root to its widest point and tapering to a soft point. The flat side
 * faces the skull, so overlapping clumps read as separate locks with ink between them.
 */
function lockGeometry(path: THREE.Vector3[], W: number, H: number, peak = 0.3, seg = 30, rad = 12, range: [number, number] = [0, 1], raise = 0, sharp = 0.7) {
  const curve = new THREE.CatmullRomCurve3(path, false, "centripetal");
  const pos: number[] = [];
  const index: number[] = [];
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = range[0] + (range[1] - range[0]) * (i / seg);
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T);
    N.copy(P).sub(SCALP_C).normalize();
    N.addScaledVector(T, -N.dot(T)).normalize();
    B.crossVectors(T, N).normalize();
    // Width: swells to `peak`, then tapers to a rounded point
    const grow = t < peak ? Math.sin((t / peak) * Math.PI * 0.5) : 1;
    const fall = t < peak ? 1 : Math.cos(((t - peak) / (1 - peak)) * Math.PI * 0.5) ** sharp;
    const k = Math.max(0.02, (0.25 + 0.75 * grow) * fall) * (t === 0 ? 0.2 : 1);
    // A partial piece (a sheen strip) narrows to points at both of its own ends
    const r = range[0] === 0 && range[1] === 1 ? 1 : Math.sin((i / seg) * Math.PI) ** 0.6;
    const w = W * k * r;
    const h = H * Math.max(0.05, k) * r;
    P.addScaledVector(N, raise * k);
    for (let j = 0; j < rad; j++) {
      const a = (j / rad) * Math.PI * 2;
      const cx = Math.cos(a);
      const sy = Math.sin(a);
      const up = sy > 0 ? sy : sy * 0.3; // flatter underside
      pos.push(
        P.x + B.x * cx * w + N.x * up * h,
        P.y + B.y * cx * w + N.y * up * h,
        P.z + B.z * cx * w + N.z * up * h,
      );
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < rad; j++) {
      const a = i * rad + j;
      const b = (i + 1) * rad + j;
      const c = i * rad + ((j + 1) % rad);
      const d = (i + 1) * rad + ((j + 1) % rad);
      index.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Head-local point from azimuth (0 = front, + = towards +x) and elevation, lifted off the skull. */
function shell(az: number, el: number, lift: number) {
  return new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az))
    .multiply(SCALP_R)
    .multiplyScalar(1 + lift)
    .add(SCALP_C);
}

/**
 * A clump that grows from the crown, follows the skull down with a soft puff
 * in the middle and ends in a pointed tip that tucks in slightly.
 */
function hang(az: number, elEnd: number, { w = 0.075, sway = 0, lift = 0.17, tip = 0.05, el0 = 1.2, puff = 0.05 } = {}) {
  const pts: THREE.Vector3[] = [];
  for (let k = 0; k <= 5; k++) {
    const t = k / 5;
    const el = el0 + (elEnd - el0) * t;
    const l = lift * (1 - t) + tip * t + puff * Math.sin(t * Math.PI);
    pts.push(shell(az + sway * t * t, el, l));
  }
  return lockGeometry(pts, w, w * 0.42, 0.28, 30, 12, [0, 1], 0, 1.25);
}

/**
 * The styled part, after the reference: a soft, rounded mop. Pointed bangs fall
 * over the forehead, side locks cover the top of the ears, the back ends in
 * points at the nape, and a couple of loose strands stick out on top.
 * Returns [main, sheen] geometries.
 */
function hairLocksGeometry() {
  const main: THREE.BufferGeometry[] = [];
  const light: THREE.BufferGeometry[] = [];

  // Bangs: [azimuth, end elevation, sway, width]. Uneven lengths, tips leaning to one side.
  const BANGS: [number, number, number, number][] = [
    [-0.92, 0.3, -0.12, 0.07],
    [-0.66, 0.17, -0.06, 0.078],
    [-0.4, 0.29, 0.0, 0.074],
    [-0.16, 0.07, 0.06, 0.08],
    [0.1, 0.24, 0.1, 0.078],
    [0.34, 0.11, 0.14, 0.08],
    [0.6, 0.27, 0.16, 0.074],
    [0.86, 0.15, 0.16, 0.07],
  ];
  BANGS.forEach(([az, el, sway, w], i) => {
    main.push(hang(az, el, { w, sway, tip: 0.07, puff: 0.06 }));
    // A light streak along a few of them, where the sun catches the fringe
    if (i === 2 || i === 5) {
      const pts = [0.15, 0.35, 0.55].map((t) => shell(az + sway * t * t, 1.2 + (el - 1.2) * t, 0.17 * (1 - t) + 0.07 * t + 0.06 * Math.sin(t * Math.PI) + 0.05));
      light.push(lockGeometry(pts, w * 0.28, w * 0.08, 0.5, 14, 8));
    }
  });

  // Sides: fuller locks over the top of each ear, tips pointing forward and down
  for (const sx of [-1, 1]) {
    for (const [a, el, w] of [
      [1.12, 0.14, 0.078],
      [1.4, 0.02, 0.082],
      [1.7, -0.02, 0.08],
      [2.0, -0.12, 0.08],
    ] as const) {
      main.push(hang(sx * a, el, { w, sway: -sx * 0.18, tip: 0.08, puff: 0.07 }));
    }
  }

  // Back: longer locks down to the nape, ending in points
  for (const [a, el] of [
    [2.3, -0.42],
    [2.6, -0.6],
    [2.9, -0.5],
    [-2.3, -0.48],
    [-2.6, -0.62],
    [-2.9, -0.55],
    [Math.PI, -0.66],
  ] as const) {
    main.push(hang(a, el, { w: 0.085, sway: 0.08 * Math.sign(a), el0: 1.05, tip: 0.05, puff: 0.08 }));
  }

  // Crown: a few short locks laid over the top, so it reads as hair, not a dome
  for (const [a, el] of [
    [0.4, 0.75],
    [-0.5, 0.8],
    [1.3, 0.7],
    [-1.4, 0.65],
    [2.4, 0.55],
    [-2.5, 0.6],
  ] as const) {
    main.push(hang(a, el, { w: 0.07, el0: 1.45, lift: 0.17, tip: 0.13, puff: 0.04 }));
  }

  // Loose strands sticking out, like the cowlicks in the reference
  main.push(lockGeometry([shell(0.95, 1.05, 0.16), shell(1.15, 0.95, 0.27), shell(1.38, 0.97, 0.42), shell(1.5, 1.08, 0.52)], 0.032, 0.014, 0.3, 20, 8));
  main.push(lockGeometry([shell(1.55, 0.55, 0.14), shell(1.75, 0.42, 0.26), shell(1.9, 0.38, 0.38)], 0.03, 0.013, 0.3, 18, 8));
  main.push(lockGeometry([shell(-1.35, 0.65, 0.15), shell(-1.6, 0.5, 0.27), shell(-1.78, 0.48, 0.37)], 0.028, 0.012, 0.3, 18, 8));

  const merge = (gs: THREE.BufferGeometry[]) => {
    const m = mergeGeometries(gs)!;
    m.computeVertexNormals();
    return m;
  };
  return [merge(main), merge(light)] as const;
}

/**
 * The hoodie body: a lathe profile, then widened side to side towards the top
 * so the shoulders slope from the neck into the sleeves instead of the arms
 * being stuck onto a round barrel.
 */
function torsoGeometry() {
  const g = lathe(
    [
      [0.0, 0.0],
      [0.2, 0.0],
      [0.23, 0.07],
      [0.236, 0.28],
      [0.252, 0.44],
      [0.235, 0.52],
      [0.18, 0.585],
      [0.1, 0.625],
      [0.0, 0.635],
    ],
    28,
  );
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setX(i, p.getX(i) * (1 + 0.2 * THREE.MathUtils.smoothstep(y, 0.26, 0.5)));
  }
  g.computeVertexNormals();
  return g;
}

/** Soft contact shadow texture: anchors the feet to the ground. */
function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(43,34,56,0.55)");
  g.addColorStop(0.5, "rgba(43,34,56,0.25)");
  g.addColorStop(1, "rgba(43,34,56,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- Limbs ---------- */

function Leg({ legRef, kneeRef, footRef, x }: { legRef: RefObject<THREE.Group | null>; kneeRef: RefObject<THREE.Group | null>; footRef: RefObject<THREE.Group | null>; x: number }) {
  const shoe = useMemo(() => roundedBox(0.13, 0.08, 0.27, 0.035), []);
  return (
    <group ref={legRef} position={[x, HIP_Y, 0]}>
      <M color={C.jeans} outline={O} position={[0, -THIGH / 2, 0]}>
        <capsuleGeometry args={[0.083, THIGH - 0.12, 4, 12]} />
      </M>
      <group ref={kneeRef} position={[0, -THIGH, 0]}>
        <M color={C.jeans} outline={O} position={[0, -SHIN / 2, 0]}>
          <capsuleGeometry args={[0.072, SHIN - 0.1, 4, 12]} />
        </M>
        <M color={C.jeansDark} outline={false} position={[0, -SHIN + 0.06, 0]}>
          <cylinderGeometry args={[0.08, 0.078, 0.05, 12]} />
        </M>
        {/* Ankle pivot keeps the sole flat on the ground */}
        <group ref={footRef} position={[0, -SHIN, 0]}>
          <group position={[0, -0.0475, 0.045]}>
            <M color={C.sole} outline={O} geometry={shoe} />
            <M color={C.stoneDark} outline={false} position={[0, -0.028, 0]} scale={[1.03, 0.32, 1.02]} geometry={shoe} />
            <mesh position={[0.066, 0.008, -0.02]} material={toon(C.teal)}>
              <boxGeometry args={[0.006, 0.026, 0.14]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

function Arm({ armRef, elbowRef, side }: { armRef: RefObject<THREE.Group | null>; elbowRef: RefObject<THREE.Group | null>; side: number }) {
  return (
    <group ref={armRef} position={[side * SHOULDER_X, SHOULDER_Y, 0]}>
      <M color={C.hoodie} outline={O} position={[0, -0.19, 0]}>
        <capsuleGeometry args={[0.066, 0.26, 4, 10]} />
      </M>
      <group ref={elbowRef} position={[0, -0.38, 0]}>
        <M color={C.hoodie} outline={O} position={[0, -0.16, 0]}>
          <capsuleGeometry args={[0.06, 0.24, 4, 10]} />
        </M>
        <M color={C.hoodie2} outline={false} position={[0, -0.31, 0]}>
          <cylinderGeometry args={[0.064, 0.06, 0.05, 12]} />
        </M>
        <group position={[0, -0.39, 0]}>
          <M color={C.skin} outline={O} scale={[0.75, 1.05, 0.6]}>
            <sphereGeometry args={[0.06, 14, 12]} />
          </M>
          <M color={C.skin} outline={false} position={[-side * 0.038, 0.02, 0.022]} scale={[0.55, 1, 0.55]}>
            <sphereGeometry args={[0.024, 8, 8]} />
          </M>
        </group>
      </group>
    </group>
  );
}

const LINES = ["Hi, I'm Guilherme.", "Welcome to my farm.", "Scroll and I'll show you around.", "Try clicking the windmill.", "Nice to meet you!"];

/**
 * Guilherme, stylised: adult proportions, a simple Adventure-Time-like face,
 * a sculpted quiff, charcoal hoodie, indigo jeans and low sneakers.
 * The walk plants the feet (the hips drop as the legs open, the swinging knee
 * lifts, the sole stays flat), idles with weight shifts and an occasional
 * stretch, turns to look at you, and reacts when clicked.
 */
export function Character() {
  const camera = useThree((s) => s.camera);
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const chest = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const kneeL = useRef<THREE.Group>(null);
  const kneeR = useRef<THREE.Group>(null);
  const footL = useRef<THREE.Group>(null);
  const footR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const elbowL = useRef<THREE.Group>(null);
  const elbowR = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);

  const torso = useMemo(torsoGeometry, []);
  const pocket = useMemo(() => roundedBox(0.28, 0.12, 0.04, 0.02), []);
  const hips = useMemo(() => roundedBox(0.32, 0.16, 0.2, 0.06), []);
  const hair = useMemo(hairGeometry, []);
  const [locks, locksLight] = useMemo(hairLocksGeometry, []);
  const shadowTex = useMemo(shadowTexture, []);

  const s = useRef({
    phase: 0,
    walk: 0,
    facing: new THREE.Vector3(0, 0, 1),
    jumpY: 0,
    jumpV: 0,
    wave: 2.4,
    spin: 0,
    blink: 3,
    look: 0,
    stretch: 0,
    nextStretch: 7,
    clicks: 0,
    lastStep: 1,
  });
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const head3 = useMemo(() => new THREE.Vector3(), []);
  const stepPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, dt) => {
    const st = s.current;
    const t = state.clock.elapsedTime;
    const speed = journey.speed;
    const moving = Math.abs(speed) > 0.05;

    st.walk = THREE.MathUtils.damp(st.walk, moving ? 1 : 0, 6, dt);
    // Stride: one full cycle (two steps) per ~1.3 m walked
    st.phase += Math.min(Math.abs(speed) * 2.4, 10) * dt;

    // Facing: walking direction, or turn to look at the visitor when idle
    const inspecting = import.meta.env.DEV && (window as unknown as { __closeup?: unknown }).__closeup;
    if (inspecting || speed > 0.05) tmp.copy(journey.forward);
    else if (speed < -0.05) tmp.copy(journey.forward).negate();
    else if (journey.idle > 0.4) tmp.subVectors(journey.camera, journey.pos);
    else tmp.copy(st.facing);
    tmp.addScaledVector(journey.up, -tmp.dot(journey.up));
    if (tmp.lengthSq() > 1e-6) st.facing.lerp(tmp.normalize(), 1 - Math.exp(-6 * dt)).normalize();

    // Jump and twirl (click reactions)
    st.jumpV -= 20 * dt;
    st.jumpY = Math.max(0, st.jumpY + st.jumpV * dt);
    if (st.jumpY === 0 && st.jumpV < 0) st.jumpV = 0;
    st.spin = Math.max(0, st.spin - dt * 1.6);
    const spinAngle = st.spin > 0 ? (1 - st.spin) * Math.PI * 2 : 0;

    if (root.current) {
      root.current.position.copy(journey.pos).addScaledVector(journey.up, st.jumpY);
      root.current.quaternion.copy(orient(journey.up, st.facing, spinAngle, q));
    }
    // The contact shadow stays on the ground and fades while airborne
    if (shadow.current) {
      shadow.current.position.y = -st.jumpY / SCALE + 0.01;
      const k = 1 / (1 + st.jumpY * 2.5);
      shadow.current.scale.setScalar(k);
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = k;
    }

    /* ----- Legs: planted feet ----- */
    const w = st.walk;
    const A = 0.42 * w; // hip swing amplitude
    const angL = Math.sin(st.phase) * A;
    const angR = -angL;
    // A leg swings forward while its angle grows; that leg lifts its knee
    const swingL = Math.max(0, Math.cos(st.phase));
    const swingR = Math.max(0, -Math.cos(st.phase));
    const kneeLA = swingL * 1.05 * w;
    const kneeRA = swingR * 1.05 * w;
    legL.current!.rotation.x = -angL;
    legR.current!.rotation.x = -angR;
    kneeL.current!.rotation.x = kneeLA;
    kneeR.current!.rotation.x = kneeRA;
    // Keep each sole level with the ground
    footL.current!.rotation.x = angL - kneeLA;
    footR.current!.rotation.x = angR - kneeRA;

    // A puff of dust each time a foot lands (the swing changes direction)
    const stepSign = Math.sign(Math.cos(st.phase));
    if (stepSign !== st.lastStep && w > 0.6 && st.jumpY === 0) {
      const foot = stepSign > 0 ? footR.current : footL.current;
      if (foot) dust(foot.getWorldPosition(stepPos), journey.up);
    }
    st.lastStep = stepSign;

    // Hips drop as the legs open (the stance leg is straight, so the body must come down)
    const stance = Math.max(Math.abs(angL), Math.abs(angR));
    const drop = LEG * (1 - Math.cos(stance));
    const idleShift = Math.sin(t * 0.8) * (1 - w);
    if (body.current) {
      body.current.position.y = FOOT_OFFSET - drop + (1 - w) * Math.sin(t * 1.6) * 0.004;
      body.current.position.x = idleShift * 0.012;
      body.current.rotation.y = -angL * 0.25;
      body.current.rotation.z = idleShift * 0.015 + Math.sin(st.phase) * 0.025 * w;
    }
    if (chest.current) {
      chest.current.rotation.y = angL * 0.35;
      chest.current.rotation.x = w * 0.06;
      chest.current.scale.setScalar(1 + Math.sin(t * 1.6) * 0.005);
    }

    /* ----- Arms: swing opposite to the legs; wave and stretch on top ----- */
    st.wave = Math.max(0, st.wave - dt);
    const waving = st.wave > 0 ? Math.min(1, st.wave * 2) : 0;

    // An occasional stretch while standing around
    if (!moving && journey.idle > st.nextStretch) {
      st.stretch = 2.2;
      st.nextStretch = journey.idle + 9 + Math.random() * 6;
    }
    if (moving) st.nextStretch = 7;
    st.stretch = Math.max(0, st.stretch - dt);
    const sk = st.stretch > 0 ? Math.sin((1 - st.stretch / 2.2) * Math.PI) : 0;

    const armSwing = Math.sin(st.phase) * 0.45 * w;
    armL.current!.rotation.set(armSwing * (1 - sk), 0, THREE.MathUtils.lerp(-0.14, -2.75, sk));
    elbowL.current!.rotation.set(THREE.MathUtils.lerp(-0.18 - w * 0.3, -0.15, sk), 0, 0);

    const rx = -armSwing * (1 - waving) * (1 - sk);
    const rz = Math.max(THREE.MathUtils.lerp(0.14, 2.75, sk), THREE.MathUtils.lerp(0.14, 2.6, waving));
    armR.current!.rotation.set(rx, 0, rz);
    elbowR.current!.rotation.set(THREE.MathUtils.lerp(-0.18 - w * 0.3, -0.1, Math.max(waving, sk)), 0, waving * (0.3 + Math.sin(t * 12) * 0.3));

    if (head.current) {
      st.look = THREE.MathUtils.damp(st.look, moving ? 0 : Math.sin(t * 0.45) * 0.28, 2, dt);
      head.current.rotation.y = st.look;
      head.current.rotation.z = Math.sin(t * 1.1) * 0.02 + waving * 0.05;
      head.current.rotation.x = st.jumpY > 0 ? -0.12 : -0.03 - sk * 0.25 + Math.sin(st.phase * 2) * 0.012 * w;
    }

    st.blink -= dt;
    if (st.blink < 0) st.blink = 2.5 + Math.random() * 3.5;
    if (eyes.current) eyes.current.scale.y = st.blink < 0.11 || sk > 0.5 ? 0.12 : 1;
  });

  const hit = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return; // that was a drag to look around, not a click
    const st = s.current;
    const n = st.clicks++ % 3;
    if (n === 0) st.wave = 1.8;
    if (n === 1 && st.jumpY === 0) st.jumpV = 5.6;
    if (n === 2) st.spin = 1;
    head3.copy(journey.pos).addScaledVector(journey.up, 2.1);
    say(head3, camera, LINES[(st.clicks - 1) % LINES.length]);
    burst(e.point, [C.sun300, C.berry300, C.paper], 10);
  };

  return (
    <group
      ref={root}
      onClick={hit}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
        tip("Guilherme · say hi", e.nativeEvent.clientX, e.nativeEvent.clientY);
      }}
      onPointerMove={(e) => tip("Guilherme · say hi", e.nativeEvent.clientX, e.nativeEvent.clientY)}
      onPointerOut={() => {
        document.body.style.cursor = "";
        tip(null);
      }}
    >
      <group scale={SCALE}>
        <mesh ref={shadow} rotation-x={-Math.PI / 2} position-y={0.01} renderOrder={1}>
          <planeGeometry args={[0.95, 0.95]} />
          <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
        </mesh>

        <group ref={body} position-y={FOOT_OFFSET}>
          <Leg legRef={legL} kneeRef={kneeL} footRef={footL} x={-0.1} />
          <Leg legRef={legR} kneeRef={kneeR} footRef={footR} x={0.1} />
          <M color={C.jeans} outline={O} geometry={hips} position={[0, HIP_Y + 0.02, 0]} />

          {/* The upper body leans and twists around the hips, not the feet */}
          <group ref={chest} position-y={HIP_Y}>
          <group position-y={-HIP_Y}>
            {/* Charcoal hoodie */}
            <M color={C.hoodie} outline={O} geometry={torso} position={[0, 0.92, 0]} scale={[1, 1, 0.74]} />
            <M color={C.hoodie2} outline={false} position={[0, 0.95, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.74, 1]}>
              <torusGeometry args={[0.212, 0.032, 8, 32]} />
            </M>
            <M color={C.hoodie2} outline={O} geometry={pocket} position={[0, 1.1, 0.165]} rotation={[-0.08, 0, 0]} />
            {/* Hood folded on the shoulders, behind the neck */}
            <M color={C.hoodie2} outline={O} position={[0, 1.53, -0.085]} rotation={[Math.PI / 2.1, 0, 0]} scale={[1, 0.85, 0.75]}>
              <torusGeometry args={[0.145, 0.06, 10, 24]} />
            </M>
            {[-0.05, 0.05].map((x) => (
              <group key={x} position={[x, 1.38, 0.17]} rotation={[-0.15, 0, 0]}>
                <mesh material={toon(C.paper2)}>
                  <cylinderGeometry args={[0.008, 0.008, 0.17, 6]} />
                </mesh>
                <mesh position={[0, -0.095, 0]} material={toon(C.stone)}>
                  <cylinderGeometry args={[0.012, 0.012, 0.03, 6]} />
                </mesh>
              </group>
            ))}

            <Arm armRef={armL} elbowRef={elbowL} side={-1} />
            <Arm armRef={armR} elbowRef={elbowR} side={1} />

            <M color={C.skinShade} outline={false} position={[0, 1.6, 0]}>
              <cylinderGeometry args={[0.055, 0.062, 0.13, 10]} />
            </M>

            {/* Head */}
            <group ref={head} position={[0, 1.83, 0]}>
              <M color={C.skin} outline={O} scale={[0.95, 1.1, 0.98]}>
                <sphereGeometry args={[0.21, 32, 24]} />
              </M>
              <M color={C.skin} outline={false} position={[0, -0.09, 0.03]} scale={[0.8, 0.6, 0.8]}>
                <sphereGeometry args={[0.18, 20, 14]} />
              </M>
              {[-1, 1].map((sx) => (
                <M key={sx} color={C.skin} outline={O} position={[sx * 0.198, -0.01, -0.01]} scale={[0.45, 1, 0.7]}>
                  <sphereGeometry args={[0.05, 12, 10]} />
                </M>
              ))}

              {/* Hair: one sculpted piece */}
              <M color={C.hair} outline={O} doubleSide geometry={hair} position={[0, 0.012, -0.008]} scale={[0.93, 1.06, 0.98]} />
              <M color={C.hair} outline={O} geometry={locks} />
              <M color={C.hairLight} outline={false} geometry={locksLight} />
              {/* Face: dot eyes, thick brows, small nose, a calm smile */}
              <group ref={eyes}>
                {[-1, 1].map((sx) => (
                  <group key={sx} position={[sx * 0.072, 0.005, 0.2]} rotation={[0, sx * 0.3, 0]}>
                    <mesh scale={[1, 1.4, 0.45]}>
                      <sphereGeometry args={[0.024, 14, 10]} />
                      <meshBasicMaterial color={C.ink} />
                    </mesh>
                    <mesh position={[0.007, 0.012, 0.01]}>
                      <sphereGeometry args={[0.0065, 8, 6]} />
                      <meshBasicMaterial color="#ffffff" />
                    </mesh>
                  </group>
                ))}
              </group>
              {[-1, 1].map((sx) => (
                <mesh key={sx} position={[sx * 0.078, 0.062, 0.197]} rotation={[0, sx * 0.3, Math.PI / 2 - sx * 0.18]} material={toon(C.hair)}>
                  <capsuleGeometry args={[0.012, 0.05, 4, 8]} />
                </mesh>
              ))}
              <M color={C.skinShade} outline={false} position={[0, -0.035, 0.212]} scale={[0.8, 1, 0.75]}>
                <sphereGeometry args={[0.024, 10, 8]} />
              </M>
              <mesh position={[0, -0.085, 0.197]} rotation={[-0.25, 0, Math.PI]}>
                <torusGeometry args={[0.042, 0.0075, 6, 20, Math.PI]} />
                <meshBasicMaterial color={C.ink} />
              </mesh>
              {[-1, 1].map((sx) => (
                <mesh key={sx} position={[sx * 0.12, -0.045, 0.173]} rotation={[0, sx * 0.6, 0]}>
                  <circleGeometry args={[0.028, 16]} />
                  <meshBasicMaterial color={C.coral} transparent opacity={0.22} depthWrite={false} />
                </mesh>
              ))}
            </group>
          </group>
          </group>
        </group>
      </group>
    </group>
  );
}
