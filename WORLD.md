# The mountain village

The original hall and its twelve cushions remain at the heart of the village. The southern approach passes through a three-bay timber gate. The eastern route follows the wish garden and lake to the reflection courtyard. A northern ridge links the pagoda, mountain pavilion and bamboo retreat. The western path returns through the tea pavilion and cherry grove.

## Survey

One world unit represents one metre. Positive z points south. The original 56 × 51 m envelope covers 2,856 m². The expanded 132 × 118 m envelope covers 15,576 m². Sampling the centre of each 1 m grid square with the shared 0.43 m avatar clearance produced 2,326 valid positions on the original main branch and 14,316 in the expanded scene, approximately 6.15 times the sampled walkable area.

| Destination | Map position (x, z) | In-world details |
| --- | --- | --- |
| Main hall | 0, 5 | Altar, three stair levels, roof reveal and twelve multiplayer cushions |
| Bell pavilion | −16, 10.5 | Timed bell swing and shared sound |
| Original pond | 8.4, 13 | Lotus, floating lantern and side garden |
| Bath and market | 21, −13 and −21, 20 | Original bathhouse, steam and craft stalls |
| Southern gate | 0, 42 | Three curved roofs, stone plinths, directional arrows and approach |
| Wish garden | 38, 17 | Two timber racks with 24 individually selectable hooks |
| Reflection court | 47, −6 | 24 selectable locations on a stone grid for plaques or small lanterns |
| Pagoda | 45, −31 | Four roof tiers and a 7 m radius clockwise circuit around (45, −38) |
| Moonlight courtyard | 29, 45 | Timber dance floor and suspended paper lanterns |
| Lotus bridge | 50, 32 | Walkable arched deck over an 18 × 10 m pond, animated koi and a small waterfall |
| Bamboo retreat | −46, −34 | Wind-driven grove and a cushion beside the path |
| Mountain pavilion | −9, −54 | Summit, bench and cushion at 3.4 m elevation |
| Stone garden | −16, −32 | Sand ripples around grouped rocks |
| Cherry grove | −43, 36 | Pink tree crowns, benches and a return trail to the gate |
| Tea pavilion | −52, 6 | Timber pavilion with a ceramic tea set and cushion |

## Geometry and movement

- `shared/village.ts` defines the extents, authored path polylines, terrain, bridge, planting plans, slot transforms and outer obstacle footprints. The scene and map render these same coordinates. The shared server collision model uses a 5 m spatial index.
- `src/scene/controller.ts` searches a 0.6 m grid with A*, rejects diagonal corner cuts and reduces the route to collision-tested segments. The manual controller accelerates toward the requested velocity, brakes on release and subdivides movement to at most 0.08 m per collision step.
- `src/scene/village.ts` batches opaque objects by site into indexed meshes with vertex colours. Camera distance controls site visibility. Existing grove and grass instancing remains in `nature.ts`. Bamboo bends in a vertex shader. Water uses moving normals and a view-angle sky reflection. All nine koi share one instanced mesh.
- Record sockets keep stable slot numbers. Record updates change instance matrices and colours on existing meshes. Deleting a record leaves its socket available for selection. Each pool has a fixed maximum of 24 positions.
- Four additional multiplayer cushions are located at the bamboo, tea, lake and summit pavilions or clearings. The same seat-claim protocol serves all sixteen cushions.
- The compact map follows the visitor. The expanded map shows the full bounds, localized place names, remote visitors and discovered landmarks. Selecting a landmark walks there. The optional fast-travel control requests a named destination from the server.

## Verification

The navigation and environment suites cover the complete orbit, bridge clearance and heights, collision around visible furniture, routes from the arrival court to every landmark and cushion, occlusion, record placement, GPU resource reuse and disposal.

Run `npx playwright test tests/browser/village.spec.ts` to capture the three-stop browser walkthrough in desktop and touch-emulated viewports. Each run creates JPEG screenshots and a JSON file containing measured animation-frame rate, p95 frame interval, drawing-buffer resolution, draw calls and graphics adapter under `artifacts/`.
