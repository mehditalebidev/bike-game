import "./style.css";
import { LEVELS, TEST_LEVEL, type Level } from "./levels";
import { Simulation, TUNING, type Controls } from "./physics";
import { Renderer } from "./render";
import { Audio } from "./audio";
import { UI, type Screen } from "./ui";
import { loadSave, storeSave } from "./storage";

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
const renderer = new Renderer(canvas);
const audio = new Audio();
const save = loadSave();
audio.settings(save.volume, save.muted);
const keys = new Set<string>();
let sim = new Simulation(LEVELS[0]);
// Settle the display bike on its suspension before drawing the title scene.
for (let i = 0; i < 120; i++) sim.step();
let screen: Screen = "home";
let accumulator = 0;
let lastTime = performance.now();
let resultShown = false;
let lowFuelNotified = false;
const ui = new UI(document.getElementById("ui")!, action);
ui.show(screen, sim, save);

function show(next: Screen) {
  screen = next;
  keys.clear();
  accumulator = 0;
  ui.show(next, sim, save);
  if (next === "ride") canvas.focus({ preventScroll: true });
}

function start(level: Level) {
  sim = new Simulation(level);
  renderer.reset(sim);
  resultShown = false;
  lowFuelNotified = false;
  audio.unlock();
  ui.beginRide();
  show("ride");
}

function retry(checkpoint: boolean) {
  sim = sim.restart(checkpoint);
  renderer.reset(sim);
  resultShown = false;
  lowFuelNotified = false;
  show("ride");
}

function action(name: string, value?: string) {
  if (name !== "volume") audio.unlock();
  switch (name) {
    case "home":
      sim = new Simulation(LEVELS[0]);
      for (let i = 0; i < 120; i++) sim.step();
      show("home");
      break;
    case "play":
      start(LEVELS[Math.min(save.unlocked - 1, LEVELS.length - 1)]);
      break;
    case "start": {
      const index = Number(value);
      if (
        Number.isInteger(index) &&
        index >= 0 &&
        index < save.unlocked &&
        LEVELS[index]
      )
        start(LEVELS[index]);
      break;
    }
    case "practice":
      start(TEST_LEVEL);
      break;
    case "levels":
      show("levels");
      break;
    case "controls":
      show("controls");
      break;
    case "pause":
      if (screen === "ride" && sim.state === "riding") show("pause");
      else if (screen === "pause") show("ride");
      break;
    case "resume":
      if (screen === "pause") show("ride");
      break;
    case "restart":
      if (["ride", "pause", "result"].includes(screen)) retry(false);
      break;
    case "retry":
      if (sim.state === "crashed" || sim.state === "empty") retry(true);
      break;
    case "next": {
      const next = LEVELS[LEVELS.indexOf(sim.level) + 1];
      if (next && sim.state === "complete") start(next);
      break;
    }
    case "mute":
      save.muted = !save.muted;
      audio.settings(save.volume, save.muted);
      storeSave(save);
      ui.updateSound(save);
      break;
    case "volume":
      save.volume = Math.max(0, Math.min(1, Number(value) / 100));
      audio.settings(save.volume, save.muted);
      storeSave(save);
      ui.updateSound(save);
      break;
  }
}

const gameKeys = [
  "KeyW",
  "ArrowUp",
  "KeyS",
  "ArrowDown",
  "KeyA",
  "ArrowLeft",
  "KeyD",
  "ArrowRight",
  "Space",
  "KeyR",
  "Escape",
];
window.addEventListener("keydown", (event) => {
  if (
    (event.target as HTMLElement).matches("input, textarea, select") &&
    event.code !== "Escape"
  )
    return;
  if (
    (event.target as HTMLElement).closest("button") &&
    (event.code === "Space" || event.code === "Enter")
  )
    return;
  if (
    gameKeys.includes(event.code) &&
    (screen === "ride" || screen === "pause" || screen === "result")
  )
    event.preventDefault();
  if (event.repeat) return;
  if (event.code === "Escape") {
    if (screen === "controls" || screen === "levels") action("home");
    else action("pause");
  } else if (event.code === "KeyR") action("restart");
  else if (
    event.code === "Space" &&
    (sim.state === "crashed" || sim.state === "empty") &&
    sim.stateTime > 0.25
  )
    action("retry");
  else if (screen === "ride" && gameKeys.includes(event.code)) {
    keys.add(event.code);
    audio.unlock();
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
function pauseOnBlur() {
  keys.clear();
  if (screen === "ride" && sim.state === "riding") show("pause");
}
window.addEventListener("blur", pauseOnBlur);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseOnBlur();
  lastTime = performance.now();
});
window.addEventListener("resize", () => renderer.resize());
document.addEventListener("pointerdown", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-control]",
  );
  if (button && screen === "ride") {
    event.preventDefault();
    keys.add(button.dataset.control!);
    button.setPointerCapture(event.pointerId);
    audio.unlock();
  }
});
for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
  document.addEventListener(event, (e) => {
    const button = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-control]",
    );
    if (button) keys.delete(button.dataset.control!);
  });

