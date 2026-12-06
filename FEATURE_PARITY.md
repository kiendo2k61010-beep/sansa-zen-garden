# Sansa Zen Garden V2 · audit and parity

Audit date: 2026-12-05 (ICT). Baseline: `1e1c5dc` on `main`. The production health endpoint answered with a room limit of 24 and region namespaces. The baseline and reference below describe observed code or published behavior. Release verification is tracked in TEST_REPORT.md.

| Experience | Korean reference evidence | Local baseline and V2 work required |
| --- | --- | --- |
| Anonymous visits, real room occupancy | Public room picker, guest identity and room/instance/region links | Socket.IO rooms, invites, reservations and counts work. Active public chat conflicts with the requested silent temple. |
| Village and movement | Temple hall, gardens, pond, pagoda and Worldly Zone. Click, keyboard, orbit and pinch controls | Procedural wooden hall, altar, 12 cushions, pond, bell, bathhouse and market. Walking bounds 56 × 51, fixed navigation grid and schematic map. Extend connected trails, camera collision and landmark selection. |
| Bow, palms, beads | Repeating bows and stop, greeting, 108 beads with additional cycles | Animated bows and greetings, local counter stops at 108, no durable practice journal. |
| Incense, bell, moktak, pagoda | Official interface lists these practices including manual and automatic moktak. Exact queue discipline and lap implementation were not publicly verified. | Temporary bell and floating pond lantern events. Dedicated incense queue, moktak and walking practice missing. |
| Wish garden | Color, public wish of up to 40 characters, empty hook | Pond lantern is a timed effect. No persistent wishes or placements. |
| Reflection Courtyard | Effective Dec 2: short messages on tiles or lanterns, search, personal records, editing, removal and reports. The earlier song/artist form is retired. | No record storage, edit credentials, moderation or courtyard. |
| Moonlight Courtyard | Dance, changing track display and independent music control | No dance or dedicated stage/music. |
| Ceremony | Personal and shared chanting, 05:00/18:00 KST, background settings | Synthesized ambient loops and effects. No chanting clock, private practice history or independent mixer buses. |
| Other documented reference activities | Reference privacy text also describes virtual coffee, and the independent guide describes external developer support | Lower priority relative to requested temple rituals. No payment or commercial collaboration is part of this upgrade. |
| Accessibility, graphics and localization | Multiple languages, sound controls, loading/retry UI | Vietnamese React UI, adaptive graphics, instancing and LOD. English/Korean, expanded map, lighting controls and measured release performance needed. |

The official site supplies the current short-message policy, ownership model, rituals and ceremony times. Its indexed interface contains older collaboration labels alongside the effective-date notice. The secondary guide records its own hands-on results on October 31, including beads beyond 108, room entry and Moonlight dance controls. Neither source establishes performance on the user's hardware. [Official temple](https://sansatemple.com/) · [Official room and courtyard notice](https://sansatemple.com/?room=maru-02&instance=0&region=apac) · [Independent hands-on guide](https://sansatempleweb.com/en/)

## Repository inventory

React 19 and Vite render a DOM overlay over a lazy-loaded Three.js r180 scene. The controller and server share rectangular obstacles, stair heights and legal positions. Avatars are articulated procedural meshes. Web Audio synthesizes the baseline soundscape. Repeated geometry uses instancing or baking. Third-party software and font notices live in public/licenses. The four reference JPEGs at repository root are not shipped by Vite.

Express serves both the built static site and Socket.IO. A single process owns membership, seats and RAM event history. URL regions are logical namespaces. Join acknowledgments and periodic snapshots drive client interpolation and position correction. Vite proxies development requests to port 3001. Render builds with npm and starts the bundled server. Docker and local preview scripts are alternative launch paths. Existing Node and Playwright suites cover movement, seating, rooms, audio, gestures and the initial visuals.

## V2 result on the feature branch

| Area | Implemented in V2 | Scope of evidence |
| --- | --- | --- |
| Mountain village | Connected outer loop, gate, pagoda, lake bridge and koi, reflection court, lantern walk, stage, bamboo and cherry groves, tea and mountain pavilions, rock garden, four outdoor seats and an original altar mural | Shared legal-position tests, raycasting and rendered landmark visits |
| Navigation | Expanded A* grid, terrain and stair heights, bridge clearance, obstacle-aware orbit camera, acceleration, interactive world map, server-validated fast travel | Client/server collision tests and desktop/touch browser exercises |
| Temple practice | Single/repeated bows with four targets, palms, multi-cycle mala, rhythmic moktak, queued incense, bell, guided/manual pagoda walking, seated and standing meditation | Character, journal, sound, queue and browser tests |
| Wishes and reflections | 24 hooks and 24 courtyard spots per room, colors and placement preview, scene picking, search, ownership, editing, deletion, reports and moderator review | Two independent browser profiles and separate production server restarts with SQLite |
| Quiet multiplayer | Public rooms use ritual gestures. Private invitation rooms keep their existing chat. Room limits, isolation, restore, delta movement and animation updates are server-controlled | Browser regression suite and loopback load tests |
| Ceremony and music | Private or time-aligned synthesized six-syllable Vietnamese chant, reference services and optional ICT times, four audio buses, moonlit stage and two dances | Clock-boundary unit tests and browser audio checks. V2 ships one original stage composition. |
| Journal and settings | Device-private dated journal and reminders while visiting. Vietnamese, English and Korean interface, sound/background preferences, graphics presets and lighting phases | Persistence and language switching tested in Chromium |
| Operational limits | Remote libSQL connection is supported. Production without a database explicitly reports shared records as unavailable. Physical phones, WAN/Render capacity and a live managed database require deployment-side validation. | Details and measurements in [TEST_REPORT.md](TEST_REPORT.md) |
