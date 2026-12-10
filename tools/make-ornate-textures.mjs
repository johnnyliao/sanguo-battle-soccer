// Deterministic engraved PBR atlas for the procedural ornate armour (roblox/src/client/gearOrnate.ts).
// Usage: node tools/make-ornate-textures.mjs <outDir> [--palette tortoise_red]
// Writes color/normal/metal/rough .png, 1024 x 1024. Horizontal strips that tile in U; the pixel rows are STRIPS in gearOrnate.ts.
//   gold 0-62 | dgold 62-85 dark bronze | hi 85-106 bevel highlight | steel 106-160 | fil 160-288 cloud scroll on enamel | red 288-672 wave-engraved lacquer
//   inlay 672-864 black lacquer with a gold inlaid frame | lam 864-928 one row of lamellar plates | plain 928-952 | gem 952-984 | black 984-1024
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
const out = process.argv[2];
const PALETTES = { tortoise_red: { gold: [206, 160, 78], goldDeep: [118, 84, 42], enamel: [92, 8, 14], lacquer: [168, 14, 20], lacquerDark: [92, 4, 10], iron: [66, 20, 26], lace: [150, 16, 22], cloth: [160, 16, 22], black: [34, 20, 21] } };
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
const gi = process.argv.indexOf('--goldmetal'), GM = gi > 0 ? +process.argv[gi + 1] : 0.72, ri = process.argv.indexOf('--goldrough'), GR = ri > 0 ? +process.argv[ri + 1] : 0.48;
const SKY = [[0, [226, 198, 134]], [0.15, [222, 188, 116]], [0.25, [218, 180, 102]], [0.5, [206, 164, 84]], [0.75, [172, 132, 62]], [0.9, [140, 104, 50]], [1, [120, 88, 44]]];
const goldSky = (v) => { for (let i = 1; i < SKY.length; i++) if (v <= SKY[i][0]) return mix(SKY[i - 1][1], SKY[i][1], (v - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0])); return SKY[6][1]; };
for (let y = 0; y < 62; y++) for (let x = 0; x < N; x++) set(x, y, goldSky(cl((y - 6) / 50)), 0, GM, GR);
for (let y = 62; y < 85; y++) for (let x = 0; x < N; x++) set(x, y, P.goldDeep, 0, GM, GR + 0.15);
for (let y = 85; y < 106; y++) for (let x = 0; x < N; x++) set(x, y, [234, 210, 154], 0, GM, GR);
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
for (let y = 288; y < 672; y++) for (let x = 0; x < N; x++) {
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
// ---- lamellar: one row of 64 px plates, round foot
for (let y = 864; y < 928; y++) for (let x = 0; x < N; x++) {
  const ly = y - 864, lx = (x % 64) - 32, inside = ly < 34 ? 30 - Math.abs(lx) : 30 - Math.hypot(lx, (ly - 34) * 1.02);
  const p = sm(-1, 1, inside), rim = p * (1 - sm(5, 7.5, inside));
  const lace = (1 - sm(2.5, 4, Math.abs(Math.abs(lx) - 10))) * sm(6, 9, ly) * (1 - sm(22, 25, ly)) * p;
  let c = mul(P.iron, 0.9 + 0.5 * (1 - ly / 64)); c = mix(c, goldAt(x, y, 0.95), rim); c = mix(c, P.lace, lace);
  c = mix([30, 6, 10], c, 0.25 + 0.75 * p); c = mul(c, 0.75 + 0.25 * sm(0, 14, ly));
  set(x, y, c, p * (4 + ly * 0.09) + rim * 2.5 + lace * 2, 0.3 * p * (1 - rim) + GM * rim - 0.2 * lace, 0.42 - 0.12 * rim + 0.25 * lace);
}
// ---- plain crimson lacquer
for (let y = 928; y < 952; y++) for (let x = 0; x < N; x++) set(x, y, mul(P.lacquer, 1.06 - 0.3 * cl((y - 932) / 16)), 0, 0.12, 0.3);
// ---- gem: dark girdle (v 0) to a bright table and catch-light (v 1)
for (let y = 952; y < 984; y++) for (let x = 0; x < N; x++) { const v = cl((y - 956) / 24), c = v < 0.55 ? mix([58, 0, 8], [214, 8, 26], sm(0, 0.55, v)) : mix([214, 8, 26], [255, 150, 140], sm(0.62, 1, v)); set(x, y, c, 0, 0, 0.06); }
// ---- black lacquer
for (let y = 984; y < 1024; y++) for (let x = 0; x < N; x++) set(x, y, mul(P.black, 1.15 - 0.4 * (y - 984) / 40), 0, 0.05, 0.42);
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
  let c = mul([150, 14, 20], 0.92 + 0.1 * Math.sin(x * 1.57) * Math.sin(y * 1.57) + 0.1 * (noise(x, y, 64) - 0.5));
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
    if (best >= 0) { c = mix([64, 4, 10], [120, 8, 16], dd); for (const r0 of [0.95, 0.62, 0.32]) k = Math.max(k, (1 - sm(0.05, 0.085, Math.abs(dd - r0))) * (r0 > 0.9 ? 1 : 0.75)); }
  }
  // scroll borders: hem and both sides
  const ds = Math.min(u, 1 - u), dh = (1 - v) * ASP, SB = 0.085, HB = 0.2;
  const band = (dist, W, al) => { const t = dist / W; if (t > 1.06) return; const g = t < 0.12 || (t > 0.94) ? 1 : 0; c = [62, 4, 9]; k = Math.max(g, t < 0.94 ? 1 - sm(-1.5, 1.5, scroll(al / W, (t - 0.12) / 0.82)) : 0); };
  if (ds < SB * 1.06 && ds * HB < dh * SB * 1) band(ds, SB, Y); else if (dh < HB * 1.06) band(dh, HB, u + 0.0);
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
