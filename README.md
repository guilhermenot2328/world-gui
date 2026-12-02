# Guilherme's Farm

Portfolio of **Guilherme Alves Nunes**, Machine Learning & AI Engineer.

A tiny cel-shaded planet you explore by scrolling: the camera starts in space,
lands on a winding trail and follows Guilherme from station to station. Each
station is a part of the farm (farmhouse, fields, barn, drive-in, bandstand,
market, mailbox) with an HTML card for the real content, so the page stays
readable, accessible and indexable.

There is also a **quick view** at `/quick`: the same content as one plain,
fast page with no 3D, for recruiters in a hurry, slow connections and browsers
without WebGL (they are sent there automatically). It prints as a clean CV.

## Stack

- [Astro](https://astro.build) with React islands
- [three.js](https://threejs.org) via [@react-three/fiber](https://r3f.docs.pmnd.rs) and drei
- [Lenis](https://lenis.darkroom.engineering) for smooth scrolling
- [postprocessing](https://github.com/pmndrs/postprocessing) for bloom and vignette
- Fraunces and DM Sans (Fontsource)

Every model is built in code (no external assets): see `src/components/farm/`.

| File | What it does |
| --- | --- |
| `planet.ts` | Planet size, the trail, terrain height, levelled building pads |
| `layout.ts` | Where scattered things go (trees, cottages, rocks, grass…), with no overlaps |
| `World.tsx` | Puts the buildings, details and critters on the planet |
| `Experience.tsx` | Canvas, scroll → journey, camera and sun |
| `Character.tsx` | Guilherme: model, walk cycle, idle and click reactions |
| `journey.ts` | Stations, scroll mapping and camera framings |
| `daylight.ts` | The day passing along the trail: sky, sun, glowing lanterns and windows |

## Develop

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # static site in dist/
```

In development, `window.__cam = { pos: [x, y, z], look: [x, y, z] }` frees the
camera and `window.__closeup = { yaw, dist, h, look }` orbits the character, for
inspecting the world. Neither exists in production builds.
