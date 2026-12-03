import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { World } from "./World";
import { Character } from "./Character";
import { Ambient, Bursts, Dust } from "./Particles";
import { LAST, SHOTS, STATIONS, WALK, journeyPosition, scrollProgress, smoothstep, type Shot } from "./journey";
import { journey, prefersReducedMotion, reportProgress } from "./state";
import { live } from "./live";
import { LAKE, LANDMARKS, PLACES, RP, TRAIL_LENGTH, heightAt, spotTransform, trail, trailFrame } from "./planet";
import { layout } from "./layout";
import { daylightAt, updateGlow, windowGlow } from "./daylight";
import { SkyBackdrop } from "./Sky";
import { toon } from "./toon";
import { C } from "./palette";
import { Bloom, EffectComposer, FXAA, Vignette } from "@react-three/postprocessing";
import { PerformanceMonitor } from "@react-three/drei";

const STATION_U = STATIONS.map((id) => trail.stationU[id]);

/* ---------- Scroll -> where Guilherme is ---------- */

function JourneyDriver() {
  const s = useRef({ pos: 0, u: STATION_U[0] });
  const frame = useMemo(() => trailFrame(0), []);
  useFrame((_, dt) => {
    const st = s.current;
    const step = Math.min(dt, 1 / 20);
    const target = journeyPosition(scrollProgress());
    st.pos = THREE.MathUtils.damp(st.pos, target, 1.7, step);
    if (Math.abs(st.pos - target) < 0.0005) st.pos = target;

    const i = Math.min(Math.floor(st.pos), LAST - 1);
    const f = st.pos - i;
    const u = THREE.MathUtils.lerp(STATION_U[i], STATION_U[i + 1], f);
    const speed = step > 0 ? ((u - st.u) * TRAIL_LENGTH) / step : 0;
    st.u = u;

    journey.speed = THREE.MathUtils.damp(journey.speed, speed, 10, step);
    if (Math.abs(journey.speed) < 0.03) journey.speed = 0;
    journey.idle = journey.speed === 0 ? journey.idle + dt : 0;
    journey.position = st.pos;
    live.position = st.pos;
    journey.u = u;
    journey.macro = 1 - smoothstep(0.08, 0.92, st.pos);
    journey.live = true;
    live.running = true;

    trailFrame(u, frame);
    journey.up.copy(frame.dir);
    journey.forward.copy(frame.forward);
    journey.right.copy(frame.right);
    // Exactly on top of the trail ribbon (which sits 0.05 above the ground)
    journey.pos.copy(frame.dir).multiplyScalar(RP + heightAt(frame.dir) + 0.05);
  });
  return null;
}

/* ---------- Camera: planet from space -> over Guilherme's shoulder ---------- */


function shotAt(pos: number, out: Shot) {
  const i = Math.min(Math.floor(pos), LAST - 1);
  const f = pos - i;
  // Hold each station's framing, blend through a walking shot in between
  const a = SHOTS[i];
  const b = SHOTS[i + 1];
  const k = smoothstep(0, 1, f);
  const mid = Math.sin(f * Math.PI) * 0.6;
  (Object.keys(out) as (keyof Shot)[]).forEach((key) => {
    const v = THREE.MathUtils.lerp(a[key], b[key], k);
    out[key] = THREE.MathUtils.lerp(v, WALK[key], mid);
  });
  return out;
}

