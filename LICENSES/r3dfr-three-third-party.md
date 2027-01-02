Third-party software added or used by the r3Dfr (Realtime 3D Frame-by-Frame Rendering) 3D look (branch r3dfr-three)

Added as runtime dependencies (loaded only when a board element is converted to 3D):
- three 0.188.0 (https://github.com/mrdoob/three.js), MIT License. Includes the RoomEnvironment
  studio lighting helper used from three/addons/environments/RoomEnvironment.js.
- @types/three 0.188.0 (types only, DefinitelyTyped), MIT License. Development only.

Already in the repository and used by the 3D look (no change):
- RoomEnvironment, RoundedBoxGeometry (three addons, scripts/model3d), MIT License, as part of three.

No network assets, no fonts, no images and no HDR files are fetched or bundled. Every texture is generated in code.