function frame(now: number) {
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  const input: Controls = {
    throttle: keys.has("KeyW") || keys.has("ArrowUp"),
    brake: keys.has("KeyS") || keys.has("ArrowDown"),
    lean:
      Number(keys.has("KeyA") || keys.has("ArrowLeft")) -
      Number(keys.has("KeyD") || keys.has("ArrowRight")),
  };
  if (screen === "ride") {
    accumulator += dt;
    while (accumulator >= TUNING.step) {
      sim.step(input);
      accumulator -= TUNING.step;
      for (const event of sim.events.splice(0)) {
        renderer.event(event);
        audio.event(event);
        if (event.type === "fuel")
          ui.toast("+25 FUEL  /  KEEP THE GOOD TIMES ROLLING");
        if (event.type === "checkpoint")
          ui.toast("CHECKPOINT  /  A LITTLE CLOSER TO THE HORIZON");
        if (event.type === "ring") ui.stunt("SKY RING · +8% FUEL", event.points!, 0);
        if (event.type === "stunt") ui.stunt(event.text!, event.points!, event.combo!);
        if (event.type === "complete") {
          const index = LEVELS.indexOf(sim.level);
          if (index >= 0) {
            save.unlocked = Math.max(
              save.unlocked,
              Math.min(LEVELS.length, index + 2),
            );
            const old = save.best[sim.level.id];
            save.best[sim.level.id] = {
              time: Math.min(old?.time ?? Infinity, sim.elapsed),
              stars: Math.max(old?.stars ?? 0, sim.stars),
              score: Math.max(old?.score ?? 0, sim.score),
              rings: Math.max(old?.rings ?? 0, sim.rings.size),
            };
            storeSave(save);
          }
        }
      }
    }
    if (sim.fuel < 25 && !lowFuelNotified) {
      ui.toast("RUNNING LOW  /  LOOK FOR THE AMBER FUEL CANS");
      lowFuelNotified = true;
    }
    if (
      sim.state !== "riding" &&
      sim.stateTime > (sim.state === "complete" ? 0.7 : 1.1) &&
      !resultShown
    ) {
      resultShown = true;
      show("result");
    }
  }
  const menu = ["home", "levels", "controls"].includes(screen);
  renderer.draw(
    sim,
    menu,
    screen === "pause" || screen === "result" ? 0 : dt,
    input.throttle,
  );
  if (!menu) ui.update(sim);
  audio.update(
    sim.bike,
    screen === "ride" && sim.state === "riding",
    input.throttle,
    input.brake,
    sim.state === "empty",
  );
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Read-only diagnostics for the physics lab and browser smoke checks; no production cheats.
if (import.meta.env.DEV)
  Object.defineProperty(window, "dustline", {
    value: {
      get snapshot() {
        return {
          screen,
          state: sim.state,
          level: sim.level.id,
          position: { x: sim.bike.position.x, y: sim.bike.position.y },
          speed: sim.bike.speed,
          angle: sim.bike.chassis.getAngle(),
          angularVelocity: sim.bike.chassis.getAngularVelocity(),
          grounded: sim.bike.grounded,
          fuel: sim.fuel,
          elapsed: sim.elapsed,
          collected: sim.collected.size,
          rings: sim.rings.size,
          score: sim.score,
          combo: sim.combo,
          stunts: sim.stunts,
          checkpoint: sim.checkpoint?.index,
          bodies: sim.world.getBodyCount(),
          suspension: [
            sim.bike.rearJoint.getJointTranslation(),
            sim.bike.frontJoint.getJointTranslation(),
          ],
          cause: sim.cause,
        };
      },
    },
  });