function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const reduced = useRef(prefersReducedMotion());
  const st = useRef({
    pos: new THREE.Vector3(0, 30, 120),
    look: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
    entered: 0,
    enterTarget: 0,
  });
  const v = useMemo(
    () => ({
      shot: { ...WALK },
      macroDir: new THREE.Vector3(),
      followPos: new THREE.Vector3(),
      followLook: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      tmp: new THREE.Vector3(),
      side: new THREE.Vector3(),
      tmp2: new THREE.Vector3(),
      look: new THREE.Vector3(),
      up: new THREE.Vector3(),
      worldUp: new THREE.Vector3(0, 1, 0),
      start: trailFrame(STATION_U[1]).dir.clone(),
    }),
    [],
  );

  useEffect(() => {
    const onEnter = () => (st.current.enterTarget = 1);
    window.addEventListener("farm:enter", onEnter);
    return () => window.removeEventListener("farm:enter", onEnter);
  }, []);

  // Drag to look around (mouse); it eases back a moment after you let go
  const gl = useThree((s) => s.gl);
  const drag = useRef({ down: false, x: 0, y: 0, yaw: 0, pitch: 0, yawT: 0, pitchT: 0, released: 0 });
  useEffect(() => {
    const el = gl.domElement;
    const d = drag.current;
    const down = (e: PointerEvent) => {
      d.down = true;
      d.x = e.clientX;
      d.y = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!d.down || e.pointerType === "touch") return;
      d.yawT = THREE.MathUtils.clamp(d.yawT - (e.clientX - d.x) * 0.006, -1.4, 1.4);
      d.pitchT = THREE.MathUtils.clamp(d.pitchT + (e.clientY - d.y) * 0.004, -0.5, 0.8);
      d.x = e.clientX;
      d.y = e.clientY;
    };
    const up = () => {
      d.down = false;
      d.released = performance.now();
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [gl]);

  useFrame((state, dt) => {
    const c = st.current;
    const portrait = size.width < size.height;
    const t = state.clock.elapsedTime;
    const px = reduced.current ? 0 : state.pointer.x;
    const py = reduced.current ? 0 : state.pointer.y;
    c.entered = THREE.MathUtils.damp(c.entered, c.enterTarget, 1.2, dt);
    const d = drag.current;
    if (!d.down && performance.now() - d.released > 1600) {
      d.yawT = THREE.MathUtils.damp(d.yawT, 0, 1.5, dt);
      d.pitchT = THREE.MathUtils.damp(d.pitchT, 0, 1.5, dt);
    }
    d.yaw = THREE.MathUtils.damp(d.yaw, d.yawT, 8, dt);
    d.pitch = THREE.MathUtils.damp(d.pitch, d.pitchT, 8, dt);

    // Macro: the whole planet, slowly drifting around the side where the trail starts
    const sway = reduced.current ? 0 : Math.sin(t * 0.08) * 0.35;
    v.macroDir
      .copy(v.start)
      .add(v.tmp.set(0, 0.55, 0))
      .normalize()
      .applyAxisAngle(v.worldUp, -0.55 + sway + px * 0.15 + d.yaw * 1.6);
    // Near-square screens: step back a little so the planet leaves room for the intro text
    const squarish = portrait ? 0 : 1 - THREE.MathUtils.clamp((size.width / size.height - 1.25) / 0.4, 0, 1);
    const macroDist = (portrait ? 150 : 108 + 24 * squarish) + (1 - c.entered) * 80;

    // Follow: over Guilherme's shoulder, framed per station
    const shot = shotAt(journey.position, v.shot);
    const back = shot.back + (portrait ? 2.5 : 0);
    const up = shot.up + (portrait ? 1.6 : 0);
    v.followPos
      .copy(journey.pos)
      .addScaledVector(journey.up, up + py * 0.8 + d.pitch * 4)
      .addScaledVector(journey.forward, -back)
      .addScaledVector(journey.right, shot.side + px * 1.4);
    // Dev-only close-up for inspecting the character: window.__closeup = { yaw, dist, h }
    const cu = import.meta.env.DEV ? (window as unknown as { __closeup?: { yaw: number; dist: number; h: number; look: number } }).__closeup : undefined;
    if (cu) {
      v.followPos
        .copy(journey.pos)
        .addScaledVector(journey.up, cu.h)
        .addScaledVector(journey.forward, -cu.dist * Math.cos(cu.yaw))
        .addScaledVector(journey.right, cu.dist * Math.sin(cu.yaw));
      v.followLook.copy(journey.pos).addScaledVector(journey.up, cu.look);
    }
    // Orbit that offset around Guilherme while dragging
    v.tmp.subVectors(v.followPos, journey.pos).applyAxisAngle(journey.up, d.yaw);
    v.followPos.copy(journey.pos).add(v.tmp);
    v.followLook
      .copy(journey.pos)
      .addScaledVector(journey.up, shot.lookUp + (portrait ? -1.1 : 0))
      .addScaledVector(journey.forward, shot.ahead)
      // On narrower screens shift the framing less, so the card never covers Guilherme
      .addScaledVector(journey.right, shot.lookSide * (portrait ? 0.3 : THREE.MathUtils.clamp((size.width / size.height - 1.2) / 0.6, 0.3, 1)));
    if (cu) v.followLook.copy(journey.pos).addScaledVector(journey.up, cu.look);

    // Blend: first swing around the planet toward Guilherme, then descend.
    // The camera never goes below the ground, so it can't cut through hills.
    const e = 1 - journey.macro;
    const ed = e * e * (3 - 2 * e);
    const turn = smoothstep(0, 0.75, e);
    const descend = smoothstep(0.15, 1, e);
    v.dir.copy(v.macroDir).lerp(v.tmp.copy(v.followPos).normalize(), turn).normalize();
    let dist = THREE.MathUtils.lerp(macroDist, v.followPos.length(), descend);
    dist = Math.max(dist, RP + Math.max(0, heightAt(v.dir)) + 2.6);
    const targetPos = v.tmp.copy(v.dir).multiplyScalar(dist);
    if (cu) targetPos.copy(v.followPos);
    v.look.set(0, portrait ? -5 : -2.5, 0);
    // From space, leave room for the intro text: on wide screens the planet sits a
    // little to the right (text bottom-left); on phones it sits higher (text below).
    // Offsets are in screen directions, since the camera looks down at the planet.
    v.side.copy(v.dir).negate().cross(v.worldUp).normalize();
    const wide = portrait ? 0 : THREE.MathUtils.clamp((size.width / size.height - 1) / 0.5, 0, 1);
    if (wide > 0) v.look.addScaledVector(v.side, -(9 * wide + 4 * squarish));
    if (portrait) {
      const screenUp = v.tmp2.crossVectors(v.side, v.dir).normalize().negate();
      v.look.addScaledVector(screenUp, -17);
    }
    v.look.lerp(v.followLook, ed);
    v.up.copy(v.worldUp).lerp(journey.up, ed).normalize();

    const k = journey.macro > 0.98 ? 2.2 : 4.5;
    c.pos.lerp(targetPos, 1 - Math.exp(-k * dt));
    c.look.lerp(v.look, 1 - Math.exp(-k * dt));
    c.up.lerp(v.up, 1 - Math.exp(-k * dt)).normalize();

    camera.position.copy(c.pos);
    camera.up.copy(c.up);
    camera.lookAt(c.look);
    // Dev-only free camera for inspecting the world: window.__cam = { pos: [x, y, z], look: [x, y, z] }
    const fc = import.meta.env.DEV ? (window as unknown as { __cam?: { pos: number[]; look: number[] } }).__cam : undefined;
    if (fc) {
      camera.position.fromArray(fc.pos);
      camera.up.copy(camera.position).normalize();
      camera.lookAt(v.tmp.fromArray(fc.look));
    }
    const fov = THREE.MathUtils.lerp(portrait ? 46 : 30, portrait ? 58 : 42, ed);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    journey.camera.copy(camera.position);
  });
  return null;
}

