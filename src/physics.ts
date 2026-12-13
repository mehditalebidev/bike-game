import {
  World,
  Vec2,
  Box,
  Circle,
  Polygon,
  Chain,
  WheelJoint,
  RevoluteJoint,
  type Body,
} from "planck";
import { sampleTerrain, type Level, type Point } from "./levels";

// SI units: metres, kilograms, seconds. All handling knobs live here.
export const TUNING = {
  step: 1 / 120,
  gravity: -17,
  wheelRadius: 0.43,
  wheelDensity: 1.35,
  chassisDensity: 8,
  traction: 1.65,
  suspensionHz: 5.2,
  suspensionDamping: 0.78,
  driveTorque: 40,
  driveSpeed: 34,
  reverseSpeed: 10,
  brakeTorque: 35,
  leanTorque: 60,
  airTorque: 30,
  angularDamping: 1.25,
  fuelIdle: 0.4,
  fuelThrottle: 7.1,
  fuelPickup: 25,
  ringFuel: 8,
  comboSeconds: 4,
  chassisCrashImpulse: 31,
};

export interface Controls {
  throttle: boolean;
  brake: boolean;
  lean: number;
}
export const NO_INPUT: Controls = { throttle: false, brake: false, lean: 0 };
export type RideState = "riding" | "crashed" | "empty" | "complete";
export interface RideEvent {
  type:
    | "fuel"
    | "crash"
    | "empty"
    | "land"
    | "jump"
    | "break"
    | "checkpoint"
    | "ring"
    | "stunt"
    | "complete";
  x: number;
  y: number;
  strength?: number;
  text?: string;
  points?: number;
  combo?: number;
}
export interface Prop {
  body: Body;
  kind: "crate" | "fragment" | "platform" | "hazard";
  width: number;
  height: number;
  origin?: Point;
  travel?: number;
  period?: number;
  seesaw?: boolean;
}
export interface Checkpoint {
  index: number;
  fuel: number;
  collected: number[];
  rings: number[];
  score: number;
  stunts: number;
  bestCombo: number;
}

export class Bike {
  chassis: Body;
  rear: Body;
  front: Body;
  rider: Body;
  rearJoint: WheelJoint;
  frontJoint: WheelJoint;
  riderJoint: RevoluteJoint | null;
  limbs: Body[] = [];
  lean = 0;

  constructor(
    public world: World,
    x: number,
    ground: number,
  ) {
    const filter = {
      filterGroupIndex: -1,
      filterCategoryBits: 0x0002,
      filterMaskBits: 0xfffb,
      friction: 0.6,
      restitution: 0,
    };
    this.chassis = world.createDynamicBody({
      position: Vec2(x, ground + 1.04),
      angularDamping: TUNING.angularDamping,
      bullet: true,
    });
    this.chassis.createFixture(
      Polygon([
        Vec2(-0.92, -0.17),
        Vec2(0.86, -0.17),
        Vec2(0.69, 0.19),
        Vec2(-0.48, 0.29),
      ]),
      { ...filter, density: TUNING.chassisDensity, userData: "chassis" },
    );
    this.rear = world.createDynamicBody({
      position: Vec2(x - 1, ground + 0.47),
      bullet: true,
    });
    this.front = world.createDynamicBody({
      position: Vec2(x + 1, ground + 0.47),
      bullet: true,
    });
    for (const wheel of [this.rear, this.front]) {
      wheel.createFixture(Circle(TUNING.wheelRadius), {
        ...filter,
        density: TUNING.wheelDensity,
        friction: TUNING.traction,
        userData: "wheel",
      });
    }
    const suspension = {
      frequencyHz: TUNING.suspensionHz,
      dampingRatio: TUNING.suspensionDamping,
      enableMotor: true,
      motorSpeed: 0,
      maxMotorTorque: 0,
    };
    this.rearJoint = world.createJoint(
      new WheelJoint(
        suspension,
        this.chassis,
        this.rear,
        this.rear.getPosition(),
        Vec2(0, 1),
      ),
    )!;
    this.frontJoint = world.createJoint(
      new WheelJoint(
        suspension,
        this.chassis,
        this.front,
        this.front.getPosition(),
        Vec2(0, 1),
      ),
    )!;
    this.rider = world.createDynamicBody({
      position: Vec2(x - 0.3, ground + 1.36),
      angularDamping: 1.7,
      bullet: true,
    });
    this.rider.createFixture(
      Polygon([
        Vec2(-0.11, 0.03),
        Vec2(0.14, 0),
        Vec2(0.52, 0.68),
        Vec2(0.2, 0.83),
      ]),
      { ...filter, density: 3.3, userData: "rider" },
    );
    this.rider.createFixture(Circle(Vec2(0.47, 1.01), 0.235), {
      ...filter,
      density: 2,
      userData: "head",
    });
    this.riderJoint = world.createJoint(
      new RevoluteJoint(
        {
          enableLimit: true,
          lowerAngle: -0.35,
          upperAngle: 0.35,
          enableMotor: true,
          maxMotorTorque: 12,
        },
        this.chassis,
        this.rider,
        this.rider.getPosition(),
      ),
    )!;
  }

