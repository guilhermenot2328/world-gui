import * as THREE from "three";
import { Outlines } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { C } from "./palette";
import type { Kit } from "./geo";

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

/** Renders a modelled Kit: one outlined mesh per colour. */
export function KitView({ kit, outline = INK.normal, shadow = true }: { kit: Kit; outline?: number | false; shadow?: boolean }) {
  const parts = useMemo(() => kit.geometries(), [kit]);
  return (
    <>
      {parts.map(({ color, geometry }) => (
        <mesh key={color} geometry={geometry} material={toon(color)} castShadow={shadow} receiveShadow>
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

export function Instances({ geometry, material, matrices, colors, outline = INK.normal, shadow = true }: InstancesProps) {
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

/** Instance a whole Kit prop (all its colours) at many transforms. */
export function KitInstances({ kit, matrices, outline = INK.normal, shadow = true }: { kit: Kit; matrices: THREE.Matrix4[]; outline?: number | false; shadow?: boolean }) {
  const parts = useMemo(() => kit.geometries(), [kit]);
  return (
    <>
      {parts.map(({ color, geometry }) => (
        <Instances key={color} geometry={geometry} material={toon(color)} matrices={matrices} outline={outline} shadow={shadow} />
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
