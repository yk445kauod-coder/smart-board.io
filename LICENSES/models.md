# 3D model library: licences and sources

Every model in `public/model3d/library/` is used under one of two licences: CC0 1.0 (public domain dedication) or CC BY 4.0 (attribution required).
Attribution for each model is the "attribution" field in `services/ai/teacherAgent/model3d/library/manifest.json`.
Models were compressed (texture resize to 192 px WebP, mesh simplification where dense, meshopt encoding); no other edits.
Sources: education models written for this project (project licence). Kenney and Khronos models were removed.

| id | name | category | licence | author | source | size |
| --- | --- | --- | --- | --- | --- | --- |

Total: 45 models, 5515 KB.

## Education models (procedural, project licence)

The models with ids such as atom.C, molecule.water, cell.animal, crystal.fcc and solar.system are written as code in services/ai/teacherAgent/model3d/edu/. They use no external files: geometry comes from formulas and bond data. They are covered by the project licence of this repository. Author: Smart Board project. No third-party assets are used. Element and molecule data (positions, bond orders, radii) are textbook values rounded for display.


## Removed: ready-made third-party library models

The ready-made Kenney and Khronos library models (public/model3d/library) were removed from this branch because they are not educational. Only the education models (procedural, project licence) remain. The model loader and edit tools still accept any GLB file the project exports or any model an agent designs.
