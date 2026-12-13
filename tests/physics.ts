import assert from "node:assert/strict";
import { Box, Vec2 } from "planck";
import { LEVELS, TEST_LEVEL, type Level } from "../src/levels";
import { Simulation, NO_INPUT, TUNING, type Controls } from "../src/physics";

const flat: Level = {
  ...TEST_LEVEL,
  start: [6, 0],
  finish: 1000,
  terrain: [
    [
      [-100, 0],
      [1100, 0],
    ],
  ],
  fuel: [],
  checkpoints: [],
  platforms: [],
  crates: [],
  hazards: [],
  signs: [],
};
const gas: Controls = { throttle: true, brake: false, lean: 0 };
function run(sim: Simulation, seconds: number, input: Controls = NO_INPUT) {
  for (let i = 0; i < Math.round(seconds / TUNING.step); i++) sim.step(input);
}
function finite(sim: Simulation) {
  for (let body = sim.world.getBodyList(); body; body = body.getNext()) {
    const p = body.getPosition();
    assert(
      Number.isFinite(p.x) &&
        Number.isFinite(p.y) &&
        Number.isFinite(body.getAngle()),
      "all physics bodies must remain finite",
    );
  }
}

// Rear-wheel propulsion, real suspension, braking, reverse, and simultaneous input.
const road = new Simulation(flat);
run(road, 1);
assert(
  Math.abs(road.bike.speed) < 0.1,
  "no spontaneous acceleration on flat ground",
);
const settled = road.bike.rearJoint.getJointTranslation();
run(road, 1.2, gas);
assert(
  road.bike.speed > 8 && road.bike.position.x > 10,
  "wheel torque must propel the bike",
);
assert(
  road.bike.rear.getAngularVelocity() < -10,
  "the driven wheel must rotate",
);
assert(
  Math.abs(road.bike.rearJoint.getJointTranslation() - settled) > 0.025,
  "acceleration must load the suspension",
);
const beforeBrake = road.bike.speed;
run(road, 0.3, { throttle: true, brake: true, lean: 0 });
assert(
  road.bike.speed < beforeBrake - 1,
  "brakes must work even while throttle is held",
);
run(road, 2.5, { throttle: false, brake: true, lean: 0 });
assert(road.bike.speed < -1, "holding brake at a stop must reverse");
finite(road);

const wheelie = new Simulation(flat);
run(wheelie, 0.8, gas);
let lift = 0;
for (let i = 0; i < 72; i++) {
  wheelie.step({ ...gas, lean: 1 });
  lift = Math.max(
    lift,
    wheelie.bike.front.getPosition().y - wheelie.bike.rear.getPosition().y,
  );
}
assert(
  lift > 0.35 && wheelie.state === "riding",
  "throttle + lean back must produce a controllable wheelie",
);

for (const direction of [-1, 1]) {
  const air = new Simulation({ ...flat, start: [6, 80] });
  air.step({ throttle: false, brake: false, lean: direction });
  assert(
    Math.abs(air.bike.chassis.getAngle()) < 0.02,
    "air control must accelerate, never snap",
  );
  run(air, 1.65, { throttle: false, brake: false, lean: direction });
  assert(
    air.bike.chassis.getAngle() * direction > Math.PI * 2,
    "both front and back rotations must be possible",
  );
  finite(air);
}

