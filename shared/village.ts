/** Coordinates are metres. +z is south. Both the server and the scene use this plan. */
export const WORLD_BOUNDS = { minX: -66, maxX: 66, minZ: -61, maxZ: 57 };
export const PAGODA = { x: 45, z: -38, radius: 7 };
export const MOONLIGHT = { x: 29, z: 45, radius: 10 };
export const BAMBOO = { x: -46, z: -34, radius: 13 };
export const LOTUS_LAKE = { x: 50, z: 32, rx: 9, rz: 5 };
export type VillagePoint = readonly [number, number];
export type Footprint = { x: number; z: number; hx: number; hz: number; height?: number };
export const OUTER_LANDMARKS = [
  { id: 'entrance', name: 'Tam quan', x: 0, z: 42 },
  { id: 'wishes', name: 'Vườn đèn nguyện', x: 38, z: 17 },
  { id: 'reflection', name: 'Sân chiêm nghiệm', x: 47, z: -6 },
  { id: 'pagoda', name: 'Bảo tháp', x: PAGODA.x, z: PAGODA.z + PAGODA.radius },
  { id: 'moonlight', name: 'Sân Trăng', x: MOONLIGHT.x, z: MOONLIGHT.z },
  { id: 'bamboo', name: 'Trúc lâm', x: BAMBOO.x, z: BAMBOO.z },
  { id: 'mountain', name: 'Đình Vọng Sơn', x: -9, z: -54 },
  { id: 'stone', name: 'Vườn đá', x: -16, z: -32 },
  { id: 'cherry', name: 'Đồi hoa anh đào', x: -43, z: 36 },
  { id: 'tea', name: 'Trà đình', x: -52, z: 6 },
  { id: 'lake', name: 'Cầu Liên Hoa', x: LOTUS_LAKE.x, z: LOTUS_LAKE.z },
] as const;

