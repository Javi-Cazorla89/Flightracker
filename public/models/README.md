# Aircraft models

Drop optimised `.glb` files here and the app uses them instead of the procedural model. For each type it
tries the type's own file, then the generic file for its class, then falls back to the procedural model.

## Bundled models

| File | Used for (ICAO types) |
|---|---|
| `a319.glb` | A319, A19N |
| `a320.glb` | A320, A20N, and the generic model for every other narrowbody (A220, 757) |
| `a321.glb` | A321, A21N |
| `b738.glb` | B737, B738, B739, B38M, B39M |
| `b744.glb` | B744, B748 |
| `b789.glb` | B788, B789, B78X, and the generic model for every other widebody (767, 777, A330) |
| `a359.glb` | A359, A35K |
| `a388.glb` | A388 |

Regional types (E-Jets, CRJ, ATR, Dash 8) look for `regional.glb`, which isn't bundled, so they use the
procedural model. `b77w.glb` (B772, B77W) is also free to add. Each model is resized to fit the viewer.

The mapping lives in `shared/aircraft.ts`: `glb` on each type, `GENERIC_GLB` for the class fallbacks.
Credits are in `CREDITS.md`.

## Where to get them

Search Sketchfab for downloadable models with a Creative Commons licence (for example "Airbus A321neo",
"Boeing 737 MAX 8"). Prefer models under about 50k triangles, with a white or neutral livery. Downloading
needs a free Sketchfab account. Record each model's title, author and link in `CREDITS.md`, since CC-BY
requires attribution.

## Optimise before adding

```bash
npx @gltf-transform/cli optimize input.glb public/models/a321.glb --compress meshopt --texture-compress webp
```

Aim for under 5 MB per file. The viewer expects **+Y** up. The bundled models point their nose along +Z, so `nose()` in
`shared/aircraft.ts` turns them a quarter turn to +X; for a model facing another way, set its own `rotationY`
(radians).