// A digital test rider uses only the same throttle/brake/lean inputs as the player.
// Steering is updated at 20 Hz; it never changes a body position or velocity.
const results: string[] = [];
for (const level of [...LEVELS, TEST_LEVEL]) {
  const sim = new Simulation(level);
  const seen = new Set<string>();
  let input: Controls = gas,
    minSpring = Infinity,
    maxSpring = -Infinity;
  for (let i = 0; i < 120 * 65 && sim.state === "riding"; i++) {
    if (i % 6 === 0) {
      const x = sim.bike.position.x;
      let slope = 0;
      for (const line of sim.terrain) {
        const j = line.findIndex((p) => p[0] > x + 2);
        if (j > 0) {
          slope = Math.atan2(
            line[j][1] - line[j - 1][1],
            line[j][0] - line[j - 1][0],
          );
          break;
        }
      }
      const signal =
        ((sim.bike.grounded ? slope : 0) - sim.bike.chassis.getAngle()) * 4 -
        sim.bike.chassis.getAngularVelocity();
      const careful =
        (level.id === "rust-and-dust" && x > 206 && x < 228) ||
        (level.id === "devils-backbone" && x > 166 && x < 188);
      input = {
        throttle: !careful || sim.bike.speed < 8,
        brake: careful && sim.bike.speed > 9,
        lean: Math.abs(signal) > 0.14 ? Math.sign(signal) : 0,
      };
    }
    sim.step(input);
    for (const event of sim.events.splice(0)) seen.add(event.type);
    minSpring = Math.min(minSpring, sim.bike.rearJoint.getJointTranslation());
    maxSpring = Math.max(maxSpring, sim.bike.rearJoint.getJointTranslation());
  }
  assert.equal(
    sim.state,
    "complete",
    `${level.name} must be finishable: ${sim.cause} at x=${sim.bike.position.x.toFixed(1)}`,
  );
  assert(
    sim.fuel > 0 && sim.collected.size > 0,
    "a complete run must collect usable fuel",
  );
  assert(
    seen.has("land") && seen.has("checkpoint") && seen.has("complete"),
    "jumps, checkpoints, and finish must emit feedback",
  );
  assert(
    maxSpring - minSpring > 0.15 && maxSpring < 1,
    "suspension must travel without destabilizing",
  );
  if (level.crates.length)
    assert(seen.has("break"), "barriers must actually break");
  finite(sim);
  results.push(
    `${level.name}: ${sim.elapsed.toFixed(2)}s, ${sim.collected.size}/${level.fuel.length} fuel cans, ${sim.stars} stars`,
  );

  const checkpoint = sim.checkpoint!;
  sim.fail("test"); // A completed run cannot transition to a failure.
  assert.equal(sim.state, "complete");
  const retry = sim.restart(true);
  assert.equal(retry.state, "riding");
  assert.equal(retry.bike.position.x, level.checkpoints[checkpoint.index][0]);
  assert.equal(retry.elapsed, sim.elapsed);
  assert.deepEqual([...retry.collected], checkpoint.collected);
  run(retry, 0.9);
  assert.equal(retry.state, "riding", "checkpoint respawns must be safe");
  assert(
    retry.fuel > 0 && retry.bike.riderJoint,
    "checkpoint restores fuel and the attached rider",
  );
  const fresh = sim.restart(false);
  assert.equal(fresh.elapsed, 0);
  assert.equal(fresh.fuel, 100);
  assert.equal(fresh.collected.size, 0);
  assert.equal(fresh.checkpoint, null);
  assert.equal(fresh.crashes, 0);
}

const empty = new Simulation({ ...flat, start: [6, 20], fuel: [[6, 21.5]] });
empty.fuel = 0.01;
empty.step(gas);
assert.equal(
  empty.state,
  "empty",
  "fuel depletion while airborne must end the run, even next to a pickup",
);
assert.equal(empty.fuel, 0);
run(empty, 2, gas);
assert.equal(empty.state, "empty", "terminal fuel failure cannot resurrect");

const upsideDown = new Simulation(flat);
const center = upsideDown.bike.position.clone();
for (const body of [
  upsideDown.bike.chassis,
  upsideDown.bike.rear,
  upsideDown.bike.front,
  upsideDown.bike.rider,
]) {
  const p = body.getPosition();
  body.setTransform(
    Vec2(2 * center.x - p.x, center.y + 7 - (p.y - center.y)),
    Math.PI,
  );
}
run(upsideDown, 2);
assert.equal(upsideDown.state, "crashed", "an upside-down landing must crash");
assert.equal(
  upsideDown.bike.riderJoint,
  null,
  "a crash must separate the rider",
);
assert.equal(
  upsideDown.bike.limbs.length,
  4,
  "a serious crash must create ragdoll limbs",
);
finite(upsideDown);

const wall = new Simulation(flat);
wall.world
  .createBody({ position: Vec2(27, 4) })
  .createFixture(Box(0.15, 6), { userData: "terrain" });
run(wall, 4, gas);
assert.equal(wall.state, "crashed", "high-speed wall impact must fail");
assert(
  wall.bike.position.x < 28,
  "continuous collision must prevent wall tunneling",
);
finite(wall);

const machinery = new Simulation(LEVELS[1]);
const liftBody = machinery.props.find((p) => p.travel)!.body;
const liftStart = liftBody.getPosition().y;
run(machinery, 1);
assert(
  Math.abs(liftBody.getPosition().y - liftStart) > 0.5,
  "the lift must physically move",
);
assert(
  Math.abs(machinery.props.find((p) => p.kind === "hazard")!.body.getAngle()) >
    1,
  "mechanical obstacles must physically rotate",
);
const count = new Simulation(LEVELS[0]).world.getBodyCount();
let restarted = new Simulation(LEVELS[0]);
for (let i = 0; i < 12; i++) {
  run(restarted, 0.2, { ...gas, lean: i % 2 ? 1 : -1 });
  restarted.fail("Restart stress check");
  restarted = restarted.restart(false);
  assert.equal(
    restarted.world.getBodyCount(),
    count,
    "restarts must not leak bodies",
  );
  assert.equal(
    restarted.world.getJointCount(),
    3,
    "restarts must not leak joints",
  );
  finite(restarted);
}

console.log(`Physics checks passed.\n${results.join("\n")}`);
