# Simulation & graphics libraries for SmartBoard lessons

Research date: 2026-12-07. Scope: code-only libraries (no drag-and-drop authoring
product, no paid runtime), usable in a commercial Arabic-first SaaS, and small enough
to run in the browser on a phone. Licenses are the upstream repository licenses; this
is engineering research, not legal advice.

## Short answer

Use a **small, layered stack**, not one giant engine:

1. **p5.js + Matter.js** for custom 2D lesson simulations (water cycle, forces, waves,
   particles, ecosystems). p5 draws and handles interaction; Matter.js handles physics.
2. **Mafs** for interactive math graphs/geometry; **JSXGraph** if we need classical
   compass-and-straightedge constructions.
3. **Three.js + Rapier** only for genuinely 3D lessons (molecules, solar system,
   geology), lazy-loaded.
4. **D3** for data charts; **Mermaid** (already used) for flowcharts/mind maps;
   **KaTeX** (already used) for formulas.
5. **Anime.js** for stroke-draw and step-reveal animation.
6. **Motion Canvas** (TypeScript) or **Manim** (Python) for pre-rendered explainer
   clips. Neither is a live interactive engine.
7. **Do not ship PhET simulations in the paid product** without a commercial license.
   PhET relicensed its simulation files to CC BY-NC and now requires a commercial
   partnership for commercial use. SceneryStack (the MIT engine behind PhET) is fine,
   but the simulation source itself is GPLv3/CC BY-NC.

## Candidate table