  get position() {
    return this.chassis.getPosition();
  }
  get speed() {
    return this.chassis.getLinearVelocity().x;
  }
  private touchingGround(wheel: Body) {
      for (let edge = wheel.getContactList(); edge; edge = edge.next)
        if (
          edge.contact.isTouching() &&
          !edge.contact.getFixtureA().isSensor() &&
          !edge.contact.getFixtureB().isSensor()
        )
          return true;
      return false;
  }
  get rearGrounded() {
    return this.touchingGround(this.rear);
  }
  get frontGrounded() {
    return this.touchingGround(this.front);
  }
  get grounded() {
    return this.rearGrounded || this.frontGrounded;
  }

  control(input: Controls, powered: boolean) {
    this.lean += (input.lean - this.lean) * 0.12;
    const grounded = this.grounded;
    const reverse = input.brake && !input.throttle && this.speed < 0.8;
    this.rearJoint.setMotorSpeed(
      reverse ? TUNING.reverseSpeed : input.brake ? 0 : -TUNING.driveSpeed,
    );
    this.rearJoint.setMaxMotorTorque(
      !powered
        ? 0
        : input.brake
          ? TUNING.brakeTorque
          : input.throttle
            ? TUNING.driveTorque
            : 0,
    );
    this.frontJoint.setMotorSpeed(0);
    this.frontJoint.setMaxMotorTorque(
      powered && input.brake && !reverse ? TUNING.brakeTorque : 0,
    );
    if (powered)
      this.chassis.applyTorque(
        input.lean * (grounded ? TUNING.leanTorque : TUNING.airTorque),
        true,
      );
    if (this.riderJoint)
      this.riderJoint.setMotorSpeed(
        (this.lean * 0.28 - this.riderJoint.getJointAngle()) * 9,
      );
    // Rolling resistance and air drag; propulsion only ever comes from wheel torque.
    const v = this.chassis.getLinearVelocity();
    this.chassis.applyForceToCenter(
      Vec2(-v.x * Math.abs(v.x) * 0.008, 0),
      true,
    );
  }

  detach() {
    if (!this.riderJoint) return;
    this.world.destroyJoint(this.riderJoint);
    this.riderJoint = null;
    const velocity = this.rider.getLinearVelocity();
    const segments: [Point, Point][] = [
      [
        [0.3, 0.65],
        [0.65, 0.3],
      ],
      [
        [0.65, 0.3],
        [0.82, 0.04],
      ],
      [
        [0, 0.1],
        [0.43, -0.28],
      ],
      [
        [0.43, -0.28],
        [0.12, -0.68],
      ],
    ];
    const parents: Body[] = [this.rider, this.rider, this.rider, this.rider];
    segments.forEach(([a, b], i) => {
      const wa = this.rider.getWorldPoint(Vec2(...a)),
        wb = this.rider.getWorldPoint(Vec2(...b));
      const length = Vec2.distance(wa, wb);
      const limb = this.world.createDynamicBody({
        position: Vec2((wa.x + wb.x) / 2, (wa.y + wb.y) / 2),
        angle: Math.atan2(wb.y - wa.y, wb.x - wa.x),
        linearVelocity: velocity,
        angularDamping: 0.5,
      });
      limb.createFixture(Box(length / 2, 0.085), {
        density: 1.7,
        friction: 0.6,
        filterGroupIndex: -1,
      });
      this.world.createJoint(
        new RevoluteJoint(
          { enableLimit: true, lowerAngle: -1.1, upperAngle: 1.1 },
          i % 2 === 0 ? parents[i] : this.limbs[i - 1],
          limb,
          wa,
        ),
      );
      this.limbs.push(limb);
    });
    this.rider.applyLinearImpulse(
      Vec2(0.3, 1.5),
      this.rider.getWorldCenter(),
      true,
    );
  }
}

