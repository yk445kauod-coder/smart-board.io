# Board engine: extension points

The board engine lives in `shared/board/engine/` (pure logic, no React) and `src/board/engine/` (drawing).
`BoardEditor.tsx` only calls these pieces; new features should not need edits to the rest of the editor.

## Where things go

| Want to add | Touch |
| --- | --- |
| A new element kind or field | `shared/board/model.ts` (zod schema, `BoardElement` union), then bump the version in `migrate.ts` if old saves change |
| A new command (e.g. from the agent) | `shared/board/reducer.ts` (`applyCommand`). `element.patch` already exists for partial updates |
| A new library shape | `shared/board/engine/shapes.ts` (outline and `SHAPE_IDS`, `SHAPE_LABELS`) |
| Sketch look or fill pattern | `shared/board/engine/sketch.ts` (`sketchOutline`, `FillPattern`) |
| Connector routing (straight, orthogonal, curved) | `shared/board/engine/connectors.ts` (`resolveConnector`, `rebindConnectors`) |
| Pen shape recognition (line, rect, ellipse, triangle) | `shared/board/engine/recognize.ts` (`recognizeStroke`) |
| Eraser splitting strokes | `shared/board/engine/erase.ts` |
| Alignment, snapping | `shared/board/engine/align.ts`, `snap.ts` |
| Tree or flow layout | `shared/board/engine/layout.ts` |
| Mermaid flowchart import | `shared/board/engine/mermaid.ts` (subset: `flowchart`/`graph` with edges and labels) |
| Templates sheet entries | `shared/board/engine/templates.ts` (`TEMPLATE_IDS`, `TEMPLATE_LABELS`, `templateElements`) |
| Drawing a new element | `src/board/engine/render.tsx` (one component), then one branch in `BoardEditor` `renderElement` |
| Corner dock (minimap, style switch, templates) | `src/board/engine/EngineDock.tsx` |
| Demo board for screenshots and tests | `shared/board/engine/showcase.ts` (`buildShowcaseDoc`) |

## Rules the engine keeps

- Loading goes through `migrateBoard`: unknown or broken elements are dropped and counted, and a newer saved version is refused rather than corrupted.
- Connectors store `fromId` / `toId` and a `route`; their geometry is recomputed by `rebindConnectors` after every command.
- Sketch and clean styles are per element (`style`), so one board can mix both.

## Tests

`tests/unit/board-engine.test.ts`, `tests/unit/showcase.test.ts` (showcase has no dropped elements, outline path helper). Run with `npx vitest run tests/unit`.
