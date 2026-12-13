# DUSTLINE

**Chase the golden hour.** A complete, browser-based desert motorcycle game with torque-driven physics, handcrafted trails, an illustrated Canvas world, and an original synthesized soundtrack.

## Run

Requires Node.js **20.19+ or 22.12+** and npm.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite, normally **http://localhost:5173**.

```sh
npm test         # Run the actual physics simulations and regression checks
npm run build    # Type-check and produce dist/
npm run preview  # Serve the production build locally
```

Deploy `dist/` to any static web host. All artwork, fonts, audio synthesis, and dependencies are local; the game needs no backend or external service.

## Ride

| Input      | Action                                                         |
| ---------- | -------------------------------------------------------------- |
| **W / ↑**  | Throttle                                                       |
| **S / ↓**  | Brake; hold at a stop to reverse                               |
| **A / ←**  | Lean back, lift the front wheel, rotate backward in the air    |
| **D / →**  | Lean forward, lower the front wheel, rotate forward in the air |
| **Space**  | Retry after a crash or empty tank; use the last checkpoint     |
| **R**      | Fresh restart of the entire trail                              |
| **Escape** | Pause / resume                                                 |

Throttle and balance work together. Use short balance taps rather than holding a lean indefinitely. Build speed before gaps, match your landing angle to the ground, and **brake at machinery warning signs**. Holding both throttle and brake gives braking priority.

Amber canisters restore **25% fuel**. The engine consumes fuel at idle and more under throttle or powered reverse. An empty tank ends the run, including in midair. Head impacts, excessive chassis impacts, and canyon falls cause a physical crash and detach a jointed ragdoll rider.

The game pauses when the window loses focus. Narrow screens also have touch controls. Menus support keyboard focus, native buttons, volume controls, and reduced-motion preferences.

## The trails

1. **Golden Hour · 190 m** — forgiving hills, your first committed gap, breakable crates, and a checkpoint.
2. **Rust & Dust · 250 m** — an old timber bridge, a moving lift, stacked barriers, and a low-clearance mechanism that rewards braking.
3. **Devil’s Backbone · 300 m** — longer leaps, a raised landing route above a lower route, moving machinery, and two checkpoints.
4. **Proving Grounds · 180 m** — always available from the trail map or controls screen. Flat ground, small bumps, a steep climb, a short jump, a large jump, and a narrow landing platform.

Finishing a trail unlocks the next one. Best times, highest star ratings, unlocks, and audio preferences are saved to local storage. Each trail awards:

- **1 star:** reach the finish.
- **2 stars:** finish within 145% of the trail’s target time, with at most two crashes.
- **3 stars:** beat the target time, with no crashes and at least 20% fuel remaining.

Checkpoint retries restore the checkpoint’s collected-can state and at least 50% fuel, while preserving elapsed time and crash count. A fresh restart resets the run completely. Practice does not change campaign progression.

## Physics and architecture

TypeScript + Vite + **Planck.js**. Rendering uses the browser’s Canvas 2D API. Sound uses Web Audio; it starts after the first interaction.

- `src/physics.ts` — world, vehicle, suspension, controls, contacts, breakable props, failure rules, fuel, checkpoints, statistics.
- `src/levels.ts` — handcrafted world coordinates and sampled cubic terrain.
- `src/render.ts` — parallax mountains, procedural terrain, articulated bike/rider artwork, particles, and velocity-aware follow camera.
- `src/main.ts` — fixed-step accumulator, input, pause/focus handling, progression, and game lifecycle.
- `src/ui.ts`, `src/style.css` — title screen, trail selection, tutorial, HUD, dialogs, and responsive layouts.
- `src/audio.ts` — engine pitch, wind, brakes, impacts, pickup tones, and completion cues.
- `src/storage.ts` — validated, failure-tolerant local saves.
- `tests/physics.ts` — runnable simulation checks using Node assertions.