export class Simulation {
  world: World;
  bike: Bike;
  terrain: Point[][];
  props: Prop[] = [];
  collected = new Set<number>();
  rings = new Set<number>();
  events: RideEvent[] = [];
  state: RideState = "riding";
  cause = "";
  fuel = 100;
  elapsed = 0;
  clock = 0;
  stateTime = 0;
  crashes = 0;
  airTime = 0;
  bestJump = 0;
  topSpeed = 0;
  score = 0;
  stunts = 0;
  combo = 0;
  bestCombo = 0;
  comboLeft = 0;
  checkpoint: Checkpoint | null = null;
  private pendingCrash = "";
  private breakBodies = new Set<Body>();
  private airborneFor = 0;
  private groundBefore = false;
  private launch: { x: number; angle: number } | null = null;
  private pendingStunt: { text: string; points: number; settled: number } | null = null;
  private wheelieFor = 0;
  private wheelieStart = 0;

  constructor(
    public level: Level,
    resume?: {
      checkpoint: Checkpoint;
      elapsed: number;
      crashes: number;
      airTime: number;
      bestJump: number;
      topSpeed: number;
    },
  ) {
    this.world = new World(Vec2(0, TUNING.gravity));
    this.terrain = level.terrain.map(sampleTerrain);
    const ground = this.world.createBody();
    for (const line of this.terrain)
      ground.createFixture(
        Chain(
          line.map((p) => Vec2(...p)),
          false,
        ),
        { friction: 1.1, userData: "terrain" },
      );
    for (const platform of level.platforms) {
      const body = this.world.createBody({
        type: platform.seesaw ? "dynamic" : platform.travel ? "kinematic" : "static",
        position: Vec2(platform.x, platform.y),
        angularDamping: 2.5,
      });
      body.createFixture(Box(platform.width / 2, 0.16), {
        friction: 1.2,
        density: platform.seesaw ? 1.8 : 0,
        userData: "terrain",
      });
      if (platform.seesaw) this.world.createJoint(new RevoluteJoint({
        enableLimit: true, lowerAngle: -0.18, upperAngle: 0.18,
      }, ground, body, body.getPosition()));
      this.props.push({
        body,
        kind: "platform",
        width: platform.width,
        height: 0.32,
        origin: [platform.x, platform.y],
        travel: platform.travel,
        period: platform.period,
        seesaw: platform.seesaw,
      });
    }
    for (const [x, y] of level.crates) {
      const body = this.world.createDynamicBody({
        position: Vec2(x, y),
        angularDamping: 0.7,
      });
      body.createFixture(Box(0.48, 0.5), {
        density: 0.35,
        friction: 0.7,
        userData: "crate",
      });
      this.props.push({ body, kind: "crate", width: 0.96, height: 1 });
    }
    for (const h of level.hazards) {
      const body = this.world.createKinematicBody({
        position: Vec2(h.x, h.y),
        angularVelocity: h.speed,
      });
      body.createFixture(Box(h.radius, 0.12), {
        friction: 0.5,
        userData: "hazard",
      });
      this.props.push({
        body,
        kind: "hazard",
        width: h.radius * 2,
        height: 0.24,
      });
    }
    if (resume) {
      this.checkpoint = resume.checkpoint;
      this.collected = new Set(resume.checkpoint.collected);
      this.fuel = Math.max(50, resume.checkpoint.fuel);
      this.elapsed = resume.elapsed;
      this.crashes = resume.crashes;
      this.airTime = resume.airTime;
      this.bestJump = resume.bestJump;
      this.topSpeed = resume.topSpeed;
      this.rings = new Set(resume.checkpoint.rings);
      this.score = resume.checkpoint.score;
      this.stunts = resume.checkpoint.stunts;
      this.bestCombo = resume.checkpoint.bestCombo;
    }
    const start = this.checkpoint
      ? level.checkpoints[this.checkpoint.index]
      : level.start;
    this.bike = new Bike(this.world, ...start);
    this.world.on("post-solve", (contact, impulse) => {
      if (this.state !== "riding") return;
      const fa = contact.getFixtureA(),
        fb = contact.getFixtureB();
      const tags = [fa.getUserData(), fb.getUserData()];
      const strength = Math.max(...impulse.normalImpulses);
      // Firm tire/chassis pressure also crushes a crate, so a slowly pushed box
      // cannot become an immovable wedge at the foot of a curved climb.
      if (tags.includes("crate") && strength > (tags.includes("wheel") || tags.includes("chassis") ? 0.4 : 2.6))
        this.breakBodies.add(tags[0] === "crate" ? fa.getBody() : fb.getBody());
      if (this.clock < 0.7) return;
      if (
        tags.includes("head") &&
        !tags.includes("debris") &&
        strength > (tags.includes("crate") ? 3 : 0.7)
      )
        this.pendingCrash = "Head first. Wheels first next time.";
      else if (
        tags.includes("chassis") &&
        !tags.includes("crate") &&
        strength > TUNING.chassisCrashImpulse
      )
        this.pendingCrash = "That landing hit a little too hard.";
      else if (
        tags.includes("rider") &&
        tags.includes("hazard") &&
        strength > 1
      )
        this.pendingCrash = "The machinery has right of way.";
    });
  }

