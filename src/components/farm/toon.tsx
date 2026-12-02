import * as THREE from "three";
import { Outlines } from "@react-three/drei";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { C } from "./palette";
import type { Kit } from "./geo";
import { journey } from "./state";

/* ---------- Cartoon shading ---------- */

let gradient: THREE.DataTexture | null = null;

/** Three flat tones per surface: the cel-shaded cartoon look. */
export function toonGradient() {
  if (!gradient) {
    // Softer steps than a hard two-tone: shadows stay readable and colourful
    const data = new Uint8Array([125, 200, 255]);
    gradient = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

const cache = new Map<string, THREE.MeshToonMaterial>();

/** One shared material per colour keeps shader programs and memory low. */
export function toon(color: string, { side = THREE.FrontSide as THREE.Side, vertexColors = false } = {}) {
  const key = `${color}:${side}:${vertexColors}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), side, vertexColors });
    cache.set(key, m);
  }
  return m;
}

/** Outline width in screen pixels (drei's Outlines measures in pixels when screenspace is false). */
export const INK = { thin: 1.2, normal: 1.7, bold: 2.4 };

type MProps = Omit<ThreeElements["mesh"], "children"> & {
  color: string;
  outline?: number | false;
  shadow?: boolean;
  doubleSide?: boolean;
  children?: ReactNode;
};

/** A cel-shaded mesh with an ink outline. Pass the geometry as the child (or the `geometry` prop). */
export function M({ color, outline = INK.normal, shadow = true, doubleSide, children, ...rest }: MProps) {
  return (
    <mesh castShadow={shadow} receiveShadow material={toon(color, { side: doubleSide ? THREE.DoubleSide : THREE.FrontSide })} {...rest}>
      {children}
      {outline !== false && <Outlines thickness={outline} color={C.ink} />}
    </mesh>
  );
}

/** Colours that keep their own material (window glass glows at dusk). */
const SEPARATE = [C.glass] as const;

/** Renders a modelled Kit as one vertex-coloured, outlined mesh (plus any glass). */
export function KitView({ kit, outline = INK.normal, shadow = true }: { kit: Kit; outline?: number | false; shadow?: boolean }) {
  const { geometry, separate } = useMemo(() => kit.merged(SEPARATE), [kit]);
  return (
    <>
      {geometry && (
        <mesh geometry={geometry} material={toon("#ffffff", { vertexColors: true })} castShadow={shadow} receiveShadow>
          {outline !== false && <Outlines thickness={outline} color={C.ink} />}
        </mesh>
      )}
      {separate.map(({ color, geometry: g }) => (
        <mesh key={color} geometry={g} material={toon(color)} receiveShadow>
          {outline !== false && <Outlines thickness={outline} color={C.ink} />}
        </mesh>
      ))}
    </>
  );
}

/* ---------- Instancing: one draw call per part, wherever it stands on the planet ---------- */

type InstancesProps = {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  colors?: THREE.Color[];
  outline?: number | false;
  shadow?: boolean;
};

function InstanceChunk({ geometry, material, matrices, colors, outline = INK.normal, shadow = true }: InstancesProps) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    colors?.forEach((c, i) => mesh.setColorAt(i, c));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices, colors]);
  if (matrices.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geometry, material, matrices.length]} castShadow={shadow} receiveShadow>
      {outline !== false && <Outlines thickness={outline} color={C.ink} />}
    </instancedMesh>
  );
}

/** 12 regions of the planet (the icosahedron's corners). */
const REGIONS = (() => {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i).normalize();
    if (!out.some((o) => o.distanceToSquared(v) < 1e-4)) out.push(v);
  }
  return out;
})();
const _pos = new THREE.Vector3();

/**
 * Instanced things scattered over the planet, split by region: each region is
 * its own instanced mesh with a tight bounding sphere, so the far side of the
 * planet (and everything outside the sun's shadow box) is skipped by culling.
 */
export function Instances({ geometry, material, matrices, colors, outline = INK.normal, shadow = true }: InstancesProps) {
  const chunks = useMemo(() => {
    const buckets = REGIONS.map(() => ({ matrices: [] as THREE.Matrix4[], colors: colors ? ([] as THREE.Color[]) : undefined }));
    matrices.forEach((m, i) => {
      _pos.setFromMatrixPosition(m).normalize();
      let best = 0;
      let bestDot = -2;
      REGIONS.forEach((r, k) => {
        const d = r.dot(_pos);
        if (d > bestDot) {
          bestDot = d;
          best = k;
        }
      });
      buckets[best].matrices.push(m);
      if (colors) buckets[best].colors!.push(colors[i]);
    });
    return buckets.filter((b) => b.matrices.length > 0);
  }, [matrices, colors]);
  // From space the whole planet is in view, so one mesh for everything is cheapest;
  // on the trail the regions let culling skip what's out of sight.
  const whole = useRef<THREE.Group>(null);
  const parts = useRef<THREE.Group>(null);
  useFrame(() => {
    const fromSpace = journey.macro > 0.5;
    if (whole.current) whole.current.visible = fromSpace;
    if (parts.current) parts.current.visible = !fromSpace;
  });
  return (
    <>
      <group ref={whole}>
        <InstanceChunk geometry={geometry} material={material} matrices={matrices} colors={colors} outline={outline} shadow={shadow} />
      </group>
      <group ref={parts}>
        {chunks.map((c, i) => (
          <InstanceChunk key={i} geometry={geometry} material={material} matrices={c.matrices} colors={c.colors} outline={outline} shadow={shadow} />
        ))}
      </group>
    </>
  );
}

/** Instance a whole Kit prop at many transforms: one instanced, vertex-coloured mesh. */
export function KitInstances({
  kit,
  matrices,
  outline = INK.normal,
  shadow = true,
  material,
}: {
  kit: Kit;
  matrices: THREE.Matrix4[];
  outline?: number | false;
  shadow?: boolean;
  /** Optional own material (vertex-coloured), e.g. clouds that glow with the sky. */
  material?: THREE.Material;
}) {
  const { geometry, separate } = useMemo(() => kit.merged(SEPARATE), [kit]);
  return (
    <>
      {geometry && <Instances geometry={geometry} material={material ?? toon("#ffffff", { vertexColors: true })} matrices={matrices} outline={outline} shadow={shadow} />}
      {separate.map(({ color, geometry: g }) => (
        <Instances key={color} geometry={g} material={toon(color)} matrices={matrices} outline={outline} shadow={false} />
      ))}
    </>
  );
}

/* ---------- Canvas textures (signs, labels) ---------- */

export function labelTexture(
  text: string,
  { w = 512, h = 256, bg = C.paper, fg = C.ink, size = 120, weight = 700 }: { w?: number; h?: number; bg?: string; fg?: string; size?: number; weight?: number } = {},
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const draw = () => {
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    ctx.font = `${weight} ${size}px "Fraunces Variable", "Fraunces", Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2 + size * 0.05);
    tex.needsUpdate = true;
  };
  draw();
  document.fonts?.ready.then(draw);
  return tex;
}