/* ---------- Light: a sun that always lights the side you are looking at ---------- */

function Sun({ shadowSize }: { shadowSize: number }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const fill = useRef<THREE.AmbientLight>(null);
  const glass = useMemo(() => toon(C.glass), []);
  const gl = useThree((s) => s.gl);
  const frame = useRef(0);
  const v = useMemo(() => ({ macroL: new THREE.Vector3(), followL: new THREE.Vector3(), L: new THREE.Vector3(), focus: new THREE.Vector3(), camRight: new THREE.Vector3() }), []);
  useFrame(({ camera }) => {
    const l = light.current;
    if (!l) return;
    // From space the shadows barely show: refresh them only now and then
    frame.current++;
    gl.shadowMap.autoUpdate = journey.macro < 0.85;
    if (!gl.shadowMap.autoUpdate && frame.current % 12 === 0) gl.shadowMap.needsUpdate = true;
    // A new shadow-map size (quality change) needs a fresh map
    if (l.shadow.map && l.shadow.map.width !== shadowSize) {
      l.shadow.map.dispose();
      l.shadow.map = null;
    }
    // The time of day follows the walk
    const day = daylightAt(journey.position);
    l.color.copy(day.sun);
    l.intensity = day.sunIntensity;
    if (fill.current) {
      fill.current.color.copy(day.fill);
      fill.current.intensity = day.fillIntensity;
    }
    glass.emissive.copy(windowGlow).multiplyScalar(THREE.MathUtils.smoothstep(day.night, 0.1, 0.75) * 1.15);
    updateGlow(day.night);

    const e = 1 - journey.macro;
    v.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    v.macroL.copy(camera.position).normalize().multiplyScalar(0.8).addScaledVector(camera.up, 0.55).addScaledVector(v.camRight, 0.45).normalize();
    v.followL.copy(journey.up).multiplyScalar(day.elevation).addScaledVector(journey.right, 0.55).addScaledVector(journey.forward, -0.35).normalize();
    v.L.copy(v.macroL).lerp(v.followL, e).normalize();
    v.focus.set(0, 0, 0).lerp(journey.pos, e);
    l.position.copy(v.focus).addScaledVector(v.L, 40);
    l.target.position.copy(v.focus);
    l.target.updateMatrixWorld();
    const ext = THREE.MathUtils.lerp(24, 15, e);
    const cam = l.shadow.camera;
    if (Math.abs(cam.right - ext) > 0.05) {
      cam.left = -ext;
      cam.right = ext;
      cam.top = ext;
      cam.bottom = -ext;
      cam.updateProjectionMatrix();
    }
  });
  return (
    <>
      {/* Cool lavender fill + warm sun: shadows turn violet, lit faces turn golden */}
      <ambientLight ref={fill} intensity={1.3} color="#dcd2ff" />
      <directionalLight
        ref={light}
        intensity={2.75}
        color="#ffe6c2"
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  );
}