| Library / repo | License | Commercial use | Best for | Notes |
|---|---|---|---|---|
| [p5.js](https://github.com/processing/p5.js) | LGPL-2.1 | Yes, with LGPL obligations | Custom 2D simulations, generative diagrams, interactive sketches | Keep p5 unmodified or publish modifications to p5 itself; our lesson code can stay proprietary. ~1 MB, lazy-load. |
| [Matter.js](https://github.com/liabru/matter-js) | MIT | Yes | 2D rigid-body physics: forces, collisions, pendulums, particles | Small, canvas-based, no WebGL requirement. Pairs naturally with p5. |
| [Rapier](https://github.com/dimforge/rapier) | Apache-2.0 | Yes | 2D/3D physics when Matter.js is not enough | WASM; bigger payload; use only for advanced labs. |
| [Three.js](https://github.com/mrdoob/three.js) | MIT | Yes | 3D molecules, solar system, geology, 3D geometry | Heavy; dynamic import; keep one canvas per lesson. |
| [Mafs](https://github.com/stevenpetryk/mafs) | MIT | Yes | Interactive functions, geometry, calculus, sliders | React + TypeScript, ~60 kB, built on KaTeX; excellent fit for the current React app. |
| [JSXGraph](https://github.com/jsxgraph/jsxgraph) | MIT / LGPL-3.0 dual | Yes (choose MIT) | Classical geometry constructions, function plotting, charts | Mature; imperative API; use if Mafs lacks a construction. |
| [D3](https://github.com/d3/d3) | ISC | Yes | Data charts, timelines, maps, custom SVG | Low-level; use for teacher data, not for every diagram. |
| [Anime.js](https://github.com/juliangarnier/anime) | MIT | Yes | Stroke drawing, SVG morphing, step reveal, UI motion | Small modular ESM; good for “draw the diagram” animation. |
| [Motion Canvas](https://github.com/motion-canvas/motion-canvas) | MIT | Yes | Code-driven vector explainer videos | TypeScript; editor/render pipeline; not a live lesson component. Core development is slow; community forks exist. |
| [Manim Community](https://github.com/ManimCommunity/manim) | MIT | Yes | Mathematical animation videos | Python; needs a server/worker to render; not suitable inside a 10 ms Worker request. |
| [Mermaid](https://github.com/mermaid-js/mermaid) | MIT | Yes | Flowcharts, mind maps, sequence diagrams | Already used by the board; renders in the browser. |
| [Mol*](https://github.com/molstar/molstar) | MIT | Yes | Proteins/molecules, PDB/mmCIF | 3Dmol.js is already a dependency; pick one to avoid two WebGL viewers. |
| [SceneryStack](https://github.com/scenerystack/community) | MIT | Yes | Building PhET-style scene-graph simulations ourselves | The engine is MIT; PhET’s own simulation source is GPLv3/CC BY-NC. |
| [PhET simulations](https://phet.colorado.edu/) | CC BY-NC (current) + GPLv3 source | **No, not without a commercial license** | Ready-made science sims | Excellent quality, but the current license is non-commercial; a commercial partnership is required. Do not embed in production. |
| [NetLogo](https://github.com/NetLogo/NetLogo) | GPL-2.0 | Copyleft; commercial license available | Agent-based models, ecosystems | GPL is a poor fit for a proprietary SaaS; avoid unless we buy a commercial license. |
| [GeoGebra](https://www.geogebra.org/) | Mixed/non-commercial terms | Check before use | Geometry applets | Not a permissive code library for a paid product; use Mafs/JSXGraph instead. |

## Recommended architecture in SmartBoard

Do **not** let the LLM paste arbitrary JavaScript into the main origin. That is an XSS
and supply-chain risk. Use a typed simulation element:

```ts
type SimulationSpec = {
  engine: 'p5' | 'matter' | 'mafs' | 'three';
  template: 'water-cycle' | 'fractions' | 'pendulum' | 'solar-system' | ...;
  params: Record<string, number | string | boolean>;
  version: 1;
};
```

- `simulation` becomes a board element, like `image` and `latex`.
- The renderer mounts the engine inside a **sandboxed iframe** with
  `sandbox="allow-scripts"` (no `allow-same-origin`), a CSP that blocks network,
  and a small `postMessage` bridge for play/pause/reset and teacher parameters.
- The AI chooses a **template + parameters**; it does not write raw JS in production.
  An “advanced code” mode can generate JS, but it must run in the sandbox and require
  explicit teacher approval before it is saved to a board.
- The first templates should be deterministic and curriculum-reviewed:
  water cycle (evaporation/condensation/precipitation/collection), fractions,
  pendulum, circuits, solar system, cell, molecule viewer.
- Animation: Anime.js for stroke-draw and `stagger`; the existing lesson step player
  already gives pedagogical sequencing, so do not animate everything at once.
- LaTeX: keep the existing `latex` op (KaTeX → image). Teachers can draw on top with
  pen/line; add an explicit “annotate formula” template later.

## What this buys us

- Real simulations and graphics, not decorative cards.
- All code, no paid builder, no per-seat simulation service.
- Licenses compatible with a commercial product (MIT/ISC/Apache-2.0/LGPL with notice).
- Small first step: p5 + Matter.js + Mafs is enough for most school lessons; Three.js
  and Rapier stay lazy-loaded for advanced labs.

## Sources checked

- p5.js repository and LGPL-2.1 license: https://github.com/processing/p5.js
- Matter.js repository and MIT license: https://github.com/liabru/matter-js
- Rapier license (Apache-2.0): https://rapier.rs/docs and https://github.com/dimforge/rapier
- Three.js repository and MIT license: https://github.com/mrdoob/three.js
- Mafs repository and MIT license: https://github.com/stevenpetryk/mafs
- JSXGraph dual MIT/LGPL license: https://github.com/jsxgraph/jsxgraph
- D3 ISC license: https://github.com/d3/d3
- Anime.js MIT license: https://github.com/juliangarnier/anime
- Motion Canvas MIT license: https://github.com/motion-canvas/motion-canvas
- Manim MIT license: https://github.com/ManimCommunity/manim
- Mol* MIT license: https://github.com/molstar/molstar
- SceneryStack MIT libraries: https://github.com/scenerystack/community
- PhET commercial licensing change: https://phetsims.substack.com/p/a-small-change-to-support-a-big-mission
- NetLogo GPL-2.0: https://github.com/NetLogo/NetLogo


## Implementation status (2026-12-07)

- **Done:** p5.js 1.11.10 + Matter.js 0.20.0 are bundled as a lazy `simulationRuntime`
  chunk and injected into the existing `sandbox="allow-scripts"` iframe. The CSP still
  blocks network (`connect-src 'none'`). No CDN, no API key, no server.
- **Presets:** water cycle, Matter pendulum, wave interference, genetics/Punnett,
  118-element periodic table, Matter collision lab. They live in
  `src/board/simulationPresets.ts` and open from **مختبر المحاكاة** in the board toolbar.
- **Agent:** the prompt exposes `p5` and `Matter` globals and asks for self-contained
  HTML with local controls.
- **Still open:** a typed `SimulationSpec` (template + parameters) instead of raw JS;
  Mafs/Three.js/Rapier; legal review of p5 LGPL distribution and third-party content.