  restart(fromCheckpoint: boolean) {
    return new Simulation(
      this.level,
      fromCheckpoint && this.checkpoint
        ? {
            checkpoint: this.checkpoint,
            elapsed: this.elapsed,
            crashes: this.crashes,
            airTime: this.airTime,
            bestJump: this.bestJump,
            topSpeed: this.topSpeed,
          }
        : undefined,
    );
  }

  fail(cause: string, empty = false) {
    if (this.state !== "riding") return;
    this.state = empty ? "empty" : "crashed";
    this.cause = cause;
    this.stateTime = 0;
    this.crashes++;
    this.combo = 0;
    this.comboLeft = 0;
    this.pendingStunt = null;
    if (!empty) this.bike.detach();
    this.events.push({
      type: empty ? "empty" : "crash",
      x: this.bike.position.x,
      y: this.bike.position.y,
      text: cause,
    });
  }

  private bankStunt() {
    const stunt = this.pendingStunt!;
    this.combo = Math.min(4, this.combo + 1);
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.comboLeft = TUNING.comboSeconds;
    const points = stunt.points * this.combo;
    this.score += points;
    this.stunts++;
    this.events.push({ type: "stunt", x: this.bike.position.x, y: this.bike.position.y + 1,
      text: stunt.text, points, combo: this.combo });
    this.pendingStunt = null;
  }