The motorcycle has four dynamic bodies: chassis, rear wheel, front wheel, and rider. Both wheels use physical `WheelJoint` springs and dampers. The rear joint’s motor applies torque; the vehicle is never translated or assigned a driving velocity. Both wheels brake, while player lean applies bounded chassis torque and moves the rider through a limited revolute joint. A crash releases the rider and adds jointed limb bodies.

The world advances at **120 fixed physics steps per second**, with 8 velocity and 3 position solver iterations. Rendering runs independently with `requestAnimationFrame`, targeting 60 FPS. Frame catch-up is capped, body collision is continuous, and decorative particles are limited to 200. Splinter collision filtering prevents tiny debris from wedging a wheel. Moving platforms and rotating obstacles are physical kinematic bodies.

### Handling parameters

Edit the exported **`TUNING` object in `src/physics.ts`**. Units are metres, kilograms, seconds, radians, and newton-metres; world Y points upward.

| Parameter             |   Default | Effect                                                          |
| --------------------- | --------: | --------------------------------------------------------------- |
| `step`                | `1 / 120` | Fixed simulation timestep                                       |
| `gravity`             |     `-17` | Downward acceleration; stronger gravity shortens jumps          |
| `wheelRadius`         |    `0.43` | Wheel size and speed-to-rotation relationship                   |
| `wheelDensity`        |    `1.35` | Unsprung mass and rotational inertia                            |
| `chassisDensity`      |       `8` | Bike mass, weight transfer, and impact momentum                 |
| `traction`            |    `1.65` | Tire friction, mixed by the engine with terrain friction        |
| `suspensionHz`        |     `5.2` | Spring frequency; raise for stiffer suspension                  |
| `suspensionDamping`   |    `0.78` | Damping ratio; raise to suppress bounce                         |
| `driveTorque`         |      `40` | Rear-wheel motor torque; controls acceleration/climbing         |
| `driveSpeed`          |      `34` | Wheel motor speed limit in rad/s, about 53 km/h on flat terrain |
| `brakeTorque`         |      `35` | Per-wheel braking torque and resulting weight transfer          |
| `reverseSpeed`        |      `10` | Reverse motor speed limit                                       |
| `leanTorque`          |      `60` | Grounded balance torque                                         |
| `airTorque`           |      `30` | Airborne rotation torque; applied progressively through inertia |
| `angularDamping`      |    `1.25` | Chassis rotational damping                                      |
| `fuelIdle`            |     `0.4` | Fuel percentage consumed per second at idle                     |
| `fuelThrottle`        |     `7.1` | Additional fuel percentage consumed under power                 |
| `fuelPickup`          |      `25` | Fuel restored by a canister                                     |
| `chassisCrashImpulse` |      `31` | Serious chassis-impact threshold                                |

Trail difficulty, three-star target times, pickup positions, checkpoints, platform movement, and obstacle locations are defined in `src/levels.ts`. Terrain is authored as separate arrays of `[x, y]` points; an interruption between arrays creates a gap. The Proving Grounds is the quickest place to evaluate handling changes.

## Verification

`npm test` runs all four courses to completion using a digital-input test rider that updates throttle, brake, and lean at 20 Hz. It does not move bodies or bypass collision detection. The same check covers propulsion, spring travel, braking with simultaneous throttle, reverse, wheelies, full forward/back rotations, pickups, breakable barriers, checkpoint safety, complete restarts, airborne fuel depletion, upside-down crashes, ragdoll release, high-speed wall collision, moving machinery, and repeated-restart body/joint counts.

For a manual browser pass, ride Golden Hour, pause mid-jump, retry from a checkpoint, use a full restart, and complete a trail to check unlock persistence after reloading. The development build exposes a **read-only** `window.dustline.snapshot` for inspecting vehicle state and suspension travel. That diagnostic object is omitted from the production build.

## Credits

Game, procedural illustrations, and synthesized audio created for Dustline. Barlow and Barlow Condensed by the Barlow Project Authors, bundled under the SIL Open Font License in `public/fonts/OFL.txt`. Planck.js is distributed under its MIT license.

## License

The code is MIT, see `LICENSE`. The Barlow fonts in `public/fonts/` keep their own license (`public/fonts/OFL.txt`).
