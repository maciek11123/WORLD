// ─────────────────────────────────────────────────────────────────────────────
// Heightfield — the single source of truth for the infinite terrain.
//
// terrainHeight(x, z) is a pure, deterministic function of WORLD coordinates:
// any chunk, any prop and the walk controller all sample the same function, so
// chunk borders line up exactly and nothing ever has to be stored or synced.
//
// The shape comes from a "continentalness" channel: a very low-frequency,
// domain-warped fbm remapped through a spline of control points —
//
//   c ≈ 0.0        deep water basins (sea / big lakes)
//   c ≈ 0.44–0.52  the shore band: wide, gentle beaches around y = 0
//   c ≈ 0.52–0.68  plains: low rolling ground just above the water
//   c ≈ 0.68–1.0   hills: the detail noise is amplified here as well
//
// Sea level is y = 0 (the WaterFloor plane sits at −0.1). On top of the spline:
// medium + fine detail noise (scaled up over hills, faded out under water so
// basins stay smooth), and a separate low-frequency "lake" mask that sinks
// patches of plains below sea level — inland lakes with their own shores.
// ─────────────────────────────────────────────────────────────────────────────

/** Where the WaterFloor plane is placed. */
export const WATER_LEVEL = -0.1;

/** World offset baked into every sample so that (0, 0) — the spawn — lands on
 *  low plains with a shoreline ~70 u away and hills within ~350 u (found by
 *  scanning the noise field offline). Change these to "reroll" the spawn. */
const SPAWN_X = -40;
const SPAWN_Z = -160;

function fract(n: number) {
  return n - Math.floor(n);
}
function hash(x: number, y: number) {
  return fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);
}
function noise2D(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fract(x);
  const fy = fract(y);
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + ux * (b - a) + uy * (c - a) + ux * uy * (a - b - c + d);
}
function fbm(x: number, y: number, octaves = 4) {
  let v = 0.0;
  let amp = 0.5;
  let norm = 0.0;
  let sx = x;
  let sy = y;
  for (let i = 0; i < octaves; i++) {
    v += amp * noise2D(sx, sy);
    norm += amp;
    sx *= 2.0;
    sy *= 2.0;
    amp *= 0.5;
  }
  return v / norm; // normalized to ~[0, 1], centred on 0.5
}

function clamp01(n: number) {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}
function smoothstep(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Continentalness → base height. Smooth (cubic) interpolation between control
 *  points; the flat-ish segment around c = 0.5 is what makes the shores WIDE. */
const SHAPE: [number, number][] = [
  [0.0, -9.0], // open water floor
  [0.34, -5.0],
  [0.44, -1.4], // approaching the shore
  [0.5, 0.35], // shoreline
  [0.58, 1.3], // low plains
  [0.68, 2.6],
  [0.8, 5.5], // foothills
  [0.9, 10.0],
  [1.0, 15.0], // hilltops
];

function shape(c: number): number {
  if (c <= SHAPE[0][0]) return SHAPE[0][1];
  for (let i = 1; i < SHAPE.length; i++) {
    if (c <= SHAPE[i][0]) {
      const [a, ha] = SHAPE[i - 1];
      const [b, hb] = SHAPE[i];
      let t = (c - a) / (b - a);
      t = t * t * (3 - 2 * t);
      return ha + (hb - ha) * t;
    }
  }
  return SHAPE[SHAPE.length - 1][1];
}

/** Continentalness channel alone (0..1) — exposed for biome-style decisions
 *  (e.g. tree/flower placement rules) without paying for the full height. */
export function continentalness(wx0: number, wz0: number): number {
  const x = wx0 + SPAWN_X;
  const z = wz0 + SPAWN_Z;
  // Domain warp: bends the coastlines so they don't read as blobby noise.
  const wx = x + 60 * (fbm(x * 0.006 + 37.7, z * 0.006 + 11.2, 3) - 0.5);
  const wz = z + 60 * (fbm(x * 0.006 + 81.3, z * 0.006 + 57.9, 3) - 0.5);
  const c = fbm(wx * 0.0028, wz * 0.0028, 4);
  // fbm rarely reaches its extremes — stretch it back out so the full spline
  // range (deep water … hilltops) actually occurs in the world.
  return clamp01((c - 0.5) * 1.9 + 0.5);
}

export function terrainHeight(wx0: number, wz0: number): number {
  const c = continentalness(wx0, wz0);
  const x = wx0 + SPAWN_X;
  const z = wz0 + SPAWN_Z;

  const land = smoothstep(0.45, 0.58, c); // 0 under water, 1 on land
  const hills = smoothstep(0.64, 0.84, c); // 1 in hill country

  let h = shape(c);

  // Medium detail — rolling ground. Amplified over the hills, mostly faded out
  // under water so the basins stay smooth and readable through the surface.
  h +=
    (fbm(x * 0.02 + 9.1, z * 0.02 + 3.7, 4) - 0.5) *
    (1.5 + 9.0 * hills) *
    (0.3 + 0.7 * land);

  // Fine detail — breaks up the plains at walking distance.
  h += (fbm(x * 0.075 + 4.9, z * 0.075 + 8.4, 3) - 0.5) * 0.55 * land;

  // Inland lakes: a separate low-frequency mask sinks patches of the plains
  // below sea level. Restricted to mid-continentalness so it never punches
  // holes into the hills or doubles up on the open sea.
  const lk = fbm(x * 0.0045 + 211.7, z * 0.0045 + 94.3, 3);
  const lakeMask =
    smoothstep(0.36, 0.28, lk) * smoothstep(0.5, 0.6, c) * (1 - hills * 0.9);
  if (lakeMask > 0.001) {
    const bed = -2.6 + (fbm(x * 0.03 + 77.7, z * 0.03 + 13.1, 2) - 0.5) * 0.8;
    h = h * (1 - lakeMask) + Math.min(h, bed) * lakeMask;
  }

  return h;
}

/** Forest clumping channel (0..1): trees only spawn where this is high, so
 *  they gather into woods with clearings instead of an even sprinkle. */
export function forestNoise(x: number, z: number): number {
  return fbm((x + SPAWN_X) * 0.013 + 555.5, (z + SPAWN_Z) * 0.013 + 222.3, 3);
}

/** Analytic-ish normal from central differences of the height function. Because
 *  both sides of a chunk border evaluate the same function, normals (and thus
 *  lighting) are seamless across chunks — no shared-vertex bookkeeping needed. */
export function terrainNormal(
  x: number,
  z: number,
  out: { x: number; y: number; z: number },
  heightScale = 1,
  eps = 0.5,
) {
  const hL = terrainHeight(x - eps, z) * heightScale;
  const hR = terrainHeight(x + eps, z) * heightScale;
  const hD = terrainHeight(x, z - eps) * heightScale;
  const hU = terrainHeight(x, z + eps) * heightScale;
  let nx = -(hR - hL) / (2 * eps);
  const ny = 1;
  let nz = -(hU - hD) / (2 * eps);
  const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
  nx *= inv;
  nz *= inv;
  out.x = nx;
  out.y = ny * inv;
  out.z = nz;
  return out;
}