  step(input: Controls = NO_INPUT, dt = TUNING.step) {
    this.clock += dt;
    this.stateTime += dt;
    const riding = this.state === "riding";
    this.bike.control(riding ? input : NO_INPUT, riding);
    for (const prop of this.props) {
      if (prop.travel && prop.origin) {
        const next =
          prop.origin[1] +
          Math.sin((this.clock * Math.PI * 2) / prop.period!) * prop.travel;
        prop.body.setLinearVelocity(
          Vec2(0, (next - prop.body.getPosition().y) / dt),
        );
      }
    }
    this.world.step(dt, 8, 3);
    for (const body of this.breakBodies) {
      const prop = this.props.find((p) => p.body === body);
      if (!prop) continue;
      const p = body.getPosition().clone(),
        v = body.getLinearVelocity().clone();
      this.props.splice(this.props.indexOf(prop), 1);
      this.world.destroyBody(body);
      for (let i = 0; i < 3; i++) {
        const fragment = this.world.createDynamicBody({
          position: Vec2(p.x + (i - 1) * 0.28, p.y),
          linearVelocity: Vec2(v.x + i - 1, v.y + 1.8),
          angularVelocity: (i - 1) * 4,
        });
        // Splinters hit the ground but cannot wedge themselves under a tire.
        fragment.createFixture(Box(0.19, 0.12), {
          density: 0.3,
          friction: 0.5,
          filterCategoryBits: 0x0004,
          filterMaskBits: 0x0001,
          userData: "debris",
        });
        this.props.push({
          body: fragment,
          kind: "fragment",
          width: 0.38,
          height: 0.24,
        });
      }
      this.events.push({ type: "break", x: p.x, y: p.y });
    }
    this.breakBodies.clear();
    if (!riding) return;
    this.elapsed += dt;
    this.fuel = Math.max(
      0,
      this.fuel -
        (TUNING.fuelIdle +
          (input.throttle || (input.brake && this.bike.speed < 0.8)
            ? TUNING.fuelThrottle
            : 0)) *
          dt,
    );
    if (this.fuel <= 0) {
      this.fail("Out of fuel. Chase the amber canisters.", true);
      return;
    }
    const p = this.bike.position;
    const rearGrounded = this.bike.rearGrounded, frontGrounded = this.bike.frontGrounded;
    const grounded = rearGrounded || frontGrounded;
    this.comboLeft = Math.max(0, this.comboLeft - dt);
    if (this.comboLeft === 0) this.combo = 0;
    this.topSpeed = Math.max(this.topSpeed, Math.abs(this.bike.speed) * 3.6);
    if (!grounded) {
      this.airborneFor += dt;
      this.airTime += dt;
    }
    if (grounded && !this.groundBefore) {
      if (this.airborneFor > 0.18) {
        this.bestJump = Math.max(this.bestJump, this.airborneFor);
        this.events.push({
          type: "land",
          x: p.x,
          y: p.y - 0.6,
          strength: this.airborneFor,
        });
      }
      if (this.launch && this.airborneFor > 0.35 && p.x - this.launch.x > 3) {
        const rotation = this.bike.chassis.getAngle() - this.launch.angle;
        const flips = Math.floor((Math.abs(rotation) + 0.8) / (Math.PI * 2));
        const text = flips ? `${flips > 1 ? `${flips}× ` : ""}${rotation > 0 ? "BACKFLIP" : "FRONTFLIP"}`
          : this.airborneFor > 0.85 ? "BIG AIR" : "CLEAN AIR";
        this.pendingStunt = { text, points: Math.round((this.airborneFor * 100 + (p.x - this.launch.x) * 5) / 10) * 10 + flips * 500, settled: 0 };
      }
      this.launch = null;
      this.airborneFor = 0;
    }
    if (!grounded && this.groundBefore) {
      this.launch = { x: p.x, angle: this.bike.chassis.getAngle() };
      this.events.push({ type: "jump", x: p.x, y: p.y });
    }
    this.groundBefore = grounded;
    const angle = Math.atan2(Math.sin(this.bike.chassis.getAngle()), Math.cos(this.bike.chassis.getAngle()));
    if (rearGrounded && !frontGrounded && this.bike.speed > 4 && angle > 0.25 && angle < 1.25) {
      if (this.wheelieFor === 0) this.wheelieStart = p.x;
      this.wheelieFor += dt;
    } else {
      if (!this.pendingStunt && rearGrounded && frontGrounded && this.wheelieFor > 0.65 && p.x - this.wheelieStart > 4) {
        this.pendingStunt = { text: "WHEELIE", points: Math.round(this.wheelieFor * 10) * 10, settled: 0 };
      }
      this.wheelieFor = 0;
    }
    // A touch-down isn't a landed trick: wait for both tires to settle safely.
    if (this.pendingStunt && !this.pendingCrash) {
      this.pendingStunt.settled = rearGrounded && frontGrounded && Math.abs(this.bike.chassis.getAngularVelocity()) < 2
        ? this.pendingStunt.settled + dt : 0;
      if (this.pendingStunt.settled >= 0.15) this.bankStunt();
    }
    for (let i = 0; i < this.level.fuel.length; i++) {
      if (this.collected.has(i)) continue;
      const [x, y] = this.level.fuel[i];
      if (Math.hypot(p.x - x, p.y + 0.45 - y) < 1.55) {
        this.collected.add(i);
        this.fuel = Math.min(100, this.fuel + TUNING.fuelPickup);
        this.events.push({ type: "fuel", x, y });
      }
    }
    for (let i = 0; i < this.level.rings.length; i++) {
      const [x, y] = this.level.rings[i];
      if (!this.pendingCrash && !this.rings.has(i) && Math.hypot(p.x - x, p.y + 0.45 - y) < 1.2) {
        this.rings.add(i);
        this.score += 200;
        this.fuel = Math.min(100, this.fuel + TUNING.ringFuel);
        this.events.push({ type: "ring", x, y, points: 200 });
      }
    }
    this.level.checkpoints.forEach(([x, y], index) => {
      if (
        p.x >= x &&
        Math.abs(p.y - y) < 5 &&
        (!this.checkpoint || index > this.checkpoint.index)
      ) {
        this.checkpoint = {
          index,
          fuel: this.fuel,
          collected: [...this.collected],
          rings: [...this.rings],
          score: this.score,
          stunts: this.stunts,
          bestCombo: this.bestCombo,
        };
        this.events.push({ type: "checkpoint", x, y });
      }
    });
    if (this.pendingCrash) this.fail(this.pendingCrash);
    else if (p.y < -10 || p.x < -18) this.fail("The canyon wins this round.");
    else if (p.x >= this.level.finish) {
      this.state = "complete";
      this.stateTime = 0;
      this.events.push({ type: "complete", x: p.x, y: p.y });
    }
    this.pendingCrash = "";
  }

  get progress() {
    return Math.max(
      0,
      Math.min(
        1,
        (this.bike.position.x - this.level.start[0]) /
          (this.level.finish - this.level.start[0]),
      ),
    );
  }
  get stars() {
    return (
      1 +
      Number(this.elapsed <= this.level.par * 1.45 && this.crashes <= 2) +
      Number(
        this.elapsed <= this.level.par && this.crashes === 0 && this.fuel >= 20,
      )
    );
  }
}
