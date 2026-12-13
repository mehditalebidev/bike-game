export type Point = [number, number];
export interface Platform {
  x: number;
  y: number;
  width: number;
  travel?: number;
  period?: number;
  seesaw?: boolean;
}
export interface Level {
  id: string;
  name: string;
  subtitle: string;
  difficulty: string;
  description: string;
  distance: string;
  start: Point;
  finish: number;
  par: number;
  terrain: Point[][];
  fuel: Point[];
  rings: Point[];
  checkpoints: Point[];
  platforms: Platform[];
  crates: Point[];
  hazards: { x: number; y: number; radius: number; speed: number }[];
  signs: { x: number; y: number; text: string }[];
}

export const LEVELS: Level[] = [
  {
    id: "golden-hour", name: "Golden Hour", subtitle: "Find your flow",
    difficulty: "EASY", distance: "330 M", start: [6, 0], finish: 330, par: 38,
    description: "Link rolling whoops, five canyon launches, and a sweeping sandstone bowl. The smoothest line keeps you flying.",
    terrain: [
      // The rhythm section: small rollers feed a rounded takeoff.
      [[-30, 0], [6, 0], [14, 0], [20, 0.9], [25, -0.1], [30, 1.25], [35, 0], [42, 2.4], [47, 3.3]],
      [[54, 0.9], [60, 0.2], [66, 0.2], [74, 2.8], [80, 3.7]],
      // Catch your breath at the checkpoint, then pump the double rollers.
      [[88, 1.3], [96, 0.3], [104, 0.3], [111, 1.7], [117, 0], [123, 1.9], [130, 0.2], [138, 0.2], [145, 3.4], [151, 4.7]],
      // A broad bowl trades height for speed before the longest flight.
      [[161, 2], [169, 1], [175, -0.5], [183, -1], [191, 0], [199, 3.9], [205, 5.2]],
      [[214, 0.8], [222, 0], [230, 0], [237, 1.9], [242, 1.6], [247, 3.8], [254, 5]],
      // The finish is a flowing roller train, not a long flat straight.
      [[264, 1], [272, 0], [278, 1.2], [284, 0.2], [290, 1.8], [296, 0.3], [304, 2.2], [310, 1.2], [318, 0], [326, 0], [350, 0]],
    ],
    fuel: [[18, 2], [63, 1.6], [95, 2], [133, 1.7], [165, 3.1], [195, 3], [226, 1.5], [249, 5.5], [280, 2.4], [316, 1.8]],
    rings: [[50, 5.7], [156, 6.1], [210, 7.4]],
    checkpoints: [[100, 0.3], [225, 0]],
    platforms: [],
    crates: [[135, 0.75], [229, 0.55], [230.1, 0.55]],
    hazards: [],
    signs: [
      { x: 13, y: 0, text: "ROLLERS / FIND YOUR FLOW" },
      { x: 39, y: 1.4, text: "SKY RINGS / TAKE THE HIGH LINE" },
      { x: 140, y: 0.8, text: "LINK YOUR LANDINGS" },
      { x: 178, y: -0.9, text: "THE SANDSTONE BOWL" },
      { x: 274, y: 0.2, text: "ONE LAST RHYTHM SECTION" },
    ],
  },
  {
    id: "rust-and-dust", name: "Rust & Dust", subtitle: "Ride the machinery",
    difficulty: "MEDIUM", distance: "440 M", start: [6, 0], finish: 440, par: 52,
    description: "A mine-road rollercoaster. Catch the lift, balance a seesaw bridge, and string together the quarry’s triple jumps.",
    terrain: [
      [[-30, 0], [6, 0], [14, 0], [20, 1.4], [26, 0.1], [32, 1.8], [38, 1.1], [45, 4.1], [51, 4.3]],
      [[65, 4.3], [71, 4.3], [80, 1.2], [87, -0.2], [95, 0.5], [102, 3], [110, 5.8]],
      // The lift catches the high route. A low landing feeds another wave train.
      [[132, 0.3], [140, 0.3], [147, 1.8], [153, 0.4], [159, 2], [165, 0.6], [171, 3.2], [174, 4.1], [178, 5.9]],
      [[186, 1.2], [196, 3.8], [203, 4.1], [209, 4.1]],
      [[223, 4.1], [230, 4.1], [237, 1.8], [245, 0.2], [253, 0.2], [260, 2.5], [268, 3.8], [274, 3.5], [283, 0], [289, 2.5], [294, 3.8]],
      // Three different launches: step-up, double rollers, then a bowl landing.
      [[303, 0.4], [310, 0.4], [317, 2.8], [323, 4.2]],
      [[333, 1], [338, 0.3], [344, 0.3], [351, 2.2], [357, 0.4], [363, 2.5], [369, 0.3], [375, 3.2], [382, 5]],
      [[393, 0.5], [401, -1], [409, -0.5], [416, 2.5], [423, 3.2], [430, 0.5], [438, 0], [465, 0]],
    ],
    fuel: [[18, 2.2], [68, 5.6], [99, 3], [139, 1.7], [164, 2.2], [183, 7], [231, 5.3], [250, 1.6], [288, 4], [309, 1.8], [340, 1.6], [364, 3.5], [415, 3.8], [435, 1.7]],
    rings: [[114, 8.8], [183, 7.6], [387, 6.9]],
    checkpoints: [[139, 0.3], [249, 0.2], [341, 0.3]],
    platforms: [
      { x: 58, y: 4.15, width: 14.5 },
      { x: 121, y: 3.7, width: 17, travel: 0.8, period: 5 },
      { x: 216, y: 3.95, width: 14.5, seesaw: true },
    ],
    crates: [[135, 0.85], [136.1, 0.85], [244, 0.85], [245.1, 0.75], [244.5, 1.85], [340, 0.85]],
    hazards: [{ x: 279, y: 6.2, radius: 1.6, speed: 1.4 }],
    signs: [
      { x: 39, y: 1.4, text: "OLD RAIL CROSSING" },
      { x: 101, y: 2.5, text: "LIFT OFF / CHASE THE RING" },
      { x: 199, y: 4, text: "SEESAW / KEEP YOUR BALANCE" },
      { x: 258, y: 1.8, text: "BRAKE / LOW CLEARANCE" },
      { x: 306, y: 0.4, text: "THE QUARRY TRIPLES" },
      { x: 372, y: 1.5, text: "SEND IT INTO THE BOWL" },
    ],
  },
  {
    id: "devils-backbone", name: "Devil’s Backbone", subtitle: "A little closer to the sky",
    difficulty: "HARD", distance: "550 M", start: [6, 0], finish: 550, par: 68,
    description: "Deep bowls, hanging ridgelines, and seven committed canyon flights. Choose the high road and land something worth remembering.",
    terrain: [
      [[-30, 0], [6, 0], [14, 0], [20, 1.5], [26, 0.1], [32, 3], [38, -0.8], [46, 3.4], [53, 6], [60, 9.2]],
      [[72, 3.5], [78, 2.8], [86, 0.3], [94, -0.8], [101, 0.5], [108, 2.4], [114, 4.9], [121, 7.6]],
      // Ride the high shelf, or brake before the lip and drop to the lower road.
      [[125, -1.6], [136, 1.5], [144, 1.5], [153, 3.4], [161, 4.5], [169, 4.5]],
      [[183, 4.5], [191, 4.5], [199, 1.1], [206, 0], [214, 1.6], [222, 0], [230, 3.1], [238, 5.8]],
      [[250, 0.3], [258, 0.3], [264, 0.3], [274, 3], [280, 5.3], [286, 6.8]],
      [[298, 1.7], [305, 1.7], [312, 3.7], [319, 4.2], [326, 1.3], [333, 0.2], [341, 0.2], [348, 3.2], [355, 5.4]],
      [[364, 0.2], [375, 1.1], [384, 4.5], [392, 4.5]],
      [[408, 4.5], [415, 4.5], [424, 0.5], [432, -1], [440, 0.4], [448, 4.1], [454, 6.8]],
      [[467, 1.3], [474, 1.3], [480, 1.3], [488, 2.5], [494, 0.3], [500, 3.4], [506, 5.2]],
      [[514, 0.3], [524, 0], [531, 2.1], [537, 0.4], [545, 0], [552, 0], [578, 0]],
    ],
    fuel: [[19, 2.2], [42, 2.4], [87, 1.9], [110, 4.5], [145, 4.3], [164, 5.9], [199, 2.7], [227, 3], [254, 1.7], [304, 3.1], [335, 1.6], [371, 2.5], [411, 5.8], [442, 2.6], [475, 2.7], [520, 1.6]],
    rings: [[66, 11], [125, 9.8], [459, 9.2]],
    checkpoints: [[101, 0.5], [258, 0.3], [337, 0.2], [474, 1.3]],
    platforms: [
      { x: 176, y: 4.35, width: 14.5 },
      { x: 134, y: 4.8, width: 18, travel: 0.65, period: 4.5 },
      { x: 400, y: 4.35, width: 16.5, seesaw: true },
    ],
    crates: [[258, 0.85], [259.1, 0.85], [336, 0.75], [337.1, 0.75], [474, 1.85]],
    hazards: [{ x: 327, y: 5.5, radius: 1.5, speed: -1.15 }],
    signs: [
      { x: 46, y: 3.4, text: "THE SKYLINE / COMMIT" },
      { x: 113, y: 4.5, text: "HIGH ROAD / LOW ROAD" },
      { x: 211, y: 1.1, text: "CANYON DOUBLES" },
      { x: 309, y: 2.8, text: "BRAKE / WORKING MACHINERY" },
      { x: 383, y: 4.2, text: "THE BALANCING ACT" },
      { x: 443, y: 1.9, text: "ONE FOR THE STORYBOOK" },
      { x: 489, y: 2.3, text: "BRING IT HOME" },
    ],
  },
];

