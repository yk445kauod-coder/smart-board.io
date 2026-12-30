# Third-party notice

## cursor-swarm-build (vendored)

- Project: cursor-swarm-build
- Author: Hadbi Mohamed (gost1930)
- URL: https://github.com/gost1930/cursor-swarm-build
- Commit: de9e5999cd9be9d25ed5a751b4885fdeb5ad5204 (v0.1.0)
- Licence: MIT (full text in LICENSE in this folder)

Files copied from `src/` at that commit: `cursor.ts`, `draw.ts`, `geometry.ts`, `layers.ts`, `plan.ts`.
Not copied: the upstream page scanner (`layers.ts` collectLayers is kept unchanged but not called), `player.ts`
(its requestAnimationFrame loop, page scroll tour and DOM hiding are replaced by `../../controller.ts`), `hud.ts`,
`index.ts`, `replay-gate.ts`, the demo and the tests.

Local changes (MIT allows this; the copyright notice stays in LICENSE):
- `plan.ts` `buildPlan`: the cursor count and the build time target can be passed in (`look.cursors`, `look.targetSeconds`).
  Without them the upstream values are used unchanged.
