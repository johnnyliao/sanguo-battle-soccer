// Deterministic engraved PBR atlas for the procedural ornate armour (roblox/src/client/gearOrnate.ts).
// Usage: node tools/make-ornate-textures.mjs <outDir> [--palette tortoise_red]
// Writes color/normal/metal/rough .png, 1024 x 1024. Horizontal strips that tile in U; the pixel rows are STRIPS in gearOrnate.ts.
//   gold 0-62 | dgold 62-85 dark bronze | hi 85-106 bevel highlight | steel 106-160 | fil 160-288 cloud scroll on enamel | red 288-672 wave-engraved lacquer
//   inlay 672-864 black lacquer with a gold inlaid frame | lam 864-928 one row of lamellar plates | plain 928-952 | gem 952-984 | black 984-1024
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
const out = process.argv[2];
const PALETTES = {
  tortoise_red: { gold: [206, 160, 78], goldDeep: [118, 84, 42], enamel: [92, 8, 14], lacquer: [168, 14, 20], lacquerDark: [92, 4, 10], iron: [66, 20, 26], lace: [150, 16, 22], cloth: [160, 16, 22], black: [34, 20, 21] },
  // Blue tier: no gold anywhere. Trim is cool polished silver, fields are navy lacquer, gems are dark sapphire.
  tortoise_blue: {
    gold: [196, 204, 218], goldDeep: [96, 104, 120], hi: [250, 252, 255], enamel: [14, 26, 62], lacquer: [40, 80, 168], lacquerDark: [14, 30, 80], plain: [18, 36, 88], iron: [26, 36, 60], lace: [44, 84, 172], cloth: [34, 62, 138], capeCloth: [34, 62, 138], black: [20, 22, 30],
    sky: [[0, [244, 247, 252]], [0.15, [232, 236, 244]], [0.25, [222, 228, 238]], [0.5, [198, 206, 220]], [0.75, [160, 168, 184]], [0.9, [126, 134, 150]], [1, [104, 112, 128]]],
    gem: [[8, 18, 52], [40, 92, 200], [176, 204, 255]], lamBack: [8, 10, 22], capeDark: [12, 22, 56], capeWave: [28, 50, 110], capeBand: [14, 22, 52],
  },
  // White tier: plain craft. Trim is dark forged iron, the field strip is tan leather with a faint tortoise emboss, plain is
  // unbleached linen with a stitch line, black is dark oiled leather. No bright metal, no saturated colour.
  tortoise_white: {
    gold: [104, 102, 98], goldDeep: [56, 54, 52], hi: [150, 146, 138], enamel: [60, 50, 40], lacquer: [150, 116, 78], lacquerDark: [104, 78, 50], iron: [70, 66, 60], lace: [120, 100, 76], cloth: [190, 180, 158], black: [58, 44, 34],
    sky: [[0, [150, 147, 140]], [0.15, [138, 135, 129]], [0.25, [128, 125, 120]], [0.5, [108, 105, 100]], [0.75, [84, 82, 78]], [0.9, [66, 64, 61]], [1, [56, 54, 52]]],
    gem: [[40, 38, 36], [90, 86, 80], [150, 146, 138]], plain: [196, 184, 160], leatherField: true, stitch: [92, 72, 50], inlayLeather: [34, 60, 64],
  },
  // Grey Wolf legendary: cold blue-grey steel engraved with claw marks, silver trim, swept wind lines, grey fur, crimson cloth, ice-blue gems.
  // Own strip layout (WOLF_STRIPS in gearOrnate.ts): red 290-542 = engraved steel plate, fur 546-670.
  wolf_red: {
    wolf: true, gm: 0.92, gr: 0.2,
    gold: [204, 212, 226], goldDeep: [96, 106, 128], hi: [255, 255, 255], enamel: [18, 22, 32], lacquer: [152, 166, 188], lacquerDark: [34, 40, 56],
    plain: [150, 14, 28], iron: [112, 124, 144], lace: [140, 12, 22], black: [30, 29, 33], lamBack: [10, 12, 18],
    sky: [[0, [255, 255, 255]], [0.15, [244, 248, 254]], [0.25, [228, 234, 246]], [0.5, [192, 202, 220]], [0.75, [142, 154, 176]], [0.9, [106, 116, 138]], [1, [86, 94, 114]]],
    gem: [[8, 26, 54], [70, 160, 232], [226, 246, 255]], capeCloth: [172, 30, 42],
  },
};
const pi = process.argv.indexOf('--palette');
const P = PALETTES[pi > 0 ? process.argv[pi + 1] : 'tortoise_red'];
const N = 1024, H = new Float32Array(N * N), C = Buffer.alloc(N * N * 3), M = new Float32Array(N * N), R = new Float32Array(N * N);
const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const mul = (a, k) => a.map((x) => x * k);
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const G = 64, lat = new Float32Array(G * G).map(() => rnd());
function noise(x, y, p) { // value noise; p cells across the texture (divides 64)
  const fx = (x / N) * p, fy = (y / N) * p, ix = Math.floor(fx), iy = Math.floor(fy), a = sm(0, 1, fx - ix), b = sm(0, 1, fy - iy);
  const g = (i, j) => lat[((j % p + p) % p % G) * G + ((i % p + p) % p % G)];
  return (g(ix, iy) * (1 - a) + g(ix + 1, iy) * a) * (1 - b) + (g(ix, iy + 1) * (1 - a) + g(ix + 1, iy + 1) * a) * b;
}
const set = (x, y, c, h, m, r) => { const i = y * N + x; for (let k = 0; k < 3; k++) C[i * 3 + k] = cl(c[k], 0, 255); H[i] = h; M[i] = m; R[i] = r; };
const goldAt = (x, y, k = 1) => mul(P.gold, k);
// ---- gold: one warm hue, light to mid (gearOrnate.ts picks the row by surface direction); dgold = dark antique trim for secondary edges
const gi = process.argv.indexOf('--goldmetal'), GM = gi > 0 ? +process.argv[gi + 1] : P.gm ?? 0.72, ri = process.argv.indexOf('--goldrough'), GR = ri > 0 ? +process.argv[ri + 1] : P.gr ?? 0.48;
const SKY = P.sky ?? [[0, [226, 198, 134]], [0.15, [222, 188, 116]], [0.25, [218, 180, 102]], [0.5, [206, 164, 84]], [0.75, [172, 132, 62]], [0.9, [140, 104, 50]], [1, [120, 88, 44]]];
const goldSky = (v) => { for (let i = 1; i < SKY.length; i++) if (v <= SKY[i][0]) return mix(SKY[i - 1][1], SKY[i][1], (v - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0])); return SKY[6][1]; };
for (let y = 0; y < 62; y++) for (let x = 0; x < N; x++) set(x, y, goldSky(cl((y - 6) / 50)), 0, GM, GR);
for (let y = 62; y < 85; y++) for (let x = 0; x < N; x++) set(x, y, P.goldDeep, 0, GM, GR + 0.15);
for (let y = 85; y < 106; y++) for (let x = 0; x < N; x++) set(x, y, P.hi ?? [234, 210, 154], 0, GM, GR);
// ---- steel: dark flat, hard bevel line, bright cutting edge (v 0.7 on)
for (let y = 106; y < 160; y++) for (let x = 0; x < N; x++) { const v = (y - 110) / 46, e = sm(0.67, 0.7, v); set(x, y, mix(mul([104, 110, 124], 0.85 + 0.4 * v + 0.08 * (noise(x, y, 16) - 0.5)), [238, 242, 250], e), 0, 0.5, 0.28 - 0.1 * e); }
// ---- cloud scroll (256 px tile): distance to a wave with paired spirals
const T = 256, D = new Float32Array(T * T).fill(1e9), pts = [];
const line = (f, n, w) => { for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); pts.push([x, y, typeof w === 'function' ? w(i / n) : w]); } };
line((t) => [t * 256, 128 + 34 * Math.sin(t * 2 * Math.PI)], 260, 7);
for (const [cx, sx, sy] of [[64, 1, 1], [192, 1, -1]]) {
  const y0 = 128 + 34 * sy;
  for (const m of [1, -1]) line((t) => { const a = t * 3.6 * Math.PI, r = 38 * (1 - t) + 5; return [cx + m * (r * Math.cos(a) + 2) * (m > 0 ? 1 : 1) + m * 2, y0 - sy * (58 + r * Math.sin(a) * 1) + (m > 0 ? 0 : sy * 0)]; }, 240, (t) => 6 - 2.5 * t);
  for (const [dx, dy] of [[0, 0], [-52, 30], [52, 30]]) line(() => [cx + dx, y0 + sy * (26 + dy)], 1, 9);
  for (const m of [1, -1]) line((t) => { const a = -0.5 * Math.PI + t * 2.6 * Math.PI, r = 24 * (1 - t) + 3; return [cx + 64 + m * (26 + r * Math.cos(a)), 128 + sy * (62 + r * Math.sin(a))]; }, 160, (t) => 4.5 - 1.5 * t);
}
for (const [px, py, w] of pts) for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) {
  const x = Math.round(px) + dx, y = Math.round(py) + dy; if (y < 0 || y >= T) continue;
  const xx = ((x % T) + T) % T, d = Math.hypot(x - px, y - py) - w; if (d < D[y * T + xx]) D[y * T + xx] = d;
}
for (let y = 160; y < 288; y++) for (let x = 0; x < N; x++) {
  const ty = (y - 160) * 2, tx = (x * 2) % T; let d = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) d += D[(ty + b) * T + tx + a] / 4;
  const edge = Math.min(ty, 254 - ty), s = 1 - sm(-2, 2, d), dome = s * (3 + 4 * cl(-d / 6)), b = 1 - sm(12, 17, edge), k = Math.max(s, b);
  const shade = 0.5 + 0.5 * sm(1, 12, d);
  set(x, y, mix(mul(mix(P.goldDeep, P.enamel, 0.6), shade), goldAt(x, y, 0.8 + 0.4 * cl(-d / 5)), k), Math.max(dome, b * 6) * 0.9, 0.15 + (GM - 0.15) * k, 0.5 - (0.5 - GR) * k);
}
// ---- hexagon-engraved lacquer
function hexEdge(px, py, S) {
  const q = (Math.sqrt(3) / 3 * px - py / 3) / S, r = (2 / 3 * py) / S; let x = q, z = r, y = -x - z, rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
  const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
  const lx = px - S * Math.sqrt(3) * (rx + rz / 2), ly = py - S * 1.5 * rz;
  return S * Math.sqrt(3) / 2 - Math.max(Math.abs(lx), Math.abs(lx / 2 + ly * Math.sqrt(3) / 2), Math.abs(lx / 2 - ly * Math.sqrt(3) / 2));
}
// sea waves (seigaiha), tone on tone: ringed scales 128 px wide, rows 32 px apart, lower rows in front
if (P.leatherField) for (let y = 288; y < 672; y++) for (let x = 0; x < N; x++) {
  // tan leather: pebble grain, a soft mottle, and a pressed tortoise-shell hex: darker tooled seams, each face gently domed
  const g = 0.5 * noise(x, y, 64) + 0.3 * noise(x * 3.1, y * 3.1, 64) + 0.2 * noise(x * 7.3, y * 7.3, 64), mot = noise(x, y, 8);
  const pore = noise(x * 13, y * 13, 64), e = hexEdge(x, y - 288, 1024 / 8 / Math.sqrt(3)), seam = 1 - sm(1.5, 6, e), face = sm(4, 40, e);
  const c = mix(mul(P.lacquer, 0.8 + 0.2 * mot + 0.22 * (g - 0.5) + 0.1 * face - 0.08 * sm(0.6, 0.85, pore)), P.lacquerDark, 0.42 * seam);
  set(x, y, c, 2.2 * g + 0.8 * pore - 2.4 * seam + 2 * face, 0.02, 0.6 + 0.14 * g + 0.08 * seam);
}
else for (let y = 288; y < 672; y++) for (let x = 0; x < N; x++) {
  const WR = 64, rh = 32, yy = y - 288; let d = -1;
  for (let k = Math.floor(yy / rh) + 2; k >= Math.floor(yy / rh) - 1; k--) { const cy = k * rh + 32, ox = k & 1 ? WR : 0, cx = Math.round((x - ox) / 128) * 128 + ox, q = Math.hypot(x - cx, yy - cy); if (q < WR && yy <= cy) { d = q; break; } }
  let g = 0, dome = 0; if (d >= 0) { for (const [r0, w] of [[62, 3.2], [49, 1.8], [36, 1.8], [23, 1.8]]) g = Math.max(g, (1 - sm(w * 0.5, w * 0.5 + 1.6, Math.abs(d - r0))) * (r0 > 60 ? 1 : 0.7)); dome = 1 - d / 64; }
  const tone = 0.94 + 0.16 * (d / 64) + 0.07 * (noise(x, y, 16) - 0.5);
  set(x, y, mix(mul(P.lacquer, tone), P.lacquerDark, 0.62 * g), -3.2 * g + 3 * (d / 64) + 0.4 * noise(x, y, 64), 0.1, 0.36 + 0.06 * noise(x, y, 32) + 0.25 * g);
}
// ---- black lacquer, one frame across the whole repeat: inset gold line along the bottom and sides, curled corners, cloud in the middle
{
  const w = N, h = 192, F = new Float32Array(w * h).fill(1e9);
  const dab = (px, py, rr) => { for (let y = Math.max(0, Math.floor(py - 12)); y < Math.min(h, py + 12); y++) for (let x = Math.max(0, Math.floor(px - 12)); x < Math.min(w, px + 12); x++) { const d = Math.hypot(x - px, y - py) - rr; if (d < F[y * w + x]) F[y * w + x] = d; } };
  const ln = (f, n, rr) => { for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); for (const q of [x, w - 1 - x]) dab(q, y, typeof rr === 'function' ? rr(i / n) : rr); } };
  const spiral = (cx, cy, r, a0, turns, s) => ln((t) => { const a = a0 + s * t * turns * 2 * Math.PI, q = r * (1 - 0.88 * t); return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; }, 400, (t) => 3.4 - 1.2 * t);
  const X0 = 58, Y0 = 152;
  ln((t) => [X0, t * (Y0 - 46)], 200, 3); ln((t) => [X0 + 60 + t * (330 - X0 - 60), Y0], 500, 3);
  ln((t) => [X0 + 60 * t * t, Y0 - 46 + 46 * (1 - (1 - t) * (1 - t))], 120, 3);
  spiral(X0 + 54, Y0 - 56, 30, Math.PI * 0.75, 1.6, 1); spiral(X0 + 112, Y0 - 24, 17, Math.PI * 0.5, 1.4, -1);
  ln((t) => [330 + t * 70, Y0 - 12 * Math.sin(t * Math.PI)], 150, 3); spiral(418, Y0 - 24, 24, Math.PI * 0.6, 1.6, -1); spiral(470, Y0 - 52, 34, Math.PI * 0.3, 1.7, 1);
  ln((t) => [418 + 94 * t, Y0 - 2 + 10 * Math.sin(t * Math.PI / 2)], 150, 3); ln((t) => [512 - 24 * Math.sin(t * Math.PI), Y0 - 96 + t * 30], 120, (t) => 2 + 2 * t);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = F[y * w + x], s = 1 - sm(-1, 1, d), e = hexEdge(x, y, 1024 / 16 / Math.sqrt(3)), g = (1 - sm(1, 3, e)) * 0.9 + 0.5 * (1 - sm(0.8, 2, Math.abs(e - 11)));
    const base = mul(P.black, (1.25 - 0.3 * y / h) * (1 - 0.4 * (1 - sm(1, 5, d))) * (1 + 0.55 * g));
    set(x, 672 + y, mix(base, goldAt(x, y, 0.95), s), s > 0.5 ? -1.2 + 1.2 * cl(-d / 3) : -1.8 * cl(g) * (1 - s) - 2.2 * (1 - sm(0, 3, d)), 0.08 + (GM - 0.08) * s, 0.38 + 0.2 * cl(g) * (1 - s) - 0.05 * s);
  }
}
// optional: the inlay strip becomes plain dyed leather (white tier: dark teal xuan for the belt and collar), stitched along both edges
if (P.inlayLeather) for (let y = 672; y < 864; y++) for (let x = 0; x < N; x++) {
  const g = 0.5 * noise(x, y, 64) + 0.5 * noise(x * 3.1, y * 3.1, 64), yy = y - 672, ed = Math.min(yy, 191 - yy);
  const st = (1 - sm(2.5, 4, Math.abs(ed - 22))) * (1 - sm(14, 18, Math.abs((x % 64) - 32)));
  const c = mix(mul(P.inlayLeather, (0.86 + 0.24 * g) * (0.8 + 0.2 * sm(0, 10, ed))), P.plain ?? P.gold, 0.6 * st);
  set(x, y, c, 1.4 * g - 1.5 * st - 2 * (1 - sm(0, 10, ed)), 0.02, 0.55 + 0.15 * g);
}
// ---- lamellar: one row of 64 px plates, round foot
for (let y = 864; y < 928; y++) for (let x = 0; x < N; x++) {
  const ly = y - 864, lx = (x % 64) - 32, inside = ly < 34 ? 30 - Math.abs(lx) : 30 - Math.hypot(lx, (ly - 34) * 1.02);
  const p = sm(-1, 1, inside), rim = p * (1 - sm(5, 7.5, inside));
  const lace = (1 - sm(2.5, 4, Math.abs(Math.abs(lx) - 10))) * sm(6, 9, ly) * (1 - sm(22, 25, ly)) * p;
  let c = mul(P.iron, 0.9 + 0.5 * (1 - ly / 64)); c = mix(c, goldAt(x, y, 0.95), rim); c = mix(c, P.lace, lace);
  c = mix(P.lamBack ?? [30, 6, 10], c, 0.25 + 0.75 * p); c = mul(c, 0.75 + 0.25 * sm(0, 14, ly));
  set(x, y, c, p * (4 + ly * 0.09) + rim * 2.5 + lace * 2, 0.3 * p * (1 - rim) + GM * rim - 0.2 * lace, 0.42 - 0.12 * rim + 0.25 * lace);
}
// ---- plain crimson lacquer
for (let y = 928; y < 952; y++) for (let x = 0; x < N; x++) {
  if (!P.stitch) { set(x, y, mul(P.plain ?? P.lacquer, 1.06 - 0.3 * cl((y - 932) / 16)), 0, 0.12, 0.3); continue; }
  // linen with a running stitch along the middle
  // 8 stitches per repeat (about 0.1 stud each on a plate rim), thick enough to read at arm's length
  const wv = 0.5 * noise(x * 9, y * 9, 64) + 0.5 * ((x + y) % 3 === 0 ? 1 : 0.6), st = (1 - sm(2.2, 3.6, Math.abs(y - 940))) * (1 - sm(36, 42, Math.abs((x % 128) - 64)));
  set(x, y, mix(mul(P.plain, 0.88 + 0.16 * wv), P.stitch, 0.85 * st), 0.6 * wv - 1.2 * st, 0, 0.85);
}
// ---- gem: dark girdle (v 0) to a bright table and catch-light (v 1)
for (let y = 952; y < 984; y++) for (let x = 0; x < N; x++) { const [g0, g1, g2] = P.gem ?? [[58, 0, 8], [214, 8, 26], [255, 150, 140]], v = cl((y - 956) / 24), c = v < 0.55 ? mix(g0, g1, sm(0, 0.55, v)) : mix(g1, g2, sm(0.62, 1, v)); set(x, y, c, 0, 0, 0.06); }
// ---- black lacquer
for (let y = 984; y < 1024; y++) for (let x = 0; x < N; x++) set(x, y, mul(P.black, 1.15 - 0.4 * (y - 984) / 40), 0, 0.05, 0.42);
// ---- Grey Wolf: own strips (they overwrite the tortoise ones above). Crisp distance-field line work, no noise blur.
// A set of three claw marks round (0, 0): signed distance (negative in the groove), in the units of s (mark length).
function clawMarks(x, y, s, ang) {
  const ca = Math.cos(ang), sa = Math.sin(ang); let d = 1e9;
  for (let i = -1; i <= 1; i++) {
    const L = s * (1 - 0.14 * Math.abs(i)), al = x * ca + y * sa + i * 0.06 * s, ac = -x * sa + y * ca - i * 0.2 * s, t = al / (L / 2);
    const w = 0.05 * s * Math.pow(cl(1 - t * t), 0.55) * (t < 0 ? 1 : 0.6 + 0.4 * cl(1 - t));
    d = Math.min(d, Math.max(Math.abs(ac - 0.12 * L * t * t) - w, (Math.abs(t) - 1) * L / 2));
  }
  return d;
}
/** Toroidal distance field W x Hf: stamp discs along curves, then sample bilinearly (wrapping). */
function field(W, Hf) {
  const F = new Float32Array(W * Hf).fill(1e9);
  const stamp = (px, py, w) => {
    const R = Math.ceil(w + 4);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = Math.round(px) + dx, y = Math.round(py) + dy, xx = ((x % W) + W) % W, yy = ((y % Hf) + Hf) % Hf, d = Math.hypot(x - px, y - py) - w;
      if (d < F[yy * W + xx]) F[yy * W + xx] = d;
    }
  };
  const poly = (f, n, w) => { for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); stamp(x, y, typeof w === 'function' ? w(i / n) : w); } };
  const at = (x, y) => {
    const fx = ((x % W) + W) % W, fy = ((y % Hf) + Hf) % Hf, ix = Math.floor(fx), iy = Math.floor(fy), a = fx - ix, b = fy - iy;
    const g = (i, j) => F[(((j % Hf) + Hf) % Hf) * W + (((i % W) + W) % W)];
    return (g(ix, iy) * (1 - a) + g(ix + 1, iy) * a) * (1 - b) + (g(ix, iy + 1) * (1 - a) + g(ix + 1, iy + 1) * a) * b;
  };
  return { stamp, poly, at };
}
const qb = (a, b, c, t) => [(1 - t) * (1 - t) * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) * (1 - t) * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]];
const spiralF = (cx, cy, r0, turns, dir, a0) => (t) => { const a = a0 + dir * t * turns * 2 * Math.PI, r = r0 * (1 - 0.82 * t); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
if (P.wolf) {
  const SILVER = [236, 241, 250], STEEL_HI = [172, 184, 206], STEEL_LO = [80, 92, 118], GROOVE = [30, 38, 58], ICE = [92, 186, 255];
  // Engraved line work of one cell of the plate pattern, in "field px" (400 per stud): fur-swirl spirals and sweeping fur strokes.
  const FW = 310, FH = 230, eng = field(FW, FH);
  eng.poly(spiralF(84, 78, 46, 1.65, 1, Math.PI * 1.1), 360, (t) => 3.2 - 1.2 * t);
  for (let k = 0; k < 4; k++) eng.poly((t) => qb([120 + 4 * k, 46 + 15 * k], [196 + 6 * k, 40 + 20 * k], [306, 150 + 16 * k], t), 220, (t) => 3.0 * (1 - 0.7 * t) + 0.5);
  eng.poly(spiralF(206, 196, 28, 1.45, -1, 0.2), 240, (t) => 2.8 - 1.0 * t);
  for (let k = 0; k < 3; k++) eng.poly((t) => qb([182 - 2 * k, 206 + 10 * k], [120, 196 + 18 * k], [28, 236 + 12 * k], t), 200, (t) => 2.8 * (1 - 0.7 * t) + 0.5);
  for (let k = 0; k < 3; k++) eng.poly((t) => qb([44 - 6 * k, 130 + 8 * k], [10, 160 + 10 * k], [-40, 150 + 18 * k], t), 120, (t) => 2.4 * (1 - 0.7 * t) + 0.4);
  // one pixel of engraved steel. g = groove, lit = bright lower wall, sh = dark upper wall
  // deep blued grooves, bright polished raised faces, a specular shoulder along each groove so the relief reads from afar
  const DEEP = [14, 28, 72];
  const engrave = (dAt, base, s) => {
    const W = 1.6, d0 = dAt(0) - W, g = 1 - sm(-s, s, d0), gU = 1 - sm(-s, s, dAt(-1) - W), gD = 1 - sm(-s, s, dAt(1) - W);
    const lit = cl(gU - g), sh = cl(gD - g) * 0.6, shoulder = sm(0, 1.2, d0) * (1 - sm(2, 6, d0));
    let c = mix(base, [252, 254, 255], 0.75 * shoulder); c = mix(c, DEEP, 0.96 * g); c = mix(c, [255, 255, 255], lit); c = mix(c, mul(DEEP, 1.3), sh);
    return { c, h: -3.2 * g + 0.8 * lit + 0.6 * shoulder, m: 0.95 - 0.6 * g, r: 0.16 + 0.5 * g - 0.08 * shoulder - 0.06 * lit };
  };
  // red: bright cold engraved steel plate (1024 px = 3.1 studs across, 252 rows = 1.15 studs down)
  const plateAt = (x, y, y0) => {
    const sx = (x / N) * 3.1 * 400, sy = ((y - y0) / 252) * 1.15 * 400, vv = cl((y - y0) / 252);
    const base = mix([206, 216, 234], [128, 140, 166], Math.pow(vv, 1.4) * 0.8);
    return engrave((o) => eng.at(sx, sy + o * 2.4), base, 1.1);
  };
  for (let y = 288; y < 544; y++) for (let x = 0; x < N; x++) { const e = plateAt(x, y, 290); set(x, y, e.c, e.h, e.m, e.r); }
  // fil: dark blued band with silver sweeping wind lines and bright rims (belt, brow band, lame edges)
  const T2 = 256, wind = field(T2, 128);
  for (let k = 0; k < 3; k++) wind.poly((t) => [t * 256, 32 + 32 * k + 9 * Math.sin(2 * Math.PI * t + k * 2.1)], 400, (t) => 1.6 + 1.6 * (0.5 + 0.5 * Math.sin(2 * Math.PI * t + k * 2.1 + 1.3)));
  for (let k = 0; k < 4; k++) wind.poly(spiralF(32 + 64 * k, 64 + (k % 2 ? 22 : -22), 16, 1.3, k % 2 ? 1 : -1, 0), 120, (t) => 2.2 - 1 * t);
  for (let y = 160; y < 288; y++) for (let x = 0; x < N; x++) {
    const py = y - 160, d = wind.at(x % T2, py), edge = Math.min(py, 127 - py), s = 1 - sm(-1, 1, d), b = 1 - sm(2.5, 4, edge), k = Math.max(s, b);
    const c = mix(mix(mul([44, 54, 78], 0.8 + 0.25 * sm(0, 8, d)), mul(SILVER, 0.92 + 0.12 * cl(-d / 2)), s), mul(SILVER, 0.6), b * (1 - s));
    set(x, y, c, Math.max(s * (2.5 + 2 * cl(-d / 2)), b * 4), 0.4 + 0.52 * k, 0.42 - 0.24 * k);
  }
  // steel (blade bevel and edge): polished bright steel, a crisp dark bevel line, then a white-ice cutting edge from v 0.7
  for (let y = 106; y < 160; y++) for (let x = 0; x < N; x++) {
    const v = (y - 110) / 46, line = (1 - sm(0.025, 0.04, Math.abs(v - 0.66))), e = sm(0.69, 0.72, v);
    let c = mix([206, 214, 230], [238, 242, 250], cl(v / 0.64)); c = mix(c, [64, 76, 100], line); c = mix(c, [250, 253, 255], e);
    set(x, y, c, -1.5 * line, 0.95, 0.12 - 0.05 * e);
  }
  // fur: tidy locks of fine parallel strands, dark roots to pale tips, each lock ending in a round tip (40 px a lock along U)
  for (let y = 544; y < 612; y++) for (let x = 0; x < N; x++) {
    const v = cl((y - 548) / 60), lx = ((x % 40) + 40) % 40 - 20, q = lx / 20;
    const inside = 1;
    const s = lx * (1 - 0.45 * v) + 2 * Math.sin(v * 3 + Math.floor(x / 40));
    const strand = 0.5 + 0.5 * Math.cos(2 * Math.PI * s / 3.4);
    const shade = (1 - 0.4 * Math.abs(q) ** 3) * (0.55 + 0.45 * sm(0, 0.35, v));
    let c = mix([42, 46, 56], [150, 156, 170], sm(0.05, 0.85, v)); c = mul(c, shade * (0.8 + 0.28 * strand));
    c = mix([40, 44, 54], c, inside);
    set(x, y, c, inside * (2 + 1.2 * strand + 2 * v), 0.05, 0.7 - 0.1 * strand);
  }
  // etch: the blade flat. Polished steel with a fine ice-blue engraved wave and swirls (170 px a repeat along U)
  const ew = field(170, 60);
  ew.poly((t) => [t * 170, 30 + 9 * Math.sin(2 * Math.PI * t)], 300, 1.3);
  ew.poly(spiralF(42, 30 - 15, 9, 1.4, 1, Math.PI * 0.5), 100, 1.1); ew.poly(spiralF(127, 30 + 15, 9, 1.4, -1, -Math.PI * 0.5), 100, 1.1);
  for (let y = 612; y < 672; y++) for (let x = 0; x < N; x++) {
    const v = cl((y - 614) / 56), d = ew.at(x % 170, cl(v * 60, 0, 59)), g = 1 - sm(-0.9, 0.9, d), glow = Math.exp(-Math.max(d, 0) / 2.5) * (1 - g);
    let c = mix([214, 222, 236], [242, 246, 252], 0.5 + 0.5 * Math.sin(v * Math.PI)); c = mix(c, [150, 210, 255], 0.35 * glow); c = mix(c, ICE, g);
    set(x, y, c, -1.2 * g, 0.95 - 0.6 * g, 0.12 + 0.2 * g);
  }
  // inlay: x 0..191 = the chest medallion (howling wolf under a crescent, fur-swirl ring); the rest is engraved plate
  const WOLFP = [[14, 94], [6, 90], [4, 82], [10, 76], [20, 76], [24, 70], [25, 58], [31, 47], [38, 38], [42, 29], [44, 20], [42, 6], [50, 12], [56, 11], [63, 5], [72, -1], [73, 3], [65, 10], [71, 10], [63, 16], [59, 22], [59, 31], [63, 41], [63, 52], [60, 60], [62, 88], [68, 94], [54, 94], [53, 66], [49, 71], [46, 82], [50, 94]];
  const inPoly = (px, py) => { let c = false; for (let i = 0, j = WOLFP.length - 1; i < WOLFP.length; j = i++) { const [xi, yi] = WOLFP[i], [xj, yj] = WOLFP[j]; if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const segD = (px, py) => { let d = 1e9; for (let i = 0, j = WOLFP.length - 1; i < WOLFP.length; j = i++) { const [ax, ay] = WOLFP[j], [bx, by] = WOLFP[i], ex = bx - ax, ey = by - ay, t = cl(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey)); d = Math.min(d, Math.hypot(px - ax - ex * t, py - ay - ey * t)); } return d; };
  const ring = field(192, 192);
  for (let k = 0; k < 14; k++) { const a = (k / 14) * 2 * Math.PI, cx = 96 + 78 * Math.cos(a), cy = 96 + 78 * Math.sin(a); ring.poly(spiralF(cx, cy, 6.5, 1.3, 1, a + Math.PI), 60, 1.1); ring.poly((t) => { const b = a + 0.1 + t * 0.32; return [96 + (78 - 4 + 8 * t) * Math.cos(b), 96 + (78 - 4 + 8 * t) * Math.sin(b)]; }, 40, 1.0); }
  for (let y = 672; y < 864; y++) for (let x = 0; x < N; x++) {
    const yy = y - 672;
    if (x >= 192) { const e = plateAt(x, 290 + (yy % 252), 290); set(x, y, e.c, e.h, e.m, e.r); continue; }
    const X = x + 0.5 - 96, Y = yy + 0.5 - 96, r = Math.hypot(X, Y);
    let c, h, m = 0.92, ro = 0.2;
    if (r > 87) { c = mul(SILVER, 1.02 - 0.25 * cl((r - 87) / 9)); h = 3; }                     // outer silver rim
    else if (r > 70) { const d = ring.at(x, yy), g = 1 - sm(-0.8, 0.8, d); c = mix(STEEL_HI, GROOVE, 0.9 * g); h = 1.5 - 2 * g; m = 0.92 - 0.4 * g; ro = 0.2 + 0.3 * g; } // swirl ring
    else {
      // inner field: blued steel with fine horizontal hatching, crescent moon and the wolf in bright relief
      const hatch = 1 - sm(0.3, 0.9, Math.abs(((yy % 4) + 4) % 4 - 2));
      c = mix([62, 78, 110], [96, 112, 142], cl(-Y / 140 + 0.5)); c = mix(c, mul(c, 0.72), 0.5 * hatch); h = -0.5 * hatch; m = 0.75; ro = 0.35;
      const moon = Math.max(Math.hypot(X + 32, Y + 26) - 24, -(Math.hypot(X + 22, Y + 33) - 22));
      if (moon < 1) { const k = 1 - sm(-1, 1, moon); c = mix(c, SILVER, k); h = 2.5 * k; m = 0.95; ro = 0.15; }
      const wx = (X + 8) / 1.15 + 38, wy = Y / 1.15 + 48; // wolf box 100 units -> 115 px, sits on the ground arc
      const inside = inPoly(wx, wy), sd = segD(wx, wy);
      if (inside) { const strand = 0.5 + 0.5 * Math.cos((wx * 0.7 + wy * 0.9) * 1.3); c = mix(mul(SILVER, 0.92 + 0.08 * strand), GROOVE, 1 - sm(0.6, 1.8, sd)); h = 3 + 0.3 * strand - 3 * (1 - sm(0.6, 1.8, sd)); m = 0.95; ro = 0.14; }
      else if (sd < 1.6) { c = mix(GROOVE, c, sm(0.6, 1.6, sd)); h = -1.5; }
      const ground = Math.abs(Math.hypot(X, Y - 260) - 210);
      if (Y > 50 && ground < 2.2) { c = mix(c, SILVER, 1 - sm(1, 2.2, ground)); h = 2; }
      if (r > 66) { c = mix(c, GROOVE, 0.9); h = -2; }
    }
    set(x, y, c, h, m, ro);
  }
  // lam: smooth round-foot scales, bright steel with a silver rim and an engraved inner line
  for (let y = 864; y < 928; y++) for (let x = 0; x < N; x++) {
    const ly = y - 864, lx = (x % 64) - 32, inside = ly < 30 ? 30 - Math.abs(lx) : 30 - Math.hypot(lx, (ly - 30) * 1.05);
    const p = sm(-1, 1, inside), rim = p * (1 - sm(4, 6, inside)), line = p * (1 - sm(0.7, 1.6, Math.abs(inside - 10)));
    let c = mix(STEEL_HI, STEEL_LO, cl(ly / 64) * 0.7); c = mix(c, SILVER, rim); c = mix(c, GROOVE, 0.8 * line);
    c = mix([24, 28, 40], c, 0.15 + 0.85 * p);
    set(x, y, c, p * (4 + ly * 0.05) + rim * 2 - line * 1.5, 0.92 * p, 0.2 + 0.25 * line);
  }
  // plain: deep crimson lacquer with a fine fur-swirl tone-on-tone
  for (let y = 928; y < 952; y++) for (let x = 0; x < N; x++) { const d = wind.at(x % T2, (y - 928) * 5.3), g = 1 - sm(-1, 1, d); set(x, y, mix(mul([150, 14, 28], 1.06 - 0.3 * cl((y - 932) / 16)), [92, 6, 16], 0.6 * g), -g, 0.15, 0.28); }
}
// ---- png
const crcT = new Uint32Array(256); for (let k = 0; k < 256; k++) { let c = k; for (let q = 0; q < 8; q++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[k] = c >>> 0; }
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(name, rgb) { const raw = Buffer.alloc((N * 3 + 1) * N); for (let y = 0; y < N; y++) rgb.copy(raw, y * (N * 3 + 1) + 1, y * N * 3, (y + 1) * N * 3); const h = Buffer.alloc(13); h.writeUInt32BE(N, 0); h.writeUInt32BE(N, 4); h[8] = 8; h[9] = 2; writeFileSync(`${out}/${name}.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])); }
const gray = (a) => { const b = Buffer.alloc(N * N * 3); for (let i = 0; i < N * N; i++) b[i * 3] = b[i * 3 + 1] = b[i * 3 + 2] = Math.round(cl(a[i]) * 255); return b; };
const nm = Buffer.alloc(N * N * 3), hh = (x, y) => H[cl(y, 0, N - 1) * N + ((x + N) % N)];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const dx = (hh(x + 1, y) - hh(x - 1, y)) * 0.5, dy = (hh(x, y + 1) - hh(x, y - 1)) * 0.5, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 3;
  nm[i] = (-dx / l * 0.5 + 0.5) * 255; nm[i + 1] = (dy / l * 0.5 + 0.5) * 255; nm[i + 2] = (1 / l * 0.5 + 0.5) * 255;
}
mkdirSync(out, { recursive: true });
png('color', C); png('normal', nm); png('metal', gray(M)); png('rough', gray(R)); console.log('wrote', out);

// ---- cape (mapped on a cape about 2.4 wide x 4 tall, so one unit of V is 1.65 units of U)
const K = Buffer.alloc(N * N * 3), ASP = 1.65;
const scroll = (u, v) => D[cl(Math.floor(v * 255), 0, 255) * T + ((Math.floor(u * 256) % 256) + 256) % 256];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const u = (x + 0.5) / N, v = (y + 0.5) / N, X = u - 0.5, Y = v * ASP;
  const xn = 2 * u - 1, slope = -Math.sin(3 * Math.PI * (xn + 1)) * v, valley = (1 - Math.cos(3 * Math.PI * (xn + 1))) / 2;
  const light = cl(1 + 0.22 * slope - 0.25 * valley * v, 0.55, 1.3);
  let c = mul(P.capeCloth ?? [150, 14, 20], 0.92 + 0.1 * Math.sin(x * 1.57) * Math.sin(y * 1.57) + 0.1 * (noise(x, y, 64) - 0.5));
  let k = 0; // gold thread
  // damask hexagons, tone on tone
  const e = hexEdge(X * N, Y * N, 46);
  c = mix(c, mul(c, 0.72), 0.8 * (1 - sm(1.5, 4, e))); c = mix(c, mul(c, 1.16), sm(26, 28, e));
  // sea waves (the Black Tortoise rules the north and water): overlapping ringed scales that rise in three crests from the hem
  const hem = ASP - 0.2 - Y, crest = 0.3 + 0.13 * Math.cos(X * 4 * Math.PI) ; // height above the hem band
  if (hem < crest + 0.15) {
    const WR = 0.078, rh = WR * 0.5; let dd = 9, best = -1;
    for (let k2 = Math.floor(hem / rh) + 1; k2 >= Math.floor(hem / rh) - 2; k2--) { // lower rows lie in front
      const cy = k2 * rh - WR * 0.5, ox = (k2 & 1 ? WR : 0), cx = Math.round((X - ox) / (2 * WR)) * 2 * WR + ox, q2 = Math.hypot(X - cx, hem - cy);
      if (q2 < WR && cy + WR * 0.6 < 0.3 + 0.13 * Math.cos(cx * 4 * Math.PI)) { dd = q2 / WR; best = k2; }
    }
    if (best >= 0) { c = mix(P.capeDark ?? [64, 4, 10], P.capeWave ?? [120, 8, 16], dd); for (const r0 of [0.95, 0.62, 0.32]) k = Math.max(k, (1 - sm(0.05, 0.085, Math.abs(dd - r0))) * (r0 > 0.9 ? 1 : 0.75)); }
  }
  // scroll borders: hem and both sides
  const ds = Math.min(u, 1 - u), dh = (1 - v) * ASP, SB = 0.085, HB = 0.2;
  const band = (dist, W, al) => { const t = dist / W; if (t > 1.06) return; const g = t < 0.12 || (t > 0.94) ? 1 : 0; c = P.capeBand ?? [62, 4, 9]; k = Math.max(g, t < 0.94 ? 1 - sm(-1.5, 1.5, scroll(al / W, (t - 0.12) / 0.82)) : 0); };
  if (ds < SB * 1.06 && ds * HB < dh * SB * 1) band(ds, SB, Y); else if (dh < HB * 1.06) band(dh, HB, u + 0.0);
  if (Y < 0.03) k = 1;
  const px = mul(mix(c, mul(P.gold, 0.88 + 0.14 * noise(x, y, 64)), k), light), i = (y * N + x) * 3;
  for (let j = 0; j < 3; j++) K[i + j] = cl(px[j], 0, 255);
}
// Grey Wolf cape: crimson twill with tone-on-tone claw marks, thin silver side bands, a hem of silver fangs over a band of grey fur
if (P.wolf) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const u = (x + 0.5) / N, v = (y + 0.5) / N, X = u - 0.5, Y = v * ASP;
  const xn = 2 * u - 1, slope = -Math.sin(3 * Math.PI * (xn + 1)) * v, valley = (1 - Math.cos(3 * Math.PI * (xn + 1))) / 2;
  const light = cl(1 + 0.22 * slope - 0.25 * valley * v, 0.55, 1.3);
  const twill = ((x + y) % 6 < 3 ? 1 : 0.9) * (0.94 + 0.1 * noise(x * 4, y * 4, 64));
  let c = mul(P.capeCloth, twill), k = 0;
  // scattered claw marks, tone on tone
  const cx = Math.round(X / 0.25) * 0.25, cy = Math.round((Y - (Math.round(X / 0.25) & 1 ? 0.15 : 0)) / 0.3) * 0.3 + (Math.round(X / 0.25) & 1 ? 0.15 : 0);
  const cm = clawMarks(X - cx, Y - cy, 0.14, (Math.round(cy / 0.3) & 1 ? -1 : Math.PI + 1) * 1);
  c = mix(c, mul(c, 0.68), 1 - sm(-0.002, 0.002, cm));
  // hem: grey fur fringe at the very bottom, silver fangs above it on a dark band
  const dh = (1 - v) * ASP;
  if (dh < 0.26) {
    c = mul(P.capeCloth, 0.62 * twill);
    const fx = (u * 14) % 1, px = (fx - 0.5) / 14, py = dh - 0.135; // a row of silver crescents
    const moon = Math.max(Math.hypot(px, py) - 0.03, -(Math.hypot(px - 0.011, py - 0.009) - 0.026));
    if (moon < 0.002) k = 1 - sm(-0.002, 0.002, moon);
    if (Math.abs(dh - 0.085) < 0.004) k = 1;
    if (Math.abs(dh - 0.2) < 0.008 || Math.abs(dh - 0.235) < 0.004) k = 1;
    if (dh < 0.07) { const s = noise(x * 2, y * 20, 16); c = mix([52, 56, 66], [150, 156, 168], s); k = 0; }
  }
  const ds = Math.min(u, 1 - u);
  if (ds < 0.035 && dh >= 0.26) k = ds < 0.01 || (ds > 0.022 && ds < 0.028) ? 1 : 0;
  if (Y < 0.03) k = 1;
  const px = mul(mix(c, mul(P.gold, 0.88 + 0.14 * noise(x, y, 64)), k), light), i = (y * N + x) * 3;
  for (let j = 0; j < 3; j++) K[i + j] = cl(px[j], 0, 255);
}
png('cape', K);

// ---- sigil: white tortoise-shell hexagons on transparent, for the legendary fx (RGBA, 512)
{
  const S = 512, raw = Buffer.alloc((S * 4 + 1) * S), line = (d, w) => (1 - sm(w * 0.5, w * 0.5 + 1.5, d)) + 0.35 * Math.exp(-d / 7);
  const hexR = (x, y) => Math.max(Math.abs(y), Math.abs(y / 2 + x * Math.sqrt(3) / 2), Math.abs(y / 2 - x * Math.sqrt(3) / 2));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const X = x - 255.5, Y = y - 255.5, r = Math.hypot(X, Y), h = hexR(X, Y); let a = 0;
    a = Math.max(a, line(Math.abs(h - 205), 5), 0.6 * line(Math.abs(h - 190), 2), 0.7 * line(Math.abs(r - 246), 2.5));
    if (h < 190) a = Math.max(a, 0.8 * line(hexEdge(Y, X, 50), 3), 0.35 * line(Math.abs(hexEdge(Y, X, 50) - 14), 1.5));
    a *= 1 - sm(248, 255, r);
    const o = y * (S * 4 + 1) + 1 + x * 4; raw[o] = raw[o + 1] = raw[o + 2] = 255; raw[o + 3] = cl(a) * 255;
  }
  const hd = Buffer.alloc(13); hd.writeUInt32BE(S, 0); hd.writeUInt32BE(S, 4); hd[8] = 8; hd[9] = 6;
  writeFileSync(`${out}/sigil.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
