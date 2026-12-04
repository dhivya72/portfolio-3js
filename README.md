# Pawan Pareek — Cinematic Portfolio (v12: halftone hero, scrolling ribbon, portal → runway page)

Static site, no build step. Serve the folder over HTTP (`npx serve .` or `python3 -m http.server`) — ES modules and the GLB won't load from `file://`.

## Chapter 1 (the first page)
* **Halftone portrait** (`js/scene-hero.js`): cream dots on red, built from `assets/portrait/pawan-halftone-src.png`
  (R = luminance, G = silhouette mask). The cursor paints a fading trail; dots under the trail drift off their grid and
  break into fine speckle. The portrait reveals itself dot by dot on load and tilts slightly with the pointer.
* **Ribbon of cards** orbiting the bust: in front on the near side, behind it on the far side (real depth, same THREE scene).
  Card content lives in `js/data.js` (`RIBBON`). Card 0 is the **portal**.
* **Portal drive**: as you keep scrolling the ribbon rolls (scroll + cursor both move it), parks with the portal card front-right,
  then scatters while the bust dissolves and the portal card is *driven* toward the camera until it fills the screen as the next page.
* **Runway page** (`runwayState` in `choreo.js`): the portal card becomes a beige paper page (topographic contours, paper grain, animated
  dashed routes, all parallaxing with the cursor). The aircraft rises from the bottom centre along the dotted route, banking into its curves
  (bank = how fast the heading changes) and always pointing the way it travels. **The camera follows it** (`camShift`): the route, cards and
  background slide past, then the camera lets go and the aircraft leaves through the top. A soft shadow trails it (CSS drop-shadow on the canvas).
* **Companies** (`CAREERS` in `data.js`, five of them, ending with Garrett Advancing Motion) reveal alternately left / right as the nose
  passes (`RUN_STOPS`). Each has a typographic mark; the **active** milestone shows its short description (`desc`), the others dim.

## Timeline (percent of the pinned scroll; 47 screens desktop, 30 mobile)
| key | range | what |
|---|---|---|
| hero | 0–12 | headline, callouts, bio leave (DOM) |
| rib | 0–14 | ribbon orbits, parks with the portal card front-right |
| approach | 14–24 | ribbon scatters, bust dissolves, portal card swells to the full screen |
| run | 24–50 | runway page: aircraft climbs bottom-centre → top, 4 companies reveal left/right alternately |
| portal | 50–57 | runway page fades, next chapter revealed |
| cardIn … swap | 52–97.5 | unchanged |

`js/choreo.js` holds all the maths as pure functions of the scroll state (ring path, flight path, banner, camera) — no THREE, no DOM —
so `node --test tests/choreo.test.mjs` verifies it (48 tests across 5 aspect ratios).

## Tuning
* Aircraft size/lean: `update()` in `scene-aircraft.js`, weave `runX`. Company heights/sides: `RUN_STOPS`. Portal parking spot: `PORTAL_PHI`. Ribbon size/shape: `makeRing`.
* Colours: `--red`, `--cream`, `--yellow` in `css/style.css` (and the matching constants at the top of `scene-hero.js`).
* Portrait: replace `pawan.jpg`, then regenerate `pawan-halftone-src.png` (cut-out, crop to head + shoulders, contrast; R = luminance, G = mask).
  A higher-resolution, plainer photo will give a sharper bust.

## Legacy
`legacy/` keeps the v10 files (aircraft flies in, U-turns, camera dives into a passenger window). The window detection
(`js/windows.js`) is still in the repo.

## Alternative career view: "Cards" (experimental, additive)
The original timeline is untouched and stays the default. `?career=alt` (or the **Timeline / Cards** switch, bottom-left) swaps the runway
company cards for a new **Experience** section after the pinned scroll: five identical 3D cards in a bottom-anchored semicircular fan.
`?career=timeline` forces the original. No reload is needed to switch; the 3D module is only downloaded when first used.

| file | role |
|---|---|
| `js/alt/fan.js` | pure maths: fan layout, detail pose, retreat pose, damping, `AltState` machine (unit-tested: `node --test tests/choreo.test.mjsfan.test.mjs`) |
| `js/alt/controllers.js` | `CursorController` (pointer + velocity), `CameraController`, `CardController` (tilt / twist / float / hover), `DetailUI` (masked, staggered reveal) |
| `js/alt/career-alt.js` | renderer, lights, shadows, Raycaster picking, **transitions** (intro / select / back), env fade, shader warm-up |
| `js/alt/envs.js` | five brand universes (McKinsey ribbons, Maersk sea + routes + ship, Accenture chevrons, Viasat orbits + satellites + the aircraft GLB, Garrett turbocharger + airflow) |
| `js/alt/brands.js` | brand colours, card artwork, per-company detail copy |
| `js/alt/alt-entry.js`, `css/career-alt.css` | toggle + wiring, styles |

