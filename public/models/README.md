# Aircraft models

Drop optimised `.glb` files here and the app uses them instead of the procedural model for that type.
Types not listed, and any missing file, fall back to the procedural model automatically.

| File | Used for (ICAO types) |
|---|---|
| `a320.glb` | A320, A20N |
| `a321.glb` | A321, A21N |
| `b738.glb` | B738 |
| `b38m.glb` | B38M, B39M |
| `b789.glb` | B788, B789, B78X |
| `a359.glb` | A359, A35K |
| `b77w.glb` | B772, B77W |

The mapping lives in `shared/aircraft.ts` (`glb: { file, scale?, rotationY? }`).

## Where to get them

Search Sketchfab for downloadable models with a **CC-BY** licence (for example "Airbus A321neo",
"Boeing 737 MAX 8"). Prefer models under about 50k triangles, with a white or neutral livery. Downloading
needs a free Sketchfab account. Record each model's title, author and link in `CREDITS.md`, since CC-BY
requires attribution.

## Optimise before adding

```bash
npx @gltf-transform/cli optimize input.glb public/models/a321.glb --compress meshopt --texture-compress webp
```

Aim for under 5 MB per file. The viewer expects the nose to point along **+X** and **+Y** to be up. If a
model faces another way, set `rotationY` (radians) for it in `shared/aircraft.ts`.