export const TEST_LEVEL: Level = {
  id: "proving-grounds", name: "Proving Grounds", subtitle: "Learn it. Send it. Repeat.",
  difficulty: "PRACTICE", distance: "180 M", start: [6, 0], finish: 180, par: 25,
  description: "An open workshop for your riding. Flat ground, bumps, a steep climb, two jumps, and a narrow landing.",
  terrain: [
    [[-30, 0], [30, 0], [33, 0.3], [36, 0], [39, 0.5], [42, 0], [49, 0], [57, 4.5], [63, 4.5], [73, 0], [81, 0], [88, 2.5]],
    [[94, 0], [106, 0], [119, 5.8]],
    [[136, 0], [150, 0], [158, 2], [167, 0], [205, 0]],
  ],
  fuel: [[25, 1.4], [48, 1.5], [60, 5.9], [84, 2], [100, 1.4], [124, 7], [147, 1.4], [168, 1.5]],
  rings: [[91, 4.2], [126, 6.5]],
  checkpoints: [[99, 0]],
  platforms: [{ x: 134, y: 1.7, width: 6 }],
  crates: [[154, 1.5]], hazards: [],
  signs: [
    { x: 16, y: 0, text: "FLAT / WHEELIE TEST" },
    { x: 48, y: 0, text: "SUSPENSION / CLIMB" },
    { x: 104, y: 0, text: "BIG AIR / LAND YOUR TRICKS" },
  ],
};

/** Cubic Hermite terrain keeps the ridgeline smooth without flattening takeoff lips. */
export function sampleTerrain(points: Point[]): Point[] {
  const result: Point[] = [];
  const slope = (i: number) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  for (let i = 0; i < points.length - 1; i++) {
    const [x, y] = points[i], [nx, ny] = points[i + 1];
    const dx = nx - x, count = Math.ceil(dx / 0.5);
    const m0 = slope(i) * dx, m1 = slope(i + 1) * dx;
    for (let j = 0; j < count; j++) {
      const t = j / count, t2 = t * t, t3 = t2 * t;
      result.push([x + dx * t, (2 * t3 - 3 * t2 + 1) * y + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * ny + (t3 - t2) * m1]);
    }
  }
  result.push(points[points.length - 1]);
  return result;
}