* **States:** `intro -> idle -> selecting -> detail -> returning -> idle`. Clicks only work in `idle`, Back / Esc only in `detail`, so tweens never fight.
* **Exact return:** every card has an immutable `home` pose; the return tweens to it and then snaps to it.
* **Logos:** drop real files in `assets/logos/` and list them in `LOGO_FILES` (`brands.js`). Until then the cards use typographic stand-ins.
* **Detail copy:** `details` in `brands.js`. `projects` and `achievements` are empty on purpose (empty sections are not rendered): fill them in.

## Skills section: pill -> pastel screen -> falling card -> 4-card carousel -> white star -> stack
`js/skills.js` + `css/skills.css` + the `#skills` block in `index.html`, driven by `page2` (59-93 of 117 timeline units, `choreo.js`).
The phase table is at the top of `skills.js`; edit the four cards in `SKILLS` (`hue` sets each pastel colour).

## v17 — flight map with five stops (replaces the runway, the black corporate-card chapter and the Timeline/Cards switch)
After the portal page opens, the aircraft flies a hand-drawn route (`PTS` in `js/choreo.js`, traced from the sketch). It flies a leg, pauses at a stop,
the stop's **page opens from that point** (circle reveal), plays while you scroll, closes, and the aircraft flies to the next stop.

| stop | page | scroll range (% of pin) |
|---|---|---|
| 01 About | `#pg0` | fly 24-28, page 28-35 |
| 02 Experience | `#pg1` (5 companies from `CAREERS`) | fly 35-39, page 39-55 |
| 03 Skills | `#skills` | fly 55-59, page 59-93 |
| 04 Education | `#pg3` (`EDUCATION` in `data.js`) | fly 93-97, page 97-105 |
| 05 Contact | `#pg4` (`CONTACT` in `data.js`: paste your Instagram / LinkedIn / email / phone links in `href`; 3D cubes in `contact-3d.js`) | fly 105-109, page 109-116 |

Edit the route in `PTS`, the stops in `STOP_IDX` / `STOPS`, the words in `data.js`, page styles in `css/pages.css`.
The removed corporate-card world, the alt "Cards" fan and their tests are kept in `legacy/`.

## v18 — 3D Flight is now click-driven (2D map is unchanged)
`js/flight3d/index.js` is a small state machine instead of a scroll timeline:

`cruise → hold (circling the peak, "Land here" on its name board) → landing → landed → section (blank blue page) → closing → take-off → next peak … → overview`

* **Landing pads**: each peak has a flat summit pad (`TerrainManager.pads`, `PAD_FLAT` / `PAD_BLEND`). Peak positions live in `destinations.js`.
* **Planner** (`flightPath.js`): `FlightPlanner.cruise / land / overview` build terrain-aware legs from wherever the aircraft is right now, so nav links / board clicks can redirect the flight at any moment.
* **Next destination stays visible**: while cruising only the target board is shown (pinned to the screen edge with an arrow if off-screen), plus a beacon beam, a HUD pill and a progress bar. The camera looks partway toward the target.
* **Look around**: drag = orbit, wheel / +/- = zoom, *Reset view* and *Map view* buttons. Wheel is captured by the 3D stage (the pinned scroll length is ~0 in 3D mode, see `pin3d` in `main.js`).
* **Overview finale**: after the last section the aircraft climbs, the camera pulls up and every peak shows its name board (click a board to fly there). The old "PAWAN PAREEK" card was removed.
* **Section pages**: `sections.js` -> `SectionPage.fill()` is the single place to put the real content later (currently blank, a different shade of blue per section).
* Nav in 3D: *Map* = overview, other links fly to that peak (or land, if already circling it). `Esc` closes an open section.

## 3D Flight: opening top view (v18-4)
* The 3D world opens on an **aerial top view of the whole range**: five peaks in an arch, 01 far-left → 05 far-right, the plane hovering bottom-centre, and the dashed journey route (plane → 01 → … → 05). No guide arcs, no light beams: each peak only has its round landing pad + name board.
* Click a peak (or a bottom pill) and the plane flies there. **Cursor & Keys** (or any key/drag-free steer) leaves the top view for free flight; **Top View** returns to it; **Reset** puts the plane back at the start in the opening shot.
* The Map / Intro / Experience / Skills / Education menu is hidden in 3D mode (`body.mode-3d .view .nav .mid` in `css/flight3d.css` — delete that rule to bring it back).
* Layout lives in `DESTINATIONS` (`js/flight3d/destinations.js`); top-view camera in `render()` → `overviewActive` branch (`js/flight3d/index.js`); the start position is `startPos`.

## v18-5: terrain + steering
* Terrain (`js/flight3d/terrain.js`): open pale-ice valley with faint contour lines (shader, `onBeforeCompile`), tall jagged snow ranges around it, sharper destination peaks, blue shadow sides, cloud banks along the outer ranges (`clouds.js`). Tune `wall`/`floor`/`EXTRA_HILLS` for heights, `cIce/cSnow/cRock/cDeep` for colour.
* Steering: cursor steers only after it moves and never while over buttons/panels; pressing a key hands control to the keys until the cursor moves again. Cursor response has a dead zone + gentle curve. Plane now banks *into* the turn in both free flight and autopilot legs (`aircraft.js`).
