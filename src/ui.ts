import { LEVELS, sampleTerrain } from "./levels";
import { TUNING, type Simulation } from "./physics";
import type { Save } from "./storage";

export type Screen =
  "home" | "levels" | "controls" | "ride" | "pause" | "result";
const paths: Record<string, string> = {
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  play: '<path d="m9 5 11 7-11 7Z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  restart: '<path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/>',
  sound:
    '<path d="m11 5-5 4H3v6h3l5 4Zm4 3a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="m11 5-5 4H3v6h3l5 4Zm5 4 5 6m0-6-5 6"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16m6-14v16"/>',
  fuel: '<path d="M4 21V4h10v17M2 21h14M4 11h10m0 3h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V8l-4-4m1 1v4h3"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  flag: '<path d="M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
  wrench:
    '<path d="M14 5a6 6 0 0 0-7 8l-5 5a2 2 0 0 0 4 4l5-5a6 6 0 0 0 8-7l-4 4-4-4Z"/>',
  headphones:
    '<path d="M4 15v-4a8 8 0 0 1 16 0v4M4 12H2v7h4v-7Zm16 0h2v7h-4v-7Z"/>',
};
export const icon = (name: string, cls = "") =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.arrow}</svg>`;
export const time = (seconds: number) =>
  `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;
const stars = (count: number, cls = "") =>
  `<span class="stars ${cls}" aria-label="${count} out of 3 stars">${[1, 2, 3].map((i) => `<span class="${i <= count ? "earned" : ""}">★</span>`).join("")}</span>`;
const keys = (labels: string[]) =>
  labels.map((k) => `<kbd>${k}</kbd>`).join("");
const ringMarks = (count: number, total: number) => `<span class="ring-marks" aria-label="${count} of ${total} sky rings">${Array.from({ length: total }, (_, i) => `<i class="${i < count ? "collected" : ""}" aria-hidden="true"></i>`).join("")}</span>`;

export class UI {
  private hud: Record<string, HTMLElement | null> = {};
  private lastFuel = -1;
  private toastUntil = 0;
  private introUntil = 0;
  private stuntUntil = 0;
  private lastRings = -1;

