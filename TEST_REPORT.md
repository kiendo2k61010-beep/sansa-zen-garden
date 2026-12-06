# V2 verification · 6 December 2026

The local test machine ran Windows 11 Pro, AMD Ryzen AI 7 350, integrated Radeon 860M graphics, approximately 31 GiB of usable RAM, Chrome 158.0.8127.90 and Node 24.21.0. Browser tests used headless Chrome with WebGL2 through ANGLE/D3D11. All network traffic in the benchmarks stayed on loopback. The Korean reference audit has a December 5 cutoff.

## Functional coverage

| Check | Result |
| --- | --- |
| TypeScript, Vite production build and ESM server bundle | Passed. Vite reported its size advisory for the Three.js vendor chunk, approximately 518 kB minified or 131 kB gzip. |
| Node tests | 82 passed, zero skipped. The pre-upgrade baseline had 74 passing tests. Coverage includes shared collision/terrain, pathfinding, camera clearance, seat and placement picking, resources, animations, audio synthesis, calendar times, laps, rooms, capped capacity, recovery, moderation and ownership. |
| Production startup and bundled client | Direct room URLs, static assets, Socket.IO, private invitations and room isolation passed. `scripts/production-smoke.mjs` exercised 20 clients. |
| Two browser profiles on the compiled server | In 25.2 s both Chromium sessions received full snapshots, delta updates and motion on loopback. The run exercised rituals, map travel, reload and departure with zero browser errors. The second visitor's departure appeared in 66 ms. |
| Shared content | Two independent browser profiles created, read, searched, reported, edited and deleted actual placements. Reloading recovered the author's editing rights. A competing placement and an unauthorized edit/deletion are covered by backend tests. |
| Database migration and restart | Separate compiled Node processes restored shared records and editing rights using file-backed SQLite. The libSQL network adapter also completed a local HTTP round trip to a standalone sqld 0.24.32 process under WSL. Node 22.23.5 and Node 24.21.0 were exercised. Production without a configured database admitted visitors and reported the record subsystem as unconfigured. |
| Rituals and audio | Browser tests cover single/continuous bows, mala rollover and manual completion, standing/seated meditation, synced greetings, manual/automatic moktak, incense turns, two dances, a guided pagoda lap, and bell/pond effects. Web Audio samples verify a non-silent original chant, the shared-service phase, channel mute/volume and saved preferences. |
| Responsive interface | Mobile touch emulation covers entry, joystick, tap, pinch, map selection and panels. Language tests switch between Vietnamese, English and Korean and reload the preference. |

## Rendered walkthrough

Each cell reports submitted frames per second for a 4.2-second visit. Median draw calls per rendered frame are in parentheses. Medium used a 1440 × 900 canvas. Low used a 390 × 844 drawing buffer with Chrome's touch emulation on the same laptop GPU.

| Place | Medium desktop | Low touch viewport |
| --- | ---: | ---: |
| Pagoda | 117.5 (139) | 117.9 (40) |
| Lotus bridge | 114.6 (209) | 96.3 (80) |
| Reflection courtyard | 112.7 (187) | 112.7 (46) |

The 95th-percentile interval between frames ranged from 8.5–8.7 ms on desktop and 8.5–16.9 ms on the touch viewport. Camera position, available refresh rate, shader compilation, browser load and hardware affect these measurements. [Temple hall screenshot](docs/images/main-hall.jpg) · [Moonlight stage screenshot](docs/images/moon-courtyard.jpg)

## Memory and concurrency

| Scenario | Observation |
| --- | --- |
| Headless Chrome rendering one visitor and 19 moving Socket.IO peers | The final browser run measured 92.2 animation frames/s over 8.03 s on Auto, with a 25.2 ms p95 frame interval, 567 draw calls in the sampled frame and 10.7 KiB/s of inbound WebSocket data. One browser rendered all 20 avatars. |
| Browser, one visitor, 1280 × 800 Medium | Six approximately one-minute samples over 365.8 s in the bundled app, visiting six areas. Mean animation-frame rate per visit ranged from 71.6 to 119.4 FPS. JS heap after forced GC was 10.26 MB at entry, 11.31 MB after the first area and 11.81 MB after the sixth. No page errors. This measures JS heap over six minutes, excluding GPU/driver memory. |
| 100 moving Socket.IO clients, one room, explicit capacity 100 | 15 s at 10 updates per client per second. All 15,000 pose updates accepted. p95 acknowledgment 14.3 ms. About 47.1 KiB/s of snapshot JSON per visitor. |
| 20 moving clients, one room | In 300 s all 60,000 updates were accepted. p95 acknowledgment 6.4 ms and 10.94 KiB/s per visitor. Combined process RSS across client and server samples ranged from 104–122 MiB and ended at 115 MiB. |

The public room default remains 24. These runs do not establish a ceiling on Render, on mobile hardware, or over a wide-area network. GPU memory over hours, device haptics, locked-phone audio, managed-database failover and production rollback are outside the measured conditions.

## Repeat the measurements

```sh
npm test
npm run build
npm run test:e2e
node scripts/production-smoke.mjs
node scripts/record-restart.mjs
node --import tsx scripts/room-load.ts
```

The Playwright suite writes results and screenshots in `artifacts/`. To refresh the automated verification table below, run `node scripts/verify-unit.mjs`, the full Playwright suite, then `node scripts/write-test-report.mjs`.

For the traffic soak, set `LOAD_VISITORS=20` and `LOAD_SECONDS=300`. For the browser soak, start a local production server and run `node scripts/browser-soak.mjs` with `SOAK_URL` set to that loopback origin. The script defaults to six minutes. Use `TEST_SQLD_URL` with a disposable local sqld endpoint to repeat the network database restart check.

<!-- verification-results:start -->
## Automated verification

| Suite | Passed | Duration | Run time (UTC) |
| --- | ---: | ---: | --- |
| Node unit and integration | 82/82 | 11.1 s | 2026-12-06T06:59:18.041Z (finished) |
| Playwright | 19/19 | 288.3 s | 2026-12-06T07:01:10.853Z (started) |

<!-- verification-results:end -->
