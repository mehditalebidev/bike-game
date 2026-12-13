import { Vec2, type Body } from "planck";
import { type Point } from "./levels";
import { TUNING, type Simulation, type Bike, type RideEvent } from "./physics";

const C = {
  ink: "#20383b",
  dark: "#183034",
  orange: "#de7848",
  cream: "#f7deb0",
  gold: "#efb969",
  teal: "#568b83",
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  radius: number;
  color: string;
  spark?: boolean;
};

export class Renderer {
  ctx: CanvasRenderingContext2D;
  width = 0;
  height = 0;
  scale = 50;
  camera = { x: 6, y: 2 };
  particles: Particle[] = [];
  shake = 0;
  time = 0;
  private dpr = 1;
  private dust = 0;

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    const texture = document.createElement("canvas");
    texture.width = texture.height = 180;
    const ctx = texture.getContext("2d")!;
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = i % 2 ? "rgba(40,30,20,.045)" : "rgba(255,247,216,.07)";
      ctx.fillRect(noise(i) * 180, noise(i + 4000) * 180, 1, 1);
    }
    // Keep the paper grain on a cached CSS layer, out of the per-frame raster work.
    canvas.parentElement!.style.setProperty("--grain", `url(${texture.toDataURL()})`);
    this.resize();
  }

  resize() {
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.scale = clamp(Math.min(this.height / 13.6, this.width / 23), 22, 67);
  }

  reset(sim: Simulation) {
    this.camera.x = sim.bike.position.x + 1.6;
    this.camera.y = sim.bike.position.y + 0.7;
    this.particles = [];
    this.shake = 0;
  }

  event(event: RideEvent) {
    const fuel = event.type === "fuel" || event.type === "ring";
    const count = fuel
      ? 26
      : event.type === "crash"
        ? 35
        : event.type === "land"
          ? 17
          : event.type === "break"
            ? 16
            : 0;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2,
        speed = fuel ? 1.7 + Math.random() * 3 : Math.random() * 4;
      const life = 0.4 + Math.random() * 0.65;
      this.particles.push({
        x: event.x,
        y: event.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 1.3,
        life,
        max: life,
        radius: fuel ? 0.045 : 0.06 + Math.random() * 0.16,
        color: event.type === "ring" ? "#a5e7c5" : fuel
          ? "#ffe3a0"
          : event.type === "crash"
            ? "#d4a673"
            : "#d5b082",
        spark: fuel,
      });
    }
    if (event.type === "land")
      this.shake = Math.min(4, (event.strength || 0.5) * 2.5);
    if (event.type === "crash") this.shake = 9;
  }

  draw(sim: Simulation, menu: boolean, dt: number, throttle: boolean) {
    this.time += dt;
    const c = this.ctx,
      w = this.width,
      h = this.height;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.background(menu ? this.time * 0.08 : this.camera.x, menu);
    if (menu) {
      this.menuScene(sim);
    } else {
      const p = sim.bike.position;
      const ease = 1 - Math.exp(-dt * 4.5);
      this.camera.x +=
        (p.x + clamp(sim.bike.speed * 0.38, -2.8, 6.5) + 0.6 - this.camera.x) *
        ease;
      this.camera.y += (p.y + 0.7 - this.camera.y) * (1 - Math.exp(-dt * 3.2));
      this.camera.y = Math.max(-1, this.camera.y);
      this.shake *= Math.exp(-dt * 11);
      c.save();
      c.translate(
        w * 0.4 + Math.sin(this.time * 88) * this.shake,
        h * 0.64 + Math.cos(this.time * 71) * this.shake * 0.6,
      );
      c.scale(this.scale, -this.scale);
      c.translate(-this.camera.x, -this.camera.y);
      for (const line of sim.terrain) this.drawTerrain(line);
      this.drawCourse(sim);
      this.drawProps(sim);
      this.drawPickups(sim);
      this.drawRings(sim);
      this.drawBike(sim.bike);
      if (
        throttle &&
        sim.bike.grounded &&
        sim.state === "riding" &&
        Math.abs(sim.bike.speed) > 1.5
      ) {
        this.dust += dt * 40;
        while (this.dust >= 1) {
          this.dust--;
          const wheel = sim.bike.rear.getPosition();
          const life = 0.35 + Math.random() * 0.5;
          this.particles.push({
            x: wheel.x - 0.28,
            y: wheel.y - 0.34,
            vx: -sim.bike.speed * 0.13 - Math.random() * 1.5,
            vy: 0.5 + Math.random(),
            life,
            max: life,
            radius: 0.05 + Math.random() * 0.1,
            color: "#e3bc8c",
          });
        }
      }
      if (sim.state === "empty" && sim.stateTime < 0.75 && dt > 0) {
        this.particles.push({
          x: p.x - 0.5,
          y: p.y + 0.1,
          vx: -0.8,
          vy: 0.7,
          life: 0.6,
          max: 0.6,
          radius: 0.08,
          color: "#4f554c",
        });
      }
      this.drawParticles(dt);
      c.restore();
      if (Math.abs(sim.bike.speed) > 12 && sim.state === "riding") {
        c.save();
        c.globalAlpha = Math.min(0.22, (Math.abs(sim.bike.speed) - 12) * 0.025);
        for (let i = 0; i < 8; i++) {
          const x = (((noise(i + 10) * w - this.time * 470) % w) + w) % w;
          const y = h * (0.25 + noise(i + 80) * 0.5);
          this.line(
            [
              [x, y],
              [x + 22 + noise(i) * 42, y],
            ],
            "#ffe8bb",
            1,
          );
        }
        c.restore();
      }
      if (sim.state === "empty") {
        const opacity = Math.min(0.34, sim.stateTime * 0.16);
        c.fillStyle = `rgba(29,38,38,${opacity})`;
        c.fillRect(0, 0, w, h);
      }
      const vignette = c.createLinearGradient(0, 0, 0, h);
      vignette.addColorStop(0, "#26393a20");
      vignette.addColorStop(0.22, "#26393a00");
      vignette.addColorStop(0.75, "#26393a00");
      vignette.addColorStop(1, "#142d3470");
      c.fillStyle = vignette;
      c.fillRect(0, 0, w, h);
    }
  }

  private path(
    points: Point[],
    fill?: string,
    stroke?: string,
    width = 0.04,
    close = true,
  ) {
    const c = this.ctx;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (close) c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.lineJoin = "round";
      c.stroke();
    }
  }

  private line(points: Point[], color: string, width: number) {
    this.path(points, undefined, color, width, false);
  }
  private circle(
    x: number,
    y: number,
    r: number,
    fill: string,
    stroke?: string,
    width = 0.03,
  ) {
    const c = this.ctx;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }
  private text(
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign = "center",
  ) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(1, -1);
    c.fillStyle = color;
    c.font = `600 ${size}px "Barlow", sans-serif`;
    c.textAlign = align;
    c.fillText(text, 0, 0);
    c.restore();
  }
  private atBody(body: Body, fn: () => void) {
    const c = this.ctx,
      p = body.getPosition();
    c.save();
    c.translate(p.x, p.y);
    c.rotate(body.getAngle());
    fn();
    c.restore();
  }

  private background(offset: number, menu: boolean) {
    const c = this.ctx,
      w = this.width,
      h = this.height;
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#ecd6b5");
    sky.addColorStop(0.42, "#eac39c");
    sky.addColorStop(0.78, "#e1a480");
    sky.addColorStop(1, "#d79774");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const sx = w * 0.742 - Math.sin(offset * 0.002) * 25,
      sy = h * 0.285;
    const glow = c.createRadialGradient(sx, sy, h * 0.07, sx, sy, h * 0.33);
    glow.addColorStop(0, "#ffe5b880");
    glow.addColorStop(1, "#ffe5b800");
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
    this.circle(sx, sy, h * 0.111, "#fce3ac");
    c.globalAlpha = 0.3;
    for (let i = 0; i < 7; i++) {
      const x = noise(i + 50) * w,
        y = h * (0.12 + noise(i + 22) * 0.22);
      c.fillStyle = "#f8e6c8";
      c.beginPath();
      c.ellipse(
        x - offset * 0.1,
        y,
        35 + noise(i) * 100,
        1.2 + noise(i + 1) * 2,
        0,
        0,
        Math.PI * 2,
      );
      c.fill();
    }
    c.globalAlpha = 1;
    const layers = [
      {
        color: "#cf967c",
        base: 0.59,
        height: 0.22,
        speed: 0.1,
        seed: 3,
        step: 78,
      },
      {
        color: "#bb826d",
        base: 0.67,
        height: 0.24,
        speed: 0.22,
        seed: 13,
        step: 91,
      },
      {
        color: "#a26e60",
        base: 0.77,
        height: 0.25,
        speed: 0.38,
        seed: 71,
        step: 105,
      },
      {
        color: "#7c665a",
        base: 0.84,
        height: 0.19,
        speed: 0.65,
        seed: 105,
        step: 119,
      },
    ];
    for (const layer of layers) {
      const shift = offset * layer.speed * 7;
      const start = Math.floor(shift / layer.step) - 1;
      const pts: Point[] = [[-200, h + 10]];
      for (let i = start; i < start + w / layer.step + 4; i++) {
        const x = i * layer.step - shift;
        const y = h * layer.base - noise(i + layer.seed) * h * layer.height;
        pts.push(
          [x, y],
          [x + layer.step * 0.24, y - noise(i + 9) * h * 0.025],
          [x + layer.step * 0.45, y + h * 0.022],
        );
      }
      pts.push([w + 200, h + 10]);
      this.path(pts, layer.color);
      // Sun-facing rock planes give each ridge a hand-cut, illustrated silhouette.
      c.save();
      c.clip();
      c.globalAlpha = 0.13;
      for (let i = start; i < start + w / layer.step + 3; i++) {
        const x = i * layer.step - shift,
          y = h * layer.base - noise(i + layer.seed) * h * layer.height;
        this.path(
          [
            [x + layer.step * 0.24, y],
            [x + layer.step * 0.95, h],
            [x - 10, h],
            [x + layer.step * 0.43, y + h * 0.08],
          ],
          "#f4c693",
        );
      }
      c.restore();
    }
    // A distant water tower, utility poles, and circling birds, all below the UI.
    c.save();
    c.globalAlpha = 0.45;
    const tx = (((w * 0.88 - offset * 1.3) % (w + 260)) + w + 260) % (w + 260);
    c.fillStyle = "#716255";
    c.fillRect(tx, h * 0.572, 25, 27);
    this.path(
      [
        [tx - 4, h * 0.573],
        [tx + 12, h * 0.56],
        [tx + 29, h * 0.573],
      ],
      "#716255",
    );
    this.line(
      [
        [tx + 3, h * 0.59],
        [tx, h * 0.672],
      ],
      "#716255",
      2,
    );
    this.line(
      [
        [tx + 22, h * 0.59],
        [tx + 25, h * 0.672],
      ],
      "#716255",
      2,
    );
    this.line(
      [
        [tx + 1, h * 0.64],
        [tx + 23, h * 0.605],
      ],
      "#716255",
      1,
    );
    c.restore();
    for (let i = 0; i < 5; i++) {
      const x = w * (0.5 + i * 0.028) + Math.sin(this.time * 0.16 + i) * 8,
        y = h * (0.29 + noise(i + 9) * 0.07);
      const wing = 2 + Math.sin(this.time * 2.4 + i) * 1.1;
      this.line(
        [
          [x - 4, y - wing],
          [x, y],
          [x + 4, y - wing],
        ],
        "#887564",
        1.1,
      );
    }
    if (menu) {
      const mist = c.createLinearGradient(0, 0, w * 0.62, 0);
      mist.addColorStop(0, "#efdabdb0");
      mist.addColorStop(1, "#efdabd00");
      c.fillStyle = mist;
      c.fillRect(0, 0, w, h);
    }
  }

  private menuScene(sim: Simulation) {
    const c = this.ctx,
      w = this.width,
      h = this.height;
    const narrow = w < 600;
    const ridge: Point[] = narrow
      ? [
          [-20, h * 0.86],
          [w * 0.2, h * 0.83],
          [w * 0.35, h * 0.86],
          [w * 0.5, h * 0.795],
          [w * 1.05, h * 0.795],
        ]
      : [
          [-20, h * 0.86],
          [w * 0.12, h * 0.79],
          [w * 0.27, h * 0.83],
          [w * 0.42, h * 0.77],
          [w * 0.55, h * 0.8],
          [w * 0.65, h * 0.758],
          [w * 0.79, h * 0.758],
          [w * 0.87, h * 0.79],
          [w * 1.05, h * 0.69],
        ];
    this.path([...ridge, [w + 20, h + 10], [-20, h + 10]], "#906f56");
    c.save();
    c.clip();
    for (let i = 0; i < 5; i++)
      this.line(
        ridge.map(([x, y]) => [
          x,
          y + 21 + i * 31 + Math.sin(x * 0.01 + i) * 7,
        ]),
        ["#b38a61", "#816852", "#a17a57", "#775e4d", "#a27b55"][i],
        8 + i * 3,
      );
    c.restore();
    this.line(ridge, "#e9c28b", 7);
    this.line(
      ridge.map(([x, y]) => [x, y + 5]),
      "#775e4d",
      2,
    );
    const scale = clamp(Math.min(h * 0.117, w * 0.16), 48, 112),
      bx = w * (narrow ? 0.73 : w < 800 ? 0.77 : 0.724),
      tireBase =
        Math.min(
          sim.bike.rear.getPosition().y,
          sim.bike.front.getPosition().y,
        ) - TUNING.wheelRadius,
      by = h * (narrow ? 0.795 : 0.758) + tireBase * scale;
    c.save();
    c.translate(bx - sim.bike.position.x * scale, by);
    c.scale(scale, -scale);
    this.drawBike(sim.bike);
    c.restore();
    if (!narrow) {
      c.save();
      c.translate(w * 0.887, h * 0.756);
      c.scale(scale * 0.75, -scale * 0.75);
      this.line(
        [
          [0, 0],
          [0, 2.4],
        ],
        "#605746",
        0.085,
      );
      this.path(
        [
          [-0.1, 2.27],
          [0.82, 2.27],
          [1.02, 2.02],
          [0.82, 1.77],
          [-0.1, 1.77],
        ],
        C.ink,
      );
      this.text("EAST", 0.42, 1.94, 0.22, C.cream);
      this.circle(0.04, 2.08, 0.03, C.gold);
      c.restore();
    }
    // Foreground silhouettes frame the composition.
    c.save();
    c.translate(w * 0.97, h * 0.935);
    c.scale(h * 0.09, -h * 0.09);
    this.cactus(0, 0, narrow ? 0.65 : 1.8, "#354845");
    c.restore();
    c.save();
    c.translate(w * 0.51, h * 0.91);
    c.scale(24, -24);
    this.shrub(0, 0, "#435147");
    c.restore();
    const fade = c.createLinearGradient(0, h * 0.76, 0, h);
    fade.addColorStop(0, "#1e353500");
    fade.addColorStop(0.95, "#192f34");
    c.fillStyle = fade;
    c.fillRect(0, h * 0.76, w, h * 0.24);
  }

  private drawTerrain(line: Point[]) {
    const c = this.ctx;
    const left = this.camera.x - this.width / this.scale,
      right = this.camera.x + this.width / this.scale;
    if (line[line.length - 1][0] < left || line[0][0] > right) return;
    const visible = line.filter(([x]) => x > left - 1 && x < right + 1);
    if (!visible.length) return;
    const bottom = Math.min(-22, this.camera.y - 18);
    const fill = c.createLinearGradient(0, 6, 0, -15);
    fill.addColorStop(0, "#bc936b");
    fill.addColorStop(0.32, "#a27b59");
    fill.addColorStop(1, "#605446");
    c.beginPath();
    visible.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineTo(visible[visible.length - 1][0], bottom);
    c.lineTo(visible[0][0], bottom);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.save();
    c.clip();
    for (let k = 0; k < 9; k++) {
      const band = visible.map(
        ([x, y]) =>
          [
            x,
            y - 0.6 - k * 1.2 + Math.sin(x * 0.23 + k * 2) * (0.13 + k * 0.04),
          ] as Point,
      );
      this.line(
        band,
        ["#d3a16c65", "#795c4945", "#e5b57b45"][k % 3],
        k % 2 ? 0.1 : 0.23,
      );
    }
    for (
      let x = Math.floor(visible[0][0]);
      x < visible[visible.length - 1][0];
      x += 1.8
    ) {
      const y = this.heightAt(line, x) - 0.6 - noise(x * 3) * 4;
      this.path(
        [
          [x, y],
          [x + 0.25, y + 0.07],
          [x + 0.65, y - 0.02],
          [x + 0.3, y - 0.12],
        ],
        "#66564555",
      );
    }
    c.restore();
    this.line(visible, "#675848", 0.22);
    this.line(
      visible.map(([x, y]) => [x, y + 0.025]),
      "#edc58c",
      0.13,
    );
    this.line(
      visible.map(([x, y]) => [x, y - 0.14]),
      "#ba9468",
      0.06,
    );
    for (
      let x = Math.ceil(visible[0][0] / 7) * 7;
      x < visible[visible.length - 1][0];
      x += 7
    ) {
      const y = this.heightAt(line, x);
      if (noise(x) > 0.61)
        this.cactus(x, y, 0.5 + noise(x + 1) * 0.7, "#65735a");
      else this.shrub(x, y, "#8a805b");
      this.path(
        [
          [x + 1, y - 0.03],
          [x + 1.1, y + 0.12],
          [x + 1.32, y + 0.16],
          [x + 1.48, y - 0.02],
        ],
        "#857457",
      );
    }
  }

  private heightAt(line: Point[], x: number) {
    const i = Math.min(
      line.length - 1,
      Math.max(
        1,
        Math.round(
          ((x - line[0][0]) / (line[line.length - 1][0] - line[0][0])) *
            (line.length - 1),
        ),
      ),
    );
    return line[i][1];
  }

  private cactus(x: number, y: number, size: number, color: string) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.lineCap = "round";
    this.line(
      [
        [0, 0],
        [0, 1.7],
      ],
      color,
      0.19,
    );
    this.line(
      [
        [0, 0.65],
        [-0.35, 0.65],
        [-0.35, 1.15],
      ],
      color,
      0.14,
    );
    this.line(
      [
        [0, 0.95],
        [0.32, 0.95],
        [0.32, 1.4],
      ],
      color,
      0.13,
    );
    this.line(
      [
        [-0.025, 0.05],
        [-0.025, 1.65],
      ],
      "#d2be8125",
      0.03,
    );
    c.restore();
  }
  private shrub(x: number, y: number, color: string) {
    const c = this.ctx;
    c.save();
    c.lineCap = "round";
    for (let i = 0; i < 5; i++)
      this.line(
        [
          [x, y],
          [x + (i - 2) * 0.13, y + 0.12 + noise(i + x) * 0.2],
        ],
        color,
        0.035,
      );
    c.restore();
  }

  private drawCourse(sim: Simulation) {
    for (const sign of sim.level.signs) {
      if (Math.abs(sign.x - this.camera.x) > 30) continue;
      this.line(
        [
          [sign.x, sign.y],
          [sign.x, sign.y + 2],
        ],
        "#7a6a50",
        0.09,
      );
      this.path(
        [
          [sign.x - 1.55, sign.y + 2.05],
          [sign.x + 1.55, sign.y + 2.05],
          [sign.x + 1.55, sign.y + 1.55],
          [sign.x - 1.55, sign.y + 1.55],
        ],
        "#304b46",
      );
      this.text(sign.text, sign.x, sign.y + 1.73, 0.16, "#ead6a7");
    }
    sim.level.checkpoints.forEach(([x, y], i) => {
      const active = sim.checkpoint && sim.checkpoint.index >= i;
      this.line(
        [
          [x, y],
          [x, y + 3.3],
        ],
        "#615f4b",
        0.07,
      );
      const wave = Math.sin(this.time * 4) * 0.08;
      this.path(
        [
          [x, y + 3.2],
          [x + 1.2, y + 3 + wave],
          [x + 0.9, y + 2.6 + wave],
          [x, y + 2.7],
        ],
        active ? "#619d7e" : "#e7bc79",
      );
      this.text(active ? "✓" : "CP", x + 0.42, y + 2.8, 0.2, C.ink);
    });
    const x = sim.level.finish;
    const y = sim.terrain.at(-1)!.find((p) => p[0] >= x)![1];
    for (const px of [x, x + 3.8])
      this.line(
        [
          [px, y],
          [px, y + 4.4],
        ],
        C.ink,
        0.1,
      );
    this.path(
      [
        [x - 0.1, y + 4.4],
        [x + 3.9, y + 4.4],
        [x + 3.9, y + 3.5],
        [x - 0.1, y + 3.5],
      ],
      C.cream,
    );
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 2; j++)
        if ((i + j) % 2 === 0)
          this.path(
            [
              [x + i * 0.4, y + 4.4 - j * 0.2],
              [x + (i + 1) * 0.4, y + 4.4 - j * 0.2],
              [x + (i + 1) * 0.4, y + 4.2 - j * 0.2],
              [x + i * 0.4, y + 4.2 - j * 0.2],
            ],
            C.ink,
          );
    this.text("THE FINISH LINE", x + 1.9, y + 3.66, 0.25, C.ink);
  }

  private drawProps(sim: Simulation) {
    for (const prop of sim.props) {
      const p = prop.body.getPosition();
      if (Math.abs(p.x - this.camera.x) > this.width / this.scale) continue;
      if (prop.kind === "platform" && prop.seesaw) {
        this.path([[p.x - 1.25, p.y - 2.3], [p.x, p.y - 0.1], [p.x + 1.25, p.y - 2.3]], "#455d52", "#b9a678", 0.07);
        this.line([[p.x, p.y - 2.3], [p.x, -12]], "#605f5180", 0.22);
        this.circle(p.x, p.y - 0.07, 0.24, C.gold, C.ink, 0.055);
      } else if (prop.kind === "platform") {
        this.line(
          [
            [p.x - prop.width * 0.4, p.y - 0.2],
            [p.x - prop.width * 0.42, -10],
          ],
          "#605f5155",
          0.13,
        );
        this.line(
          [
            [p.x + prop.width * 0.4, p.y - 0.2],
            [p.x + prop.width * 0.42, -10],
          ],
          "#605f5155",
          0.13,
        );
      }
      this.atBody(prop.body, () => {
        const c = this.ctx,
          w = prop.width,
          h = prop.height;
        c.fillStyle =
          prop.kind === "crate"
            ? "#aa794b"
            : prop.kind === "platform"
              ? "#6d6850"
              : "#b88753";
        c.fillRect(-w / 2, -h / 2, w, h);
        if (prop.kind === "crate") {
          c.strokeStyle = "#d9b173";
          c.lineWidth = 0.075;
          c.strokeRect(-w / 2 + 0.07, -h / 2 + 0.07, w - 0.14, h - 0.14);
          this.line(
            [
              [-w / 2 + 0.07, -h / 2 + 0.07],
              [w / 2 - 0.07, h / 2 - 0.07],
            ],
            "#d9b173",
            0.09,
          );
          this.line(
            [
              [-w / 2 + 0.07, h / 2 - 0.07],
              [w / 2 - 0.07, -h / 2 + 0.07],
            ],
            "#d9b173",
            0.07,
          );
          this.circle(-0.3, 0.32, 0.035, C.ink);
          this.circle(0.3, -0.32, 0.035, C.ink);
        } else if (prop.kind === "platform") {
          for (let x = -w / 2; x < w / 2; x += 0.46)
            this.line(
              [
                [x, h / 2],
                [x, -h / 2],
              ],
              "#c6a775",
              0.05,
            );
          this.line(
            [
              [-w / 2, h / 2],
              [w / 2, h / 2],
            ],
            "#e2bd86",
            0.07,
          );
          if (prop.travel) {
            this.line(
              [
                [-w * 0.38, -0.2],
                [0, -1.4],
                [w * 0.38, -0.2],
              ],
              "#4a5e55",
              0.08,
            );
            this.circle(0, -1.3, 0.2, C.gold, C.ink, 0.07);
          }
          if (prop.seesaw) {
            for (let x = -w / 2; x < w / 2; x += 0.7) {
              this.line([[x, -h / 2], [Math.min(x + 0.25, w / 2), h / 2]], C.gold, 0.1);
            }
            this.circle(0, 0, 0.16, C.ink, C.gold, 0.04);
          }
        } else if (prop.kind === "hazard") {
          c.fillStyle = C.ink;
          c.fillRect(-w / 2, -h / 2, w, h);
          for (let x = -w / 2; x < w / 2 - 0.15; x += 0.36)
            this.path(
              [
                [x, -h / 2],
                [x + 0.17, -h / 2],
                [x + 0.3, h / 2],
                [x + 0.13, h / 2],
              ],
              C.gold,
            );
          this.circle(0, 0, 0.23, "#a19e83", C.ink, 0.07);
          this.circle(0, 0, 0.07, C.ink);
        }
      });
    }
  }

  private drawPickups(sim: Simulation) {
    const c = this.ctx;
    sim.level.fuel.forEach(([x, y], i) => {
      if (sim.collected.has(i) || Math.abs(x - this.camera.x) > 28) return;
      const bob = Math.sin(this.time * 2.6 + i) * 0.12;
      c.save();
      c.translate(x, y + bob);
      const glow = c.createRadialGradient(0, 0, 0.1, 0, 0, 1.05);
      glow.addColorStop(0, "#ffe9a03b");
      glow.addColorStop(1, "#ffe9a000");
      c.fillStyle = glow;
      c.fillRect(-1.1, -1.1, 2.2, 2.2);
      c.save();
      c.rotate(Math.PI / 4);
      c.strokeStyle = "#f9dda574";
      c.lineWidth = 0.018;
      c.strokeRect(-0.5, -0.5, 1, 1);
      c.restore();
      this.path(
        [
          [-0.24, -0.32],
          [0.24, -0.32],
          [0.24, 0.23],
          [0.13, 0.37],
          [-0.12, 0.37],
          [-0.24, 0.24],
        ],
        "#eeb562",
        "#7b6041",
        0.035,
      );
      c.strokeStyle = "#8c6e48";
      c.lineWidth = 0.04;
      c.strokeRect(-0.09, 0.2, 0.19, 0.095);
      this.path(
        [
          [0.06, 0.11],
          [-0.11, -0.06],
          [-0.01, -0.06],
          [-0.08, -0.22],
          [0.13, -0.01],
          [0.03, -0.01],
        ],
        C.ink,
      );
      c.restore();
    });
  }

  private drawRings(sim: Simulation) {
    const c = this.ctx;
    sim.level.rings.forEach(([x, y], i) => {
      if (sim.rings.has(i) || Math.abs(x - this.camera.x) > 30) return;
      c.save();
      c.translate(x, y);
      const glow = c.createRadialGradient(0, 0, 0.3, 0, 0, 1.5);
      glow.addColorStop(0, "#b6edce28"); glow.addColorStop(1, "#b6edce00");
      c.fillStyle = glow; c.fillRect(-1.5, -1.5, 3, 3);
      this.circle(0, 0, 0.98, "#b6edce08", "#446f60", 0.13);
      this.circle(0, 0, 0.98, "#0000", "#b2e9c4", 0.06);
      c.rotate(this.time * 0.45 + i);
      c.setLineDash([0.13, 0.22]);
      this.circle(0, 0, 1.16, "#0000", "#c7ebc791", 0.025);
      c.setLineDash([]);
      this.path([[0, 0.26], [0.08, 0.08], [0.26, 0], [0.08, -0.08], [0, -0.26], [-0.08, -0.08], [-0.26, 0], [-0.08, 0.08]], "#d5f0cd");
      c.restore();
      this.text("SKY RING", x, y + 1.4, 0.14, "#36564a");
    });
  }

  private drawBike(bike: Bike) {
    const c = this.ctx;
    c.lineCap = "round";
    c.lineJoin = "round";
    const rear = bike.rear.getPosition(),
      front = bike.front.getPosition();
    const world = (x: number, y: number): Point => {
      const p = bike.chassis.getWorldPoint(Vec2(x, y));
      return [p.x, p.y];
    };
    const rw: Point = [rear.x, rear.y],
      fw: Point = [front.x, front.y];
    // Swingarm, chain, and real telescoping forks follow the wheel-joint anchors.
    this.line([rw, world(0.03, -0.16)], "#596260", 0.13);
    this.line([rw, world(0, -0.25)], "#b2a584", 0.045);
    this.line([world(0.6, 0.44), fw], "#253b3c", 0.15);
    this.line([world(0.77, 0.08), fw], "#c7c5ab", 0.082);
    const shockA = world(-0.35, 0.25),
      shockB: Point = [rear.x + 0.38, rear.y + 0.08];
    this.line([shockA, shockB], "#d0c5a2", 0.07);
    const spring: Point[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      spring.push([
        shockA[0] + (shockB[0] - shockA[0]) * t + (i % 2 ? 0.065 : -0.065),
        shockA[1] + (shockB[1] - shockA[1]) * t,
      ]);
    }
    this.line(spring, "#d9a35f", 0.045);
    for (const wheel of [bike.rear, bike.front])
      this.atBody(wheel, () => {
        this.circle(0, 0, 0.445, "#203236");
        for (let i = 0; i < 18; i++) {
          const angle = (i * Math.PI) / 9;
          this.line(
            [
              [Math.cos(angle) * 0.4, Math.sin(angle) * 0.4],
              [
                Math.cos(angle + 0.035) * 0.447,
                Math.sin(angle + 0.035) * 0.447,
              ],
            ],
            "#52605b",
            0.055,
          );
        }
        this.circle(0, 0, 0.318, "#5e6c65", "#c8bea0", 0.035);
        this.circle(0, 0, 0.275, "#253b3b");
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5;
          this.line(
            [
              [0, 0],
              [Math.cos(a) * 0.29, Math.sin(a) * 0.29],
            ],
            "#bec0a1",
            0.014,
          );
        }
        this.circle(0, 0, 0.122, "#939a86", "#d0c8a6", 0.017);
        this.circle(0, 0, 0.045, "#283e3d");
      });
    this.atBody(bike.chassis, () => {
      this.line(
        [
          [-0.88, 0.14],
          [-0.38, 0.3],
          [0.63, 0.22],
          [0.17, -0.25],
          [-0.48, -0.1],
          [-0.88, 0.14],
        ],
        "#c7c5ab",
        0.075,
      );
      c.fillStyle = "#354849";
      c.beginPath();
      c.roundRect(-0.3, -0.2, 0.55, 0.32, 0.09);
      c.fill();
      for (let i = 0; i < 4; i++)
        this.line(
          [
            [-0.26, -0.14 + i * 0.065],
            [0.13, -0.14 + i * 0.065],
          ],
          "#859085",
          0.026,
        );
      this.circle(0.12, -0.15, 0.15, "#768176", "#273e3d", 0.035);
      this.line(
        [
          [0.24, 0.02],
          [0.37, -0.13],
          [0.16, -0.28],
          [-0.46, -0.2],
          [-0.76, 0.05],
        ],
        "#bfb39a",
        0.07,
      );
      this.path(
        [
          [-0.6, 0.26],
          [-0.38, 0.43],
          [0.26, 0.4],
          [0.52, 0.22],
          [0.29, 0.08],
          [-0.35, 0.1],
        ],
        "#e6d4ad",
        "#354746",
        0.04,
      );
      this.path(
        [
          [-0.49, 0.24],
          [-0.32, 0.35],
          [0.3, 0.32],
          [0.41, 0.22],
          [-0.35, 0.16],
        ],
        "#638a7b",
      );
      this.text("07", 0.02, 0.19, 0.15, "#fae9bc");
      this.line(
        [
          [-0.91, 0.33],
          [-0.36, 0.36],
        ],
        "#24393a",
        0.115,
      );
      this.path(
        [
          [-1.39, 0.18],
          [-1.19, 0.27],
          [-0.66, 0.26],
          [-0.7, 0.17],
        ],
        "#d78350",
      );
      this.path(
        [
          [0.72, 0.04],
          [0.87, 0.1],
          [1.25, 0.09],
          [1.43, -0.01],
          [1.03, 0.025],
        ],
        "#d78350",
      );
      this.line(
        [
          [0.58, 0.29],
          [0.73, 0.6],
          [0.95, 0.62],
        ],
        "#273d3c",
        0.055,
      );
      this.line(
        [
          [0.83, 0.62],
          [1.04, 0.61],
        ],
        "#192f33",
        0.075,
      );
      this.circle(0.76, 0.35, 0.115, "#efe4c3", "#3a4e48", 0.03);
      this.line(
        [
          [-0.27, -0.25],
          [-0.04, -0.25],
        ],
        "#2d4041",
        0.065,
      );
    });
    this.drawRider(bike, world);
  }

  private drawRider(bike: Bike, world: (x: number, y: number) => Point) {
    const c = this.ctx;
    const riderPoint = (x: number, y: number): Point => {
      const p = bike.rider.getWorldPoint(Vec2(x, y));
      return [p.x, p.y];
    };
    if (bike.riderJoint) {
      const hip = riderPoint(0.03, 0.1),
        shoulder = riderPoint(0.31, 0.7),
        foot = world(-0.02, -0.22),
        hand = world(0.94, 0.62);
      const knee: Point = [hip[0] + 0.55, hip[1] - 0.21];
      this.line([hip, knee, foot], "#263c3f", 0.18);
      this.line([knee, [foot[0] + 0.02, foot[1] + 0.1]], "#435354", 0.095);
      this.line(
        [
          [foot[0] - 0.08, foot[1]],
          [foot[0] + 0.2, foot[1] - 0.01],
        ],
        "#223638",
        0.14,
      );
      const elbow: Point = [
        (shoulder[0] + hand[0]) / 2 + 0.13,
        (shoulder[1] + hand[1]) / 2 - 0.15,
      ];
      this.line([shoulder, elbow, hand], "#c56b43", 0.14);
      this.line([elbow, hand], "#e8b585", 0.09);
      this.circle(hand[0], hand[1], 0.08, "#273e3d");
    } else
      for (let i = 0; i < bike.limbs.length; i++)
        this.atBody(bike.limbs[i], () => {
          const shape = bike.limbs[i].getFixtureList()!.getShape() as {
            m_vertices?: { x: number; y: number }[];
          };
          if (shape.m_vertices)
            this.path(
              shape.m_vertices.map((v) => [v.x, v.y]),
              i < 2 ? "#c67b4c" : "#2c4243",
            );
        });
    this.atBody(bike.rider, () => {
      this.path(
        [
          [-0.15, 0.07],
          [0.16, 0.03],
          [0.45, 0.64],
          [0.36, 0.83],
          [0.17, 0.84],
          [0.06, 0.55],
        ],
        "#cf774b",
        "#8e543d",
        0.025,
      );
      this.path(
        [
          [-0.1, 0.18],
          [0.15, 0.13],
          [0.2, 0.27],
          [-0.06, 0.31],
        ],
        "#e9b47c",
      );
      this.line(
        [
          [0.11, 0.56],
          [0.22, 0.73],
        ],
        "#e6a168",
        0.08,
      );
      this.path(
        [
          [0.18, 0.73],
          [0.04, 0.67],
          [-0.02, 0.39],
          [0.13, 0.32],
          [0.26, 0.64],
        ],
        "#465d52",
      );
      this.line(
        [
          [0.18, 0.73],
          [0.39, 0.63],
        ],
        "#dab776",
        0.045,
      );
      // A short bandana streams behind the helmet.
      this.path(
        [
          [0.36, 0.81],
          [0.11, 0.87],
          [-0.12, 0.82 + Math.sin(this.time * 9) * 0.035],
          [0.08, 0.94],
          [0.38, 0.88],
        ],
        "#e1b65f",
      );
      this.circle(0.47, 1.01, 0.24, "#eee0bb", "#47534b", 0.02);
      this.path(
        [
          [0.27, 1.13],
          [0.35, 1.22],
          [0.6, 1.23],
          [0.69, 1.14],
        ],
        "#f8e7c3",
      );
      this.path(
        [
          [0.46, 1.09],
          [0.75, 1.09],
          [0.71, 0.94],
          [0.49, 0.94],
          [0.43, 1.01],
        ],
        "#263d41",
      );
      this.line(
        [
          [0.5, 1.064],
          [0.7, 1.064],
        ],
        "#8aa79a",
        0.024,
      );
      this.path(
        [
          [0.54, 0.92],
          [0.74, 0.94],
          [0.67, 0.82],
          [0.43, 0.8],
          [0.34, 0.9],
        ],
        "#e5d1a7",
      );
      this.line(
        [
          [0.29, 1.04],
          [0.44, 1.04],
        ],
        "#bd724e",
        0.05,
      );
      this.line(
        [
          [0.56, 0.865],
          [0.63, 0.875],
        ],
        "#6d7363",
        0.025,
      );
    });
  }

  private drawParticles(dt: number) {
    const c = this.ctx;
    this.particles = this.particles.filter((p) => p.life > 0).slice(-200);
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= dt * (p.spark ? 2 : 1.1);
      const progress = clamp(p.life / p.max, 0, 1);
      c.globalAlpha = progress * (p.spark ? 1 : 0.5);
      this.circle(p.x, p.y, p.radius * (p.spark ? 1 : 2 - progress), p.color);
    }
    c.globalAlpha = 1;
  }
}
