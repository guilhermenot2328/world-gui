import { useMemo } from "react";
import * as THREE from "three";
import { Ground, Vegetation } from "./Terrain";
import {
  Bandstand,
  Barn,
  Bench,
  DriveIn,
  Farmhouse,
  Fields,
  Gate,
  LampPost,
  Mailbox,
  MarketStall,
  Place,
  Signpost,
  Silo,
  SunflowerPatch,
  Tractor,
  Truck,
  Windmill,
  useFenceKit,
} from "./buildings";
import { Critters } from "./critters";
import { Beehives, LakeLife, Scatter, Well } from "./details";
import { Balloons, Clouds, Moon } from "./Sky";
import { Campfire, Telescope, TrailLights } from "./trailEnd";
import { KitInstances } from "./toon";
import { LANDMARKS, MEADOWS, PATH_WIDTH, PLACES, RP, heightAt, orient, spotDir, trail, trailFrame } from "./planet";

const U = trail.stationU;
const L = LANDMARKS;
const P = PLACES;

/** Fence runs: [from u, to u, side]. */
const FENCES: [number, number, number][] = [
  [U.intro + 0.004, U.intro + 0.03, -1],
  [U.intro + 0.004, U.intro + 0.03, 1],
  [U.about - 0.012, U.about + 0.016, 1],
  [U["ml-ai"] - 0.02, U["ml-ai"] + 0.008, -1],
  [U.engineering - 0.01, U.engineering + 0.02, 1],
  [U.harvest - 0.02, U.harvest + 0.008, -1],
];

function Fences() {
  const { post, rail } = useFenceKit();
  const { posts, rails } = useMemo(() => {
    const posts: THREE.Matrix4[] = [];
    const rails: THREE.Matrix4[] = [];
    const step = 1.15 / trail.total;
    for (const [a, b, side] of FENCES) {
      let prev: { pos: THREE.Vector3; dir: THREE.Vector3 } | null = null;
      for (let u = a; u <= b; u += step) {
        const fr = trailFrame(u);
        const dir = fr.dir.clone().multiplyScalar(RP).addScaledVector(fr.right, side * (PATH_WIDTH * 0.8 + 0.45)).normalize();
        const pos = dir.clone().multiplyScalar(RP + heightAt(dir));
        const tilt = (Math.sin(u * 3000) * 0.06);
        posts.push(new THREE.Matrix4().compose(pos, orient(dir, fr.forward, tilt), new THREE.Vector3(1, 1, 1)));
        if (prev) {
          const mid = prev.pos.clone().add(pos).multiplyScalar(0.5);
          const up = mid.clone().normalize();
          const fwd = pos.clone().sub(prev.pos);
          const len = fwd.length();
          rails.push(new THREE.Matrix4().compose(mid, orient(up, fwd), new THREE.Vector3(1, 1, len)));
        }
        prev = { pos, dir };
      }
    }
    return { posts, rails };
  }, []);
  return (
    <>
      <KitInstances kit={post} matrices={posts} />
      <KitInstances kit={rail} matrices={rails} />
    </>
  );
}

export function World() {
  const homes = useMemo(
    () => ({
      pasture: MEADOWS.pasture.dir,
      coop: MEADOWS.coop.dir,
      bandstand: spotDir(L.leadership),
    }),
    [],
  );

  return (
    <group>
      <Ground />
      <Vegetation />
      <Fences />

      {/* 00 · The gate at the start of the trail */}
      <Place spot={P.gate}>
        <Gate />
      </Place>

      {/* 01 · About */}
      <Place spot={{ ...L.about, yaw: 0.35 }}>
        <Farmhouse />
      </Place>
      <Place spot={P.aboutBench}>
        <Bench />
      </Place>

      {/* 02 · ML & AI */}
      <Place spot={{ ...L["ml-ai"], yaw: -0.25 }}>
        <Fields />
      </Place>
      <Place spot={P.windmill}>
        <Windmill />
      </Place>

      {/* 03 · Engineering */}
      <Place spot={{ ...L.engineering, yaw: 0.45 }}>
        <Barn />
      </Place>
      <Place spot={P.tractor}>
        <Tractor />
      </Place>

      {/* 04 · Creative Studio */}
      <Place spot={{ ...L.studio, yaw: -0.35 }}>
        <DriveIn />
      </Place>
      <Place spot={P.truck}>
        <Truck />
      </Place>

      {/* 05 · Leadership */}
      <Place spot={{ ...L.leadership, yaw: 0.3 }}>
        <Bandstand />
      </Place>
      {[P.lampA, P.lampB].map((spot) => (
        <Place key={spot.u} spot={spot}>
          <LampPost />
        </Place>
      ))}
      <Place spot={P.leaderBench}>
        <Bench />
      </Place>

      {/* 06 · Harvest */}
      <Place spot={{ ...L.harvest, yaw: -0.3 }}>
        <MarketStall />
      </Place>
      <Place spot={P.silo}>
        <Silo />
      </Place>

      {/* 07 · Contact */}
      <Place spot={{ ...L.contact, yaw: 0.5 }}>
        <Mailbox />
      </Place>
      <Place spot={P.signpost}>
        <Signpost />
      </Place>
      <Place spot={P.sunflowers}>
        <SunflowerPatch />
      </Place>

      {/* The end of the trail: lights, a campfire and a telescope at dusk */}
      <Place spot={P.trailLights}>
        <TrailLights />
      </Place>
      <Place spot={P.campfire}>
        <Campfire />
      </Place>
      <Place spot={P.telescope}>
        <Telescope />
      </Place>

      {/* Little details that make it lived in */}
      <Scatter />
      <Place spot={P.well}>
        <Well />
      </Place>
      <Place spot={P.beehives}>
        <Beehives />
      </Place>
      <LakeLife shoreToward={homes.bandstand} />

      <Critters pasture={homes.pasture} coop={homes.coop} />
      <Clouds />
      <Balloons />
      <Moon />
    </group>
  );
}