/* ---------- Loading: report real progress to the HTML loader ---------- */

function Ready() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const frames = useRef(0);
  useFrame(() => {
    frames.current++;
    if (frames.current === 1) {
      reportProgress(0.8, "Lighting the scene");
      gl.compile(scene, camera);
    }
    if (frames.current === 4) reportProgress(1, "Ready");
  });
  return null;
}

/**
 * Quality tiers. Phones and modest machines start on "low"; anyone whose frame
 * rate drops is moved down automatically (and back up if it recovers).
 */
type Quality = "high" | "low";
const startQuality = (): Quality => {
  // ?quality=low or ?quality=high forces a tier (handy for testing)
  const forced = new URLSearchParams(window.location.search).get("quality");
  if (forced === "low" || forced === "high") return forced;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const weak = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
  return coarse || weak ? "low" : "high";
};
const QUALITY = {
  high: { dpr: [1, 1.75] as [number, number], shadow: 2048, msaa: 4 },
  low: { dpr: [1, 1.25] as [number, number], shadow: 1024, msaa: 0 },
};

export default function Experience() {
  const [stage, setStage] = useState(0);
  const [quality, setQuality] = useState<Quality>(startQuality);
  const q = QUALITY[quality];

  useEffect(() => {
    reportProgress(0.12, "Waking up the farm");
  }, []);

  return (
    <div className={`farm-canvas${stage >= 2 ? " is-ready" : ""}`}>
      <Canvas
        flat
        shadows="percentage"
        dpr={q.dpr}
        camera={{ fov: 30, position: [0, 30, 150], near: 0.1, far: 400 }}
        gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
        onCreated={(state) => {
          if (import.meta.env.DEV) Object.assign(window, { __r3f: state, __layout: layout, __spots: { LAKE, LANDMARKS, PLACES, spotTransform } });
          reportProgress(0.3, "Shaping the planet");
          // Give the loader a frame to paint before the heavy world build
          requestAnimationFrame(() => requestAnimationFrame(() => setStage(1)));
        }}
      >
        <JourneyDriver />
        <CameraRig />
        <PerformanceMonitor onDecline={() => setQuality("low")} onIncline={() => setQuality(startQuality())} flipflops={3} onFallback={() => setQuality("low")} />
        <Sun shadowSize={q.shadow} />
        <SkyBackdrop />
        {stage >= 1 && (
          <>
            <World />
            <Character />
            <Bursts />
            <Dust />
            <Ambient />
            <Ready />
            <StageDone onDone={() => setStage(2)} />
          </>
        )}
        {/* Only very bright things bloom (lanterns, lit windows, the drive-in screen, the sun); a soft vignette frames the view */}
        <EffectComposer multisampling={q.msaa}>
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.85} radius={0.7} />
          <Vignette offset={0.5} darkness={0.3} />
          {/* Cheap edge smoothing when multisampling is off (low quality) */}
          {q.msaa === 0 ? <FXAA /> : <></>}
        </EffectComposer>
      </Canvas>
    </div>
  );
}

function StageDone({ onDone }: { onDone: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (!done.current) {
      done.current = true;
      onDone();
    }
  });
  return null;
}