// The lantern walk follows the eastern valley; the high northern route links the two lookouts.
export const VILLAGE_PATHS: VillagePoint[][] = [
  [
    [0, 27],
    [0, 42],
    [0, 51],
  ],
  [
    [0, 42],
    [11, 42],
    [19, 47],
    [29, 45],
    [39, 43],
    [50, 39],
    [50, 32],
    [50, 24],
    [44, 19],
    [38, 17],
  ],
  [
    [22, 20],
    [30, 19],
    [38, 17],
    [39, 8],
    [44, 2],
    [47, -6],
    [47, -18],
    [45, -25],
    [45, -31],
  ],
  [
    [45, -45],
    [37, -50],
    [25, -49],
    [14, -54],
    [2, -51],
    [-9, -54],
    [-20, -51],
    [-31, -45],
    [-37, -44],
    [-46, -34],
  ],
  [
    [-46, -34],
    [-51, -28],
    [-47, -19],
    [-52, -9],
    [-52, 6],
    [-48, 14],
    [-50, 24],
    [-43, 36],
    [-31, 39],
    [-22, 36],
    [-12, 42],
    [0, 42],
  ],
  [
    [-21, 20],
    [-31, 20],
    [-39, 13],
    [-52, 6],
  ],
  [
    [-23, -14],
    [-29, -18],
    [-33, -25],
    [-40, -28],
    [-46, -34],
  ],
  [
    [-23, -14],
    [-23, -23],
    [-16, -32],
    [-11, -40],
    [-9, -54],
  ],
];
export function terrainHeight(_x: number, z: number) {
  // Two shallow terraces, with level pads under the pagoda, summit and bamboo retreat.
  const rise = (from: number, span: number) => Math.min(1, Math.max(0, (-z - from) / span));
  return rise(22, 8) * 1.6 + rise(45, 7) * 1.8;
}
export function bridgeHeight(x: number, z: number) {
  if (Math.abs(x - LOTUS_LAKE.x) > 1.16 || Math.abs(z - LOTUS_LAKE.z) >= 6.8) return 0;
  return 0.72 * Math.cos(((z - LOTUS_LAKE.z) / 6.8) * Math.PI * 0.5);
}
export function inLake(x: number, z: number, radius: number) {
  return (
    ((x - LOTUS_LAKE.x) / (LOTUS_LAKE.rx + radius)) ** 2 +
      ((z - LOTUS_LAKE.z) / (LOTUS_LAKE.rz + radius)) ** 2 <
      1 && Math.abs(x - LOTUS_LAKE.x) > 1.16 - radius
  );
}
export function recordSlot(kind: 'wish' | 'reflection', slot: number) {
  if (kind === 'wish') {
    return { x: slot < 12 ? 34.8 : 41.2, y: 2.75, z: 12.6 + (slot % 12) * 0.95 };
  }
  return { x: 42.4 + (slot % 6) * 1.85, y: 0.13, z: -11 + Math.floor(slot / 6) * 2.05 };
}
export const PAVILIONS = [
  { x: -9, z: -54, w: 9, d: 6.8 },
  { x: -52, z: 6, w: 8.5, d: 6.2 },
  { x: 61, z: 31, w: 5, d: 5 },
];
export const CHERRIES: VillagePoint[] = [
  [-47, 33],
  [-37, 31],
  [-49, 40],
  [-40, 43],
  [-53, 26],
  [-34, 37],
];
export const ROCKS = [
  { x: -21, z: -33, size: 1.8 },
  { x: -19, z: -34.6, size: 0.85 },
  { x: -13, z: -30, size: 1.35 },
  { x: -11.5, z: -30.3, size: 0.7 },
  { x: -19.6, z: -28.7, size: 0.6 },
  { x: 57, z: 26.5, size: 1.75 },
  { x: 59.2, z: 27.1, size: 1.15 },
];
function trailDistance(x: number, z: number, a: VillagePoint, b: VillagePoint) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
function nearRoute(x: number, z: number) {
  return VILLAGE_PATHS.some((path) => path.some((a, i) => i && trailDistance(x, z, path[i - 1], a) < 2.4));
}
function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function pineWoods() {
  const random = seeded(1814),
    trees: { x: number; z: number; s: number }[] = [];
  for (let i = 0; i < 410; i++) {
    const x = random() * 143 - 71.5,
      z = random() * 127 - 65,
      s = 0.82 + random() * 1.35;
    if (
      (Math.abs(x) < 31 && z > -24 && z < 32) ||
      nearRoute(x, z) ||
      OUTER_LANDMARKS.some((p) => Math.hypot(x - p.x, z - p.z) < 11) ||
      Math.hypot(x - PAGODA.x, z - PAGODA.z) < 11 ||
      (x > 30 && z > -15 && z < 41) ||
      (x < -33 && z > 25 && z < 45) ||
      (x > -30 && x < -6 && z > 22 && z < 44) ||
      (Math.abs(x - BAMBOO.x) < 14 && Math.abs(z - BAMBOO.z) < 12) ||
      trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 2.4)
    )
      continue;
    trees.push({ x, z, s });
  }
  return trees;
}
export const PINES = pineWoods();
function bambooGrove() {
  const random = seeded(282),
    stems: { x: number; z: number; h: number }[] = [];
  for (let i = 0; i < 200; i++) {
    const x = BAMBOO.x + (random() - 0.5) * 25,
      z = BAMBOO.z + (random() - 0.5) * 18;
    const h = 3.5 + random() * 3.5;
    if (
      nearRoute(x, z) ||
      Math.hypot(x + 49, z + 36) < 2 ||
      Math.hypot(x + 43, z + 33) < 2 ||
      stems.some((stem) => Math.hypot(stem.x - x, stem.z - z) < 1.9)
    )
      continue;
    stems.push({ x, z, h });
  }
  return stems;
}
export const BAMBOO_STEMS = bambooGrove();
export const BENCHES: VillagePoint[] = [
  [-49, -36],
  [-45, 38],
  [58, 36],
  [6, 44],
  [37, -50],
  [-49, 8],
  [-9, -56],
];
export const OUTER_OBSTACLES: Footprint[] = [
  { ...PAGODA, hx: 3.8, hz: 3.8, height: 11 },
  ...PAVILIONS.flatMap((p) =>
    [-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => ({
        x: p.x + sx * p.w * 0.4,
        z: p.z + sz * p.d * 0.38,
        hx: 0.2,
        hz: 0.2,
        height: 3.4,
      })),
    ),
  ),
  ...[-6.8, -3.5, 3.5, 6.8].map((x) => ({ x, z: 43.6, hx: 0.38, hz: 0.38, height: 5 })),
  { x: 3.5, z: 40.4, hx: 0.13, hz: 0.13, height: 2.2 },
  { x: -54.3, z: 4, hx: 1.1, hz: 0.46, height: 0.85 },
  ...[23.2, 34.8].map((x) => ({ x, z: 41.3, hx: 0.18, hz: 0.18, height: 3.8 })),
  ...[
    [33, 12],
    [43, 24],
    [40, -11],
    [54, -11],
    [40, -3],
    [54, -3],
  ].map(([x, z]) => ({ x, z, hx: 0.32, hz: 0.32, height: 1 })),
  ...[34.8, 41.2].flatMap((x) => [12.1, 18.0, 23.7].map((z) => ({ x, z, hx: 0.15, hz: 0.15, height: 3.3 }))),
  ...CHERRIES.map(([x, z]) => ({ x, z, hx: 0.42, hz: 0.42, height: 3 })),
  ...ROCKS.map(({ x, z, size }) => ({ x, z, hx: size, hz: size * 0.75, height: size * 1.4 })),
  ...BENCHES.map(([x, z]) => ({ x, z, hx: 1.4, hz: 0.34, height: 0.6 })),
  ...PINES.map(({ x, z, s }) => ({ x, z, hx: 0.24 * s, hz: 0.24 * s, height: 4 * s })),
  ...BAMBOO_STEMS.map(({ x, z, h }) => ({ x, z, hx: 0.08, hz: 0.08, height: h })),
  ...[-1, 1].flatMap((side) =>
    [-3.6, 0, 3.6].map((dz) => ({
      x: LOTUS_LAKE.x + side * 1.16,
      z: LOTUS_LAKE.z + dz,
      hx: 0.07,
      hz: 1.8,
      height: 1.4,
    })),
  ),
];
