# Mountain temple architecture

## World plan

Coordinates are metres. North is negative Z. The original 56 × 51 m courtyard remains at its original coordinates. The outer envelope measures 132 × 118 m, or 5.45 times the former bounding area. Terrain and obstacles reduce the usable floor area. Client navigation and server movement validation import the same world definitions.

| Route | Places | Design and interaction |
| --- | --- | --- |
| South entrance and central axis | Tam quan (0, 42), main hall (0, 5), altar (0, −6.2) | Gate and stone approach lead to occupied/free cushions, the silk landscape, incense burner and Buddha. |
| Eastern valley | Wish garden (38, 17), reflection court (47, −6), pagoda (45, −38) | Twenty-four hanging hooks and twenty-four courtyard placements have stable indices per room. The pagoda has a seven-metre-radius circuit. |
| Southeast loop | Moonlight stage (29, 45), lotus bridge (50, 32), lakeside pavilion | The stage selects dance and music controls. The arched bridge crosses the water on a traversable strip. |
| Western gardens | Cherry grove (−43, 36), tea pavilion (−52, 6), bamboo grove (−46, −34) | Resting places, flowering trees and a shaded bamboo trail connect back to the old market. |
| Northern high ground | Summit pavilion (−9, −54), stone garden (−16, −32) | Terraced terrain joins the northern ridge and pagoda loop. |
| Original garden | Bell, floating lantern pond, bathhouse, craft fair and quiet woods | Existing routes and timed multiplayer effects remain accessible. |

`shared/village.ts` supplies coordinates, route polylines, terrain, bridge heights, deterministic vegetation, slots and footprints. `shared/world.ts` adds core obstacles, seats, landmarks, room parsing and protocol types. `src/scene/controller.ts` combines pathfinding, swept movement checks, acceleration, orbit and camera clearance. Fast travel is a named server operation with a validated landing point.

## Render and interaction

The engine owns a single Three.js scene, player controller, audio context manager and network client. Core architecture and planted gardens share materials. The village batches static geometry by site. Bamboo, trees and placements use shared geometry or instancing. Distance and quality settings reduce detail. Renderer pixel ratio and shadows respond to the preset. The sun's shadow area follows the visitor. The optional day cycle interpolates fog, skylight and sunlight on a common 20-minute clock. Lighting changes do not advance the ceremony clock.

The scene raycaster resolves seat, record-slot and walkable-surface hits. Shared records update pooled instance transforms and colors. Reading a placed record and selecting an empty location use the same slot identity in the scene, the React panel and the database. The engine discards late room fetches after a new join or disconnection.

## Rooms, records and practice

- **Transport.** Socket.IO on the same host as the web app. Membership is keyed by region, room and instance. An acknowledged join seeds the client. Negotiated full/delta snapshots update members, coordinates, facing, actions and seats. Clients without delta support keep the original snapshot messages. The server authorizes seat claims, travel, timed effects, records and ritual events.
- **Persistence.** The database stores public text, placements, color, timestamps, reports, hashed owner keys and private-room invite hashes. The room instance scopes records. A unique index arbitrates simultaneous claims. The Node development adapter uses SQLite. Render uses a remote libSQL service over its HTTPS-compatible client. Health exposes the record subsystem status.
- **Ownership.** A 256-bit browser edit key links records from that browser. Owner metadata is calculated for the requester. Shared broadcasts announce a change, followed by a fresh authorized read. Moderator actions use a separate server-side credential.
- **Rituals.** Avatar actions animate locally and on remote characters. The server coordinates seats, incense turns, bell cooldowns and moktak strikes. The browser tracks completed bows, meditation time, beads, full mala cycles and pagoda laps in a dated private practice journal.
- **Audio.** Web Audio starts after a visitor gesture. Ambience, effects, synthesized chant and courtyard music have separate gains. Scheduled playback calculates position within a service from the adjusted server clock. The persisted background preference controls playback when the tab loses visibility.
- **Interface.** React overlays the canvas. `src/i18n.ts`, the interface dictionary and component translations handle Vietnamese, English and Korean. The map and text destination selector use the same landmark coordinates.

Each Render process owns live presence, seats and queues. The tested deployment topology is one application process. Several geographic servers or independently scaled application replicas would need shared room authority before they could advertise one coherent population.
