import { useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { burst, tip } from "./fx";

type Props = {
  children: ReactNode;
  /** Called on click, after the squash. */
  onHit?: (e: ThreeEvent<MouseEvent>) => void;
  /** Hover label, e.g. "Windmill · click to spin". */
  label?: string;
  /** Colours of the little burst on click. */
  colors?: string[];
  position?: [number, number, number];
  rotation?: [number, number, number];
  /** How much it grows on hover. */
  hoverScale?: number;
  /** Squash strength on click. */
  squash?: number;
};

/**
 * Makes anything feel alive: grows a little on hover (with a label next to
 * the cursor), and on click does a squash-and-stretch "boing" from its base
 * plus a small burst of petals. Drags (looking around) don't count as clicks.
 */
export function Interactive({ children, onHit, label, colors, position, rotation, hoverScale = 0.05, squash = 7 }: Props) {
  const ref = useRef<THREE.Group>(null);
  const s = useRef({ hovered: false, hover: 0, squash: 0, vel: 0 });

  useFrame((_, dt) => {
    const st = s.current;
    const step = Math.min(dt, 1 / 30);
    st.vel += (-st.squash * 260 - st.vel * 14) * step;
    st.squash += st.vel * step;
    st.hover = THREE.MathUtils.damp(st.hover, st.hovered ? 1 : 0, 10, dt);
    const g = 1 + st.hover * hoverScale;
    ref.current?.scale.set(g * (1 + st.squash * 0.5), g * (1 - st.squash), g * (1 + st.squash * 0.5));
  });

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    s.current.hovered = true;
    document.body.style.cursor = "pointer";
    if (label) tip(label, e.nativeEvent.clientX, e.nativeEvent.clientY);
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (label) tip(label, e.nativeEvent.clientX, e.nativeEvent.clientY);
  };
  const out = () => {
    s.current.hovered = false;
    document.body.style.cursor = "";
    if (label) tip(null);
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return;
    s.current.vel += squash;
    burst(e.point, colors);
    onHit?.(e);
  };

  return (
    <group ref={ref} position={position} rotation={rotation} onPointerOver={over} onPointerMove={move} onPointerOut={out} onClick={click}>
      {children}
    </group>
  );
}