  constructor(
    public root: HTMLElement,
    public action: (action: string, value?: string) => void,
  ) {
    root.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLElement>(
        "[data-action]",
      );
      if (button && !button.hasAttribute("disabled"))
        this.action(button.dataset.action!, button.dataset.value);
    });
    root.addEventListener("input", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.id === "volume") this.action("volume", input.value);
    });
    root.addEventListener("keydown", (event) => {
      const overlay = root.querySelector<HTMLElement>('[role="dialog"]');
      if (event.key !== "Tab" || !overlay) return;
      const items = [
        ...overlay.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input, a",
        ),
      ];
      if (!items.length) return;
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items.at(-1)!.focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0].focus();
      }
    });
  }

  show(screen: Screen, sim: Simulation, save: Save) {
    const inGame = ["ride", "pause", "result"].includes(screen);
    this.root.className = inGame ? "in-game" : "in-menu";
    this.root.innerHTML = `${this.header(inGame, save, screen)}${inGame ? this.hudMarkup(sim) : ""}${screen === "home" ? this.home(save) : screen === "levels" ? this.levels(save) : screen === "controls" ? this.controls() : screen === "pause" ? this.pause(sim) : screen === "result" ? this.result(sim, save) : ""}<div id="toast" class="toast" role="status" aria-live="polite"></div>`;
    this.hud = {};
    for (const id of [
      "fuel-value",
      "fuel-fill",
      "fuel-status",
      "speed",
      "time",
      "pickups",
      "progress",
      "progress-value",
      "intro",
      "toast",
      "stunt-toast",
      "style-score",
      "combo",
      "combo-fill",
      "rings",
    ])
      this.hud[id] = document.getElementById(id);
    this.lastFuel = -1;
    this.lastRings = -1;
    if (screen !== "home" && screen !== "ride")
      this.root
        .querySelector<HTMLElement>("[autofocus]")
        ?.focus({ preventScroll: true });
    if (screen === "ride") this.update(sim);
  }

  private header(inGame: boolean, save: Save, screen: Screen) {
    return `<header class="header">
      <button class="brand" data-action="home" aria-label="Dustline home"><svg viewBox="0 0 35 32" fill="currentColor" aria-hidden="true"><path d="M2 29 18 3h9L11 29Zm14 0 11-18h7L23 29Z"/></svg><span>DUSTLINE<span class="brand-dot">®</span></span></button>
      ${inGame ? '<div class="header-tag">A LITTLE DUST. A LOT OF FREEDOM.</div>' : `<nav aria-label="Main navigation"><button class="nav-link ${screen === "home" ? "active" : ""}" data-action="home">THE RIDE</button><button class="nav-link ${screen === "levels" ? "active" : ""}" data-action="levels">TRAIL MAP</button><button class="nav-link ${screen === "controls" ? "active" : ""}" data-action="controls">HOW TO PLAY</button></nav>`}
      <div class="header-actions">
        <details class="sound-settings"><summary aria-label="Sound settings">${icon(save.muted ? "mute" : "sound")}<span id="sound-label">SOUND ${save.muted ? "OFF" : "ON"}</span></summary><div class="sound-popover"><span class="eyebrow">THE SOUND OF THE RIDE</span><label for="volume">Volume <output id="volume-value">${Math.round(save.volume * 100)}%</output></label><input id="volume" type="range" min="0" max="100" value="${Math.round(save.volume * 100)}"/><button class="text-button" data-action="mute" id="mute-button">${save.muted ? "Turn sound on" : "Mute all sounds"}</button></div></details>
        ${inGame ? `<button class="icon-button" data-action="restart" aria-label="Restart level (R)" title="Restart level · R">${icon("restart")}</button><button class="icon-button" data-action="pause" aria-label="${screen === "pause" ? "Resume" : "Pause"} (Escape)" title="Pause · Esc">${icon(screen === "pause" ? "play" : "pause")}</button>` : '<span class="edition">DESERT EDITION <span>002</span></span>'}
      </div>
    </header>`;
  }

  private home(save: Save) {
    const level = LEVELS[Math.min(save.unlocked - 1, LEVELS.length - 1)];
    return `<main class="home-screen enter">
      <section class="hero-copy"><div class="eyebrow hero-eyebrow"><span class="tiny-line"></span> TWO WHEELS. ONE WILD HORIZON.</div>
        <h1>CHASE THE<br/><span>GOLDEN</span><br/>HOUR<span class="title-dot">.</span></h1>
        <p class="hero-description">Ride the ridgelines. Find your balance.<br/>Leave nothing but a little dust.</p>
        <div class="hero-actions"><button class="button primary ride-button" data-action="play">LET’S RIDE ${icon("arrow")}</button><button class="button outline" data-action="levels">${icon("map")} TRAIL MAP</button></div>
        <div class="continue-label"><span class="live-dot"></span> NEXT UP <span class="slash">/</span><strong>${level.name}</strong><span class="difficulty-dot"></span><span>${level.difficulty}</span></div>
      </section>
      <div class="coordinates">35°18′ N &nbsp; 111°38′ W <span>THE HIGH DESERT, SOMEWHERE</span></div>
      <div class="bike-caption"><span class="tiny-line"></span><div>MEET YOUR DUST RUNNER<span>250 CC &nbsp; / &nbsp; BUILT TO WANDER</span></div></div>
      <div class="scenery-note"><span>TAKE THE LONG WAY HOME.</span><span class="scenery-arrow">↗</span></div>
      <div class="home-bottom"><div class="ride-principles">
        <div><span class="principle-number">01</span><p>FIND YOUR BALANCE<span>Real physics. Your instincts.</span></p></div>
        <div><span class="principle-number">02</span><p>MAKE EVERY DROP COUNT<span>Find fuel. Keep the adventure alive.</span></p></div>
        <div><span class="principle-number">03</span><p>EARN YOUR HORIZON<span>Three trails. A thousand ways to ride.</span></p></div>
      </div><footer><span>A SMALL GAME FOR THE WIDE OPEN.</span><span>${icon("headphones")} BEST WITH SOUND ON <i></i> KEYBOARD REQUIRED</span></footer></div>
    </main>`;
  }

  private levels(save: Save) {
    const art = (i: number) => {
      const level = LEVELS[i];
      const peak = Math.max(...level.terrain.flat().map(p => p[1]));
      const paths = level.terrain.map(points => {
        const line = sampleTerrain(points).filter((_, j, a) => j % 3 === 0 || j === a.length - 1)
          .map(([x, y]) => [x / level.finish * 400, 157 - y / peak * 53]);
        const d = line.map(([x, y], j) => `${j ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
        return `<path d="${d}L${line.at(-1)![0]},185L${line[0][0]},185Z" fill="#4d5c4d"/><path d="${d}" fill="none" stroke="#f2c788" stroke-width="2.5"/>`;
      }).join("");
      return `<svg viewBox="0 0 400 185" class="trail-art" aria-hidden="true"><circle cx="${290 - i * 40}" cy="52" r="31" fill="#f9db9e"/><path d="M0 125 40 72 95 109 160 38 201 103 278 65 335 100 400 60V185H0Z" fill="#b67d65"/><path d="M0 159 80 103 124 133 210 84 270 132 340 98 400 130V185H0Z" fill="#7e6b57"/>${paths}</svg>`;
    };
    return `<main class="map-screen enter"><div class="section-heading"><div><p class="eyebrow">GOOD THINGS HAPPEN OFF THE BEATEN PATH</p><h2>PICK YOUR <span>HORIZON.</span></h2></div><div class="map-progress"><strong>${Object.keys(save.best).length}<span> / 03</span></strong><span>TRAILS CONQUERED</span></div></div>
      <div class="level-grid">${LEVELS.map((level, i) => {
        const unlocked = i < save.unlocked,
          best = save.best[level.id];
        return `<button class="level-card ${unlocked ? "unlocked" : "locked"}" data-action="start" data-value="${i}" ${unlocked ? "" : "disabled"} aria-label="${level.name}, ${level.difficulty}${unlocked ? "" : ", locked. Complete the previous trail."}"><div class="card-art">${art(i)}<span class="card-index">0${i + 1}</span><span class="card-badge">${best ? "CONQUERED" : unlocked ? "READY TO RIDE" : `${icon("lock")} LOCKED`}</span></div><div class="card-body"><span class="eyebrow">${level.difficulty} <i>·</i> ${level.distance}</span><h3>${level.name}</h3><p>${level.description}</p><div class="card-style"><span>${best ? `${best.score.toLocaleString()} STYLE PB` : "3 SKY RINGS TO CHASE"}</span>${ringMarks(best?.rings ?? 0, level.rings.length)}</div><div class="card-bottom">${best ? `<span class="personal-best">${icon("clock")} ${time(best.time)}</span>${stars(best.stars)}` : `<span>${unlocked ? "FIND YOUR NEW FAVORITE LINE" : `COMPLETE TRAIL 0${i} TO UNLOCK`}</span>${icon(unlocked ? "arrow" : "lock")}`}</div></div></button>`;
      }).join("")}</div>
      <div class="practice-row"><div class="practice-icon">${icon("wrench")}</div><div><strong>NO PRESSURE. JUST PRACTICE.</strong><span>The Proving Grounds · a dedicated handling & jump course.</span></div><button class="button outline" data-action="practice">TAKE A TEST RIDE ${icon("arrow")}</button></div>
      <button class="back-link" data-action="home">← BACK TO THE RIDE</button>
    </main>`;
  }

  private controls() {
    return `<main class="controls-screen enter"><p class="eyebrow">A LITTLE KNOW-HOW GOES A LONG WAY</p><h2>GET A <span>GRIP.</span></h2><p class="section-description">Your wheels do the work. Your balance makes the difference.</p>
      <div class="controls-grid"><section class="control-card"><div class="control-keys">${keys(["W", "↑"])}</div><h3>GIVE IT SOME GAS.</h3><p>Power the rear wheel. Keep your speed before a gap, and watch your fuel.</p></section><section class="control-card"><div class="control-keys">${keys(["S", "↓"])}</div><h3>EASY DOES IT.</h3><p>Brake both wheels. Keep holding once you stop to roll in reverse.</p></section><section class="control-card"><div class="control-keys">${keys(["A", "←"])}<span>/</span>${keys(["D", "→"])}</div><h3>FIND YOUR BALANCE.</h3><p>A leans back. D leans forward. Tap in the air to line up your wheels with the landing.</p></section></div>
      <div class="riding-tip"><span>PRO TIP</span><p>Gas + lean back = a wheelie. Small taps beat holding lean. Land on your wheels, keep your head clear, and grab the glowing fuel cans.</p></div>
      <div class="stunt-tip">${ringMarks(1, 1)}<p><strong>CHASE THE SKY RINGS.</strong> Turquoise rings give 200 points + 8% fuel. Land jumps, flips, and wheelies to bank style points. Link clean landings within 4 seconds for up to a <strong>×4 flow combo.</strong></p></div>
      <div class="shortcut-row"><span>${keys(["R"])} RESTART TRAIL</span><span>${keys(["SPACE"])} RETRY / CHECKPOINT</span><span>${keys(["ESC"])} PAUSE</span></div>
      <div class="controls-actions"><button class="button primary" data-action="play" autofocus>GOT IT. LET’S RIDE ${icon("arrow")}</button><button class="button outline" data-action="practice">TRY THE PROVING GROUNDS</button></div>
    </main>`;
  }

  private hudMarkup(sim: Simulation) {
    const index = LEVELS.indexOf(sim.level);
    return `<div class="hud"><section class="fuel-hud" aria-label="Fuel"><div class="hud-label">${icon("fuel")} FUEL RESERVE <strong id="fuel-value">100<span>%</span></strong></div><div class="fuel-track" role="meter" aria-label="Fuel remaining" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" id="fuel-status"><div id="fuel-fill"></div></div><div class="fuel-caption"><span>MAKE EVERY DROP COUNT</span><span id="pickups">0 / ${sim.level.fuel.length}</span></div></section>
      <section class="course-hud"><div class="course-name"><span>${index >= 0 ? `0${index + 1}` : "PG"}</span>${sim.level.name}<span id="progress-value">0%</span></div><div class="course-progress"><div id="progress"></div>${sim.level.checkpoints.map(([x]) => `<i style="left:${((x - sim.level.start[0]) / (sim.level.finish - sim.level.start[0])) * 100}%"></i>`).join("")}${icon("flag")}</div></section>
      <section class="time-hud"><div class="hud-label">${icon("clock")} RIDE TIME</div><span id="time">00:00.00</span></section>
    </div><div id="intro" class="ride-intro"><span class="eyebrow">${sim.level.subtitle.toUpperCase()}</span><strong>${sim.level.name}</strong><span>W to ride &nbsp; · &nbsp; A / D to find your balance</span></div>
    <div class="ride-bottom"><div class="ride-controls"><span>${keys(["W"])} THROTTLE</span><span>${keys(["S"])} BRAKE</span><span>${keys(["A", "D"])} BALANCE</span><span>${keys(["R"])} RESTART</span></div><div class="speed-hud"><span class="speed-number" id="speed">0</span><div>KM/H<span>DUST RUNNER / 250</span></div></div></div>
    <section class="style-hud" aria-label="Style score"><span class="style-label">MAKE IT A RIDE TO REMEMBER</span><div class="style-main"><strong id="style-score">0</strong><span id="combo">LAND YOUR TRICKS</span></div><div class="style-meta"><span id="rings">${ringMarks(0, sim.level.rings.length)}</span><span class="combo-track"><i id="combo-fill"></i></span></div></section><div id="stunt-toast" class="stunt-toast" role="status" aria-live="polite"></div>
    <div class="touch-controls" aria-label="Touch driving controls"><div><button data-control="KeyA" aria-label="Lean back">↶</button><button data-control="KeyD" aria-label="Lean forward">↷</button></div><div><button data-control="KeyS" aria-label="Brake">${icon("pause")}</button><button data-control="KeyW" aria-label="Accelerate">${icon("arrow")}</button></div></div>`;
  }

  private pause(sim: Simulation) {
    return `<div class="modal-backdrop"><section class="modal enter" role="dialog" aria-modal="true" aria-labelledby="pause-title"><span class="eyebrow">THE HORIZON CAN WAIT</span><h2 id="pause-title">TAKE A <span>BREATHER.</span></h2><p>${sim.level.name} <span class="slash">/</span> ${Math.round(sim.progress * 100)}% of the way there</p><div class="modal-actions"><button class="button primary" data-action="resume" autofocus>BACK IN THE SADDLE ${icon("play")}</button><button class="button outline" data-action="restart">RESTART TRAIL ${icon("restart")}</button><button class="text-button" data-action="home">RETURN TO MENU</button></div><span class="modal-footnote">${keys(["ESC"])} TO RESUME</span></section></div>`;
  }

  private result(sim: Simulation, save: Save) {
    const complete = sim.state === "complete",
      index = LEVELS.indexOf(sim.level);
    const best = save.best[sim.level.id];
    return `<div class="modal-backdrop"><section class="modal result-modal enter" role="dialog" aria-modal="true" aria-labelledby="result-title"><span class="eyebrow">${complete ? "A LITTLE DUST. A WELL-EARNED HORIZON." : sim.state === "empty" ? "THE TANK IS EMPTY. THE SPIRIT ISN’T." : "EVERY GOOD RIDE HAS A FEW FALLS."}</span><h2 id="result-title">${complete ? "TRAIL <span>CONQUERED.</span>" : sim.state === "empty" ? "LAST <span>DROP.</span>" : "DUST <span>YOURSELF OFF.</span>"}</h2><p>${complete ? sim.level.name + " · See? You had it in you." : sim.cause}</p>
      ${complete ? `${stars(sim.stars, "result-stars")}<div class="result-style"><div><span>STYLE POINTS</span><strong>${sim.score.toLocaleString()}</strong></div><div>${ringMarks(sim.rings.size, sim.level.rings.length)}<span>${sim.rings.size}/${sim.level.rings.length} SKY RINGS · ×${sim.bestCombo} BEST FLOW</span></div></div><div class="result-stats"><div><span>RIDE TIME</span><strong>${time(sim.elapsed)}</strong></div><div><span>FUEL LEFT</span><strong>${Math.round(sim.fuel)}<small>%</small></strong></div><div><span>TOP SPEED</span><strong>${Math.round(sim.topSpeed)}<small>km/h</small></strong></div></div><div class="minor-stats"><span>${sim.collected.size}/${sim.level.fuel.length} FUEL CANS</span><span>${sim.crashes} CRASHES</span><span>${sim.bestJump.toFixed(1)}s BEST AIR</span></div><p class="rating-note">${sim.stars === 3 ? "A clean ride. A full heart. Three stars." : `For 3 stars: under ${sim.level.par}s, no crashes, 20% fuel left.`}${best ? ` <span>Best: ${time(best.time)} · Style record: ${best.score.toLocaleString()}</span>` : ""}</p>` : `<div class="retry-note">${sim.checkpoint ? `${icon("flag")} Checkpoint saved. You’re closer than you think.` : "Small adjustments. Big difference. Take another run."}</div>`}
      <div class="modal-actions"><button class="button primary" data-action="${complete ? (index >= 0 && index < LEVELS.length - 1 ? "next" : "levels") : "retry"}" autofocus>${complete ? (index >= 0 && index < LEVELS.length - 1 ? "THE NEXT HORIZON" : "BACK TO THE TRAILS") : sim.checkpoint ? "FROM THE CHECKPOINT" : "ONE MORE RIDE"} ${icon(complete ? "arrow" : "restart")}</button>${complete ? '<button class="button outline" data-action="restart">RIDE IT AGAIN</button>' : ""}<button class="text-button" data-action="home">RETURN TO MENU</button></div>${complete ? "" : `<span class="modal-footnote">${keys(["SPACE"])} TO RETRY &nbsp; ${keys(["R"])} FOR A FRESH START</span>`}</section></div>`;
  }

  beginRide() {
    this.introUntil = performance.now() + 4700;
  }
  toast(text: string) {
    const el = this.hud.toast;
    if (el) {
      el.textContent = text;
      el.classList.add("visible");
      this.toastUntil = performance.now() + 2200;
    }
  }

  stunt(text: string, points: number, combo: number) {
    const el = this.hud["stunt-toast"];
    if (!el) return;
    el.innerHTML = `<span>${text}</span><strong>+${points.toLocaleString()}${combo > 1 ? `<small>FLOW ×${combo}</small>` : ""}</strong>`;
    el.classList.add("visible");
    this.stuntUntil = performance.now() + 1500;
  }

  update(sim: Simulation) {
    if (!this.hud.speed) return;
    this.hud.speed.textContent = Math.round(
      Math.abs(sim.bike.speed) * 3.6,
    ).toString();
    this.hud.time!.textContent = time(sim.elapsed);
    this.hud.pickups!.textContent = `${sim.collected.size} / ${sim.level.fuel.length} CANS`;
    this.hud.progress!.style.width = `${sim.progress * 100}%`;
    this.hud["progress-value"]!.textContent =
      `${Math.round(sim.progress * 100)}%`;
    this.hud["style-score"]!.textContent = sim.score.toLocaleString();
    this.hud.combo!.textContent = sim.combo ? `FLOW ×${sim.combo}` : "LAND YOUR TRICKS";
    this.hud["combo-fill"]!.style.width = `${sim.comboLeft / TUNING.comboSeconds * 100}%`;
    if (sim.rings.size !== this.lastRings) {
      this.hud.rings!.innerHTML = ringMarks(sim.rings.size, sim.level.rings.length);
      this.lastRings = sim.rings.size;
    }
    const fuel = Math.ceil(sim.fuel);
    if (fuel !== this.lastFuel) {
      this.hud["fuel-value"]!.innerHTML = `${fuel}<span>%</span>`;
      this.hud["fuel-fill"]!.style.width = `${sim.fuel}%`;
      this.hud["fuel-status"]!.setAttribute("aria-valuenow", `${fuel}`);
      this.hud["fuel-status"]!.parentElement!.classList.toggle(
        "low-fuel",
        fuel < 25,
      );
      this.lastFuel = fuel;
    }
    this.hud.intro!.classList.toggle(
      "visible",
      performance.now() < this.introUntil && sim.state === "riding",
    );
    if (performance.now() > this.toastUntil)
      this.hud.toast?.classList.remove("visible");
    if (performance.now() > this.stuntUntil) this.hud["stunt-toast"]?.classList.remove("visible");
  }

  updateSound(save: Save) {
    const label = document.getElementById("sound-label"),
      button = document.getElementById("mute-button");
    if (label) {
      label.textContent = `SOUND ${save.muted ? "OFF" : "ON"}`;
      label.previousElementSibling!.outerHTML = icon(
        save.muted ? "mute" : "sound",
      );
    }
    if (button)
      button.textContent = save.muted ? "Turn sound on" : "Mute all sounds";
    const output = document.getElementById("volume-value");
    if (output) output.textContent = `${Math.round(save.volume * 100)}%`;
  }
}
