// Procedural ornate armour for legendary gear sets. A set model in ReplicatedStorage.GearMeshes asks for it with the attribute
// Ornate = a key of DESIGNS, and carries a SurfaceAppearance named "OrnateSurface" (the engraved PBR atlas that
// tools/make-ornate-textures.mjs draws; run-time scripts cannot set texture maps). All geometry is authored here in the studs of the
// reference avatar (REF), right side of the body, and mirrored for the left. One mesh per limb; meshes
// are built once per design and cloned for every wearer. Only a type import (erased at run time), so the module can be tried out alone in Studio Edit.

import type { GearPieceSlot } from "shared/equipment";

const AssetService = game.GetService("AssetService");

const V3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
const PI = math.pi;
const rad = math.rad;
const sin = math.sin;
const cos = math.cos;

/** Limb sizes the geometry is authored for. A wearer's piece is scaled by limb size / reference size. */
const REF: Record<string, Vector3> = {
	Head: V3(1.1318, 1.1361, 1.1425),
	UpperTorso: V3(1.8967, 2.4593, 1.2161),
	LowerTorso: V3(1.7247, 0.8176, 1.1754),
	UpperArm: V3(1.0581, 1.6066, 0.8541),
	LowerArm: V3(0.9113, 1.5376, 1.0154),
	UpperLeg: V3(0.7978, 2.5798, 0.8723),
	LowerLeg: V3(0.7372, 1.8707, 0.8723),
	Foot: V3(0.7755, 1.0281, 1.3954),
	Weapon: V3(0.7861, 4.8972, 0.6322),
};

type Strip = "gold" | "dgold" | "hi" | "plain" | "steel" | "gem" | "fil" | "red" | "lam" | "black" | "inlay" | "fur" | "etch";
/** Pixel rows of each strip in the 1024 px atlas (inset against mip bleeding; lam stays exact because its rows tile). */
const STRIPS: Record<Strip, [number, number]> = {
	gold: [6, 56],
	dgold: [66, 80],
	hi: [90, 102],
	steel: [110, 156],
	fil: [161, 287],
	red: [290, 670],
	inlay: [674, 862],
	lam: [864, 928],
	plain: [932, 948],
	gem: [956, 980],
	black: [988, 1018],
	fur: [988, 1018], // no fur in this layout
	etch: [110, 156], // the plain steel strip in this layout
};
/** The Grey Wolf atlas (make-ornate-textures.mjs --palette wolf_red): a shorter engraved-steel strip and grey fur under it. */
const WOLF_STRIPS: Record<Strip, [number, number]> = { ...STRIPS, red: [290, 542], fur: [548, 608], etch: [616, 668] };
/** The layout of the design being built (set by protosOf before each build). */
let layout = STRIPS;
function uvIn(s: Strip, u: number, v: number): Vector2 {
	const [a, b] = layout[s];
	// The scroll tile is 128 px, eight to a repeat; callers count four.
	return new Vector2(s === "fil" ? u * 0.5 : u, (a + (b - a) * math.clamp(v, 0, 1)) / 1024);
}

// ---------------------------------------------------------------------------------------------------------------------
// Triangle soup and primitives
// ---------------------------------------------------------------------------------------------------------------------
class Soup {
	p: Vector3[] = [];
	uv: Vector2[] = [];
	tri(a: Vector3, b: Vector3, c: Vector3, ua: Vector2, ub: Vector2, uc: Vector2): void {
		if (b.sub(a).Cross(c.sub(a)).Magnitude < 1e-7) return;
		this.p.push(a, b, c);
		this.uv.push(ua, ub, uc);
	}
	quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, ua: Vector2, ub: Vector2, uc: Vector2, ud: Vector2): void {
		this.tri(a, b, c, ua, ub, uc);
		this.tri(a, c, d, ua, uc, ud);
	}
	/** Runs `make`, then turns the new triangles outward (signed volume about their centroid). For (nearly) closed shapes. */
	solid(make: () => void): void {
		const from = this.p.size();
		make();
		const to = this.p.size();
		if (to === from) return;
		let mid = Vector3.zero;
		for (let i = from; i < to; i++) mid = mid.add(this.p[i]);
		mid = mid.div(to - from);
		let vol = 0;
		for (let i = from; i < to; i += 3) {
			vol += this.p[i].sub(mid).Dot(this.p[i + 1].sub(mid).Cross(this.p[i + 2].sub(mid)));
		}
		if (vol < 0) this.flip(from, to);
	}
	flip(from: number, to: number): void {
		for (let i = from; i < to; i += 3) {
			const p = this.p[i + 1];
			this.p[i + 1] = this.p[i + 2];
			this.p[i + 2] = p;
			const u = this.uv[i + 1];
			this.uv[i + 1] = this.uv[i + 2];
			this.uv[i + 2] = u;
		}
	}
	/** Mirrors everything from index `from` in X; with `copy` the original is kept too. */
	mirror(from: number, copy: boolean): void {
		const to = this.p.size();
		if (copy) {
			for (let i = from; i < to; i++) {
				const p = this.p[i];
				this.p.push(V3(-p.X, p.Y, p.Z));
				this.uv.push(this.uv[i]);
			}
			this.flip(to, this.p.size());
		} else {
			for (let i = from; i < to; i++) this.p[i] = V3(-this.p[i].X, this.p[i].Y, this.p[i].Z);
			this.flip(from, to);
		}
	}
}

type Surface = (u: number, v: number) => Vector3;
interface Band {
	/** v where the band ends (bands run from v = 0 to 1). */
	to: number;
	rows: number;
	s: Strip;
	/** Strip repeats across u (ignored for "red", which keeps RED_DENSITY). */
	ur: number;
	/** Shift along the strip, in repeats. */
	uo?: number;
}

/** Studs of engraved lacquer that one whole strip covers along v and u, so that the pattern has one size everywhere. */
const RED_V = 1.15;
const RED_U = 3.1;

/** A curved sheet with a little thickness, both faces; `bands` split it along v into materials. */
function sheet(m: Soup, f: Surface, nu: number, bands: Band[], thick = 0.03, inner = true): void {
	const normal = (u: number, v: number) => {
		const e = 0.004;
		const a = f(math.min(u + e, 1), v).sub(f(math.max(u - e, 0), v));
		const b = f(u, math.min(v + e, 1)).sub(f(u, math.max(v - e, 0)));
		const n = a.Cross(b);
		return n.Magnitude < 1e-9 ? Vector3.zero : n.Unit;
	};
	let v0 = 0;
	for (const band of bands) {
		let ur = band.ur;
		let vk = 1;
		if (band.s === "red") {
			ur = 0;
			vk = 0;
			const mv = (v0 + band.to) / 2;
			for (let i = 0; i < 16; i++) {
				ur += f((i + 1) / 16, mv).sub(f(i / 16, mv)).Magnitude / RED_U;
				vk += f(0.4, v0 + ((band.to - v0) * (i + 1)) / 16).sub(f(0.4, v0 + ((band.to - v0) * i) / 16)).Magnitude / RED_V;
			}
			vk = math.min(1, vk);
		}
		const uo = band.uo ?? 0;
		for (let r = 0; r < band.rows; r++) {
			const va = v0 + ((band.to - v0) * r) / band.rows;
			const vb = v0 + ((band.to - v0) * (r + 1)) / band.rows;
			for (let i = 0; i < nu; i++) {
				const ua = i / nu;
				const ub = (i + 1) / nu;
				const P = [f(ua, va), f(ub, va), f(ub, vb), f(ua, vb)];
				const t = [
					uvIn(band.s, ua * ur + uo, (r / band.rows) * vk),
					uvIn(band.s, ub * ur + uo, (r / band.rows) * vk),
					uvIn(band.s, ub * ur + uo, ((r + 1) / band.rows) * vk),
					uvIn(band.s, ua * ur + uo, ((r + 1) / band.rows) * vk),
				];
				m.quad(P[0], P[1], P[2], P[3], t[0], t[1], t[2], t[3]);
				if (inner) {
					const Q = [
						P[0].sub(normal(ua, va).mul(thick)),
						P[1].sub(normal(ub, va).mul(thick)),
						P[2].sub(normal(ub, vb).mul(thick)),
						P[3].sub(normal(ua, vb).mul(thick)),
					];
					m.quad(Q[3], Q[2], Q[1], Q[0], t[3], t[2], t[1], t[0]);
				}
			}
		}
		v0 = band.to;
	}
}

/** Tube along points; radius may vary. Closed = a loop; open ends are capped by a point. */
function tube(m: Soup, pts: Vector3[], radius: number | ((t: number) => number), closed = false, seg = 5, strip: Strip = "gold", uRate = 0.5): void {
	const n = pts.size();
	const at = (i: number) => (closed ? pts[((i % n) + n) % n] : pts[math.clamp(i, 0, n - 1)]);
	const rings: Vector3[][] = [];
	const lens: number[] = [];
	let len = 0;
	let side = Vector3.zero;
	const count = closed ? n + 1 : n;
	for (let i = 0; i < count; i++) {
		const tan = at(i + 1).sub(at(i - 1));
		const t = tan.Magnitude < 1e-6 ? Vector3.yAxis : tan.Unit;
		if (side.Magnitude === 0) side = math.abs(t.Y) < 0.9 ? t.Cross(Vector3.yAxis) : t.Cross(Vector3.xAxis);
		side = side.sub(t.mul(side.Dot(t))).Unit;
		const other = t.Cross(side);
		const r = typeIs(radius, "number") ? radius : radius(i / (count - 1));
		const ring: Vector3[] = [];
		for (let k = 0; k <= seg; k++) {
			const a = ((k % seg) / seg) * 2 * PI;
			ring.push(at(i).add(side.mul(cos(a) * r)).add(other.mul(sin(a) * r)));
		}
		rings.push(ring);
		if (i > 0) len += at(i).sub(at(i - 1)).Magnitude;
		lens.push(len);
	}
	if (closed) rings[count - 1] = rings[0]; // exact seam
	const from = m.p.size();
	for (let i = 0; i < count - 1; i++) {
		for (let k = 0; k < seg; k++) {
			const va = k / seg;
			const vb = (k + 1) / seg;
			const ua = lens[i] * uRate;
			const ub = lens[i + 1] * uRate;
			m.quad(rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k], uvIn(strip, ua, va), uvIn(strip, ua, vb), uvIn(strip, ub, vb), uvIn(strip, ub, va));
		}
	}
	if (!closed) {
		const z = uvIn(strip, 0, 0.5);
		for (let k = 0; k < seg; k++) {
			m.tri(pts[0], rings[0][k + 1], rings[0][k], z, z, z);
			m.tri(pts[n - 1], rings[count - 1][k], rings[count - 1][k + 1], z, z, z);
		}
	}
	// Outward test on the first ring segment.
	if (m.p.size() > from) {
		const a = m.p[from];
		const nrm = m.p[from + 1].sub(a).Cross(m.p[from + 2].sub(a));
		if (nrm.Dot(a.sub(at(0))) < 0) m.flip(from, m.p.size());
	}
}

/** Ridged blade (feather, horn, spike): diamond section along a curve, `flat` = the thin direction. */
function blade(m: Soup, pts: Vector3[], width: (t: number) => number, thick: number, flat: Vector3, strip: Strip = "gold"): void {
	m.solid(() => {
		const n = pts.size();
		const ring = (i: number): Vector3[] => {
			const t = pts[math.min(i + 1, n - 1)].sub(pts[math.max(i - 1, 0)]).Unit;
			const nn = flat.sub(t.mul(flat.Dot(t))).Unit;
			const sd = t.Cross(nn);
			const w = width(i / (n - 1));
			const h = thick * math.min(1, w * 12);
			return [pts[i].add(sd.mul(w)), pts[i].add(nn.mul(h)), pts[i].sub(sd.mul(w)), pts[i].sub(nn.mul(h))];
		};
		for (let i = 0; i < n - 1; i++) {
			const A = ring(i);
			const B = ring(i + 1);
			for (let k = 0; k < 4; k++) {
				const j = (k + 1) % 4;
				const u = i / n;
				m.quad(A[k], A[j], B[j], B[k], uvIn(strip, u, k / 4), uvIn(strip, u, j / 4 + (j === 0 ? 1 : 0)), uvIn(strip, u + 1 / n, j / 4 + (j === 0 ? 1 : 0)), uvIn(strip, u + 1 / n, k / 4));
			}
		}
	});
}

/** One step of a plate profile: distance in from the outline, height off the surface, material of the band that ends here. */
type Step = [number, number, Strip?];
type Bend = (x: number, y: number, h: number) => Vector3;

/**
 * Bevelled plate over a star-shaped outline (2D, about its centre (cx, cy)): rings inset along `steps`, then a domed cap.
 * bend maps (x, y, height) to space. capRings > 1 subdivides the cap so that it follows a curved bend.
 */
function plate(m: Soup, outline: Vector2[], centre: Vector2, steps: Step[], cap: Strip, dome: number, bend: Bend, capRings = 1): void {
	m.solid(() => {
		const n = outline.size();
		const ring = (d: number, h: number) =>
			outline.map((q) => {
				const v = q.sub(centre);
				const k = math.max(0, 1 - d / v.Magnitude);
				return { q: centre.add(v.mul(k)), h };
			});
		const P = (e: { q: Vector2; h: number }) => bend(e.q.X, e.q.Y, e.h);
		let size = 0;
		for (const q of outline) size = math.max(size, math.abs(q.Y - centre.Y));
		for (let s = 1; s < steps.size(); s++) {
			const A = ring(steps[s - 1][0], steps[s - 1][1]);
			const B = ring(steps[s][0], steps[s][1]);
			const strip = steps[s][2] ?? "gold";
			let len = 0;
			for (let i = 0; i < n; i++) {
				const j = (i + 1) % n;
				const l = outline[j].sub(outline[i]).Magnitude;
				const ua = len * 1.1;
				const ub = (len + l) * 1.1;
				len += l;
				m.quad(P(A[i]), P(A[j]), P(B[j]), P(B[i]), uvIn(strip, ua, 0.05), uvIn(strip, ub, 0.05), uvIn(strip, ub, 0.95), uvIn(strip, ua, 0.95));
			}
		}
		const last = steps[steps.size() - 1];
		const k = cap === "red" ? math.min(1 / RED_V, 0.5 / size) : math.min(0.5, 0.5 / size);
		const uvOf = (q: Vector2) => uvIn(cap, (q.X - centre.X) * k * (cap === "red" ? RED_V / RED_U : 0.246) + 0.125, 0.5 - (q.Y - centre.Y) * k);
		const base = ring(last[0], last[1]);
		const capAt = (f: number) => base.map((e) => ({ q: centre.add(e.q.sub(centre).mul(f)), h: last[1] + dome * (1 - f * f) }));
		for (let r = 0; r < capRings; r++) {
			const A = capAt(1 - r / capRings);
			const B = capAt(1 - (r + 1) / capRings);
			for (let i = 0; i < n; i++) {
				const j = (i + 1) % n;
				m.quad(P(A[i]), P(A[j]), P(B[j]), P(B[i]), uvOf(A[i].q), uvOf(A[j].q), uvOf(B[j].q), uvOf(B[i].q));
			}
		}
	});
}

/** Body of revolution about cf's Y axis. profile = [radius, height, strip of the band that ends here]. seg 6 = hexagon. */
function lathe(m: Soup, cf: CFrame, profile: Step[], seg: number, uRep = 1, turn = 0): void {
	m.solid(() => {
		for (let s = 1; s < profile.size(); s++) {
			const [r0, h0] = profile[s - 1];
			const [r1, h1] = profile[s];
			const strip = profile[s][2] ?? "gold";
			for (let i = 0; i < seg; i++) {
				const a = ((i % seg) / seg) * 2 * PI + turn;
				const b = (((i + 1) % seg) / seg) * 2 * PI + turn;
				const pt = (r: number, h: number, g: number) => cf.PointToWorldSpace(V3(r * cos(g), h, r * sin(g)));
				const ua = (i / seg) * uRep;
				const ub = ((i + 1) / seg) * uRep;
				m.quad(pt(r0, h0, a), pt(r0, h0, b), pt(r1, h1, b), pt(r1, h1, a), uvIn(strip, ua, 0), uvIn(strip, ub, 0), uvIn(strip, ub, 1), uvIn(strip, ua, 1));
			}
		}
	});
}

/** Frame at `pos` whose Y axis points along `axis` and whose Z axis is kept near `down` (so hexagons sit straight). */
function facing(pos: Vector3, axis: Vector3, ref = Vector3.yAxis): CFrame {
	const y = axis.Unit;
	let x = ref.Cross(y);
	if (x.Magnitude < 0.01) x = Vector3.xAxis;
	x = x.sub(y.mul(x.Dot(y))).Unit;
	return CFrame.fromMatrix(pos, x, y);
}
const bez = (a: Vector3, b: Vector3, c: Vector3, t: number) => a.Lerp(b, t).Lerp(b.Lerp(c, t), t);
function curve(a: Vector3, b: Vector3, c: Vector3, n: number): Vector3[] {
	const out: Vector3[] = [];
	for (let i = 0; i <= n; i++) out.push(bez(a, b, c, i / n));
	return out;
}
function along(f: (t: number) => Vector3, n: number): Vector3[] {
	const out: Vector3[] = [];
	for (let i = 0; i <= n; i++) out.push(f(i / n));
	return out;
}
const v2 = (x: number, y: number) => new Vector2(x, y);
function polygon(n: number, r: number, turn: number, cx = 0, cy = 0): Vector2[] {
	const out: Vector2[] = [];
	for (let i = 0; i < n; i++) out.push(new Vector2(cx + r * cos((i / n) * 2 * PI + turn), cy + r * sin((i / n) * 2 * PI + turn)));
	return out;
}
/** Superellipse direction: front is -Z at angle 0, +X at 90 degrees. p < 1 is boxier. */
function boxy(a: number, rx: number, rz: number, p: number): LuaTuple<[number, number]> {
	const s = sin(a);
	const c = cos(a);
	return $tuple(rx * math.sign(s) * math.abs(s) ** p, -rz * math.sign(c) * math.abs(c) ** p);
}
/** Superellipse by true polar angle (no bunching at the axes): same orientation as boxy, n > 2 is boxier. */
function polar(a: number, rx: number, rz: number, n: number): LuaTuple<[number, number]> {
	const s = sin(a);
	const c = cos(a);
	const k = ((math.abs(s) / rx) ** n + (math.abs(c) / rz) ** n) ** (-1 / n);
	return $tuple(k * s, -k * c);
}
const loop = (rx: number, rz: number, y: number, p: number, n: number, cz = 0) =>
	along((t) => {
		const [x, z] = boxy(t * 2 * PI, rx, rz, p);
		return V3(x, y, z + cz);
	}, n).filter((_, i) => i < n);

/** Raised gold rim then a recessed enamel or lacquer field: the standard plate edge. w = rim width. */
const edge = (w: number, h: number, trim: Strip = "gold"): Step[] => [
	[0, -0.03],
	[0, h * 0.55, trim === "gold" ? "dgold" : trim],
	[w * 0.3, h, trim === "gold" ? "hi" : trim],
	[w * 0.7, h, trim],
	[w, h * 0.62, trim === "gold" ? "dgold" : trim],
];
/** Hexagonal gold setting with a cut gem in it: dark girdle, bright table, one catch-light facet. */
function gemBoss(m: Soup, cf: CFrame, r: number): void {
	lathe(m, cf, [[r * 1.25, -0.04], [r * 1.25, r * 0.22], [r * 1.12, r * 0.4], [r * 0.98, r * 0.4], [r * 0.82, r * 0.2]], 6);
	m.solid(() => {
		const at = (k: number, h: number, i: number) => cf.PointToWorldSpace(V3(r * k * cos((i % 6) * PI / 3), r * h, r * k * sin((i % 6) * PI / 3)));
		const c = cf.PointToWorldSpace(V3(0, r * 0.72, 0));
		for (let i = 0; i < 6; i++) {
			const lit = i === 4 ? 0.18 : i % 2 === 0 ? 0 : -0.06;
			const v = (x: number) => uvIn("gem", 0.5, x + lit);
			m.quad(at(0.86, 0.1, i), at(0.86, 0.1, i + 1), at(0.52, 0.64, i + 1), at(0.52, 0.64, i), v(0.1), v(0.1), v(0.5), v(0.5));
			m.tri(at(0.52, 0.64, i), at(0.52, 0.64, i + 1), c, v(0.6), v(0.6), v(0.72));
		}
	});
}
function rivet(m: Soup, pos: Vector3, axis: Vector3, r: number): void {
	lathe(m, facing(pos, axis), [[r, -0.01], [r * 0.85, r * 0.5], [0, r * 0.8]], 6);
}

// ---------------------------------------------------------------------------------------------------------------------
// Pieces (right side)
// ---------------------------------------------------------------------------------------------------------------------
function helm(m: Soup): void {
	// Bowl with gold ribs.
	const bowl = (phi: number, th: number) => {
		const c = cos(th) ** 0.75;
		return V3(0.665 * c * sin(phi), 0.4 + 0.5 * sin(th), -0.685 * c * cos(phi));
	};
	sheet(m, (u, v) => bowl(-u * 2 * PI, (v * PI) / 2), 26, [{ to: 1, rows: 7, s: "red", ur: 3 }], 0.03, false);
	for (let i = 0; i < 8; i++) {
		const phi = (i / 8) * 2 * PI;
		tube(m, along((t) => bowl(phi, t * 1.5), 7), i % 2 === 0 ? 0.04 : 0.026);
	}
	// Brow band.
	const ringAt = (r: number, y: number): [number, number] => [r, y];
	lathe(m, new CFrame(0, 0, 0), [ringAt(0.6, 0.31), ringAt(0.71, 0.3), ringAt(0.745, 0.33), ringAt(0.71, 0.36), [0.7, 0.5, "fil"], ringAt(0.735, 0.53), ringAt(0.71, 0.56), ringAt(0.6, 0.56)], 40, 3);
	// Forehead plate and gem.
	const tilt = new CFrame(0, 0.62, -0.745).mul(CFrame.Angles(rad(10), 0, 0));
	const shield = [new Vector2(0, -0.3), new Vector2(0.17, -0.24), new Vector2(0.31, 0.02), new Vector2(0.19, 0.3), new Vector2(0, 0.34), new Vector2(-0.19, 0.3), new Vector2(-0.31, 0.02), new Vector2(-0.17, -0.24)].map((q) => q.mul(0.75));
	plate(m, shield, new Vector2(0, 0), [...edge(0.04, 0.06), [0.06, 0.06, "black"], [0.09, 0.07, "black"]], "red", 0.02, (x, y, h) => tilt.PointToWorldSpace(V3(x, y, -h + 0.3 * x * x * 2)), 1);
	gemBoss(m, facing(tilt.PointToWorldSpace(V3(0, 0.02, -0.085)), tilt.LookVector), 0.08);
	// Wing crests: layered round-tipped feathers over crimson and black coverts.
	let from = m.p.size();
	const flat = V3(0.84, 0.1, -0.53);
	const feather = (root: Vector3, mid: Vector3, tip: Vector3, w: number, strip: Strip) => {
		// Points crowd towards the tip, which keeps it round.
		const warp = (t: number) => 1 - (1 - t) ** 1.8;
		const pts = along((t) => bez(root, mid, tip, warp(t)), 8);
		blade(m, pts, (t) => w * (0.6 + 0.4 * math.min(1, warp(t) * 2.5)) * math.sqrt(math.max(0.002, 1 - math.max(0, (warp(t) - 0.82) / 0.18) ** 2)), 0.028, flat, strip);
		// Engraved shaft on both faces.
		if (strip === "gold") for (const q of [-1, 1]) tube(m, pts.filter((_, i) => i > 1 && i < 6).map((p) => p.add(flat.Unit.mul(q * 0.027))), 0.011, false, 4, "dgold");
	};
	const tips = [V3(1.08, 1.34, 0.32), V3(1.18, 1.14, 0.5), V3(1.22, 0.92, 0.64), V3(1.2, 0.7, 0.72), V3(1.12, 0.5, 0.74)];
	tips.forEach((tip, i) => {
		const root = V3(0.72, 0.52 - i * 0.045, 0.02 + i * 0.05).add(flat.mul(-0.03 * i));
		const far = tip.add(flat.mul(-0.03 * i));
		feather(root, root.Lerp(far, 0.5).add(V3(0.07, -0.05, -0.02)), far, 0.1, "gold");
		const short = root.Lerp(far, 0.5);
		if (i < 4) feather(root.add(flat.mul(0.05)), root.Lerp(short, 0.5).add(V3(0.05, -0.02, 0)).add(flat.mul(0.05)), short.add(flat.mul(0.05)), 0.085, i % 2 === 0 ? "plain" : "black");
	});
	lathe(m, facing(V3(0.68, 0.43, 0), Vector3.xAxis), [[0.23, -0.02], [0.23, 0.06], [0.19, 0.1], [0.15, 0.07], [0.14, 0.07, "red"], [0, 0.13, "red"]], 6);
	m.mirror(from, true);
	// Low crown: a stacked hexagonal scute with a gem.
	lathe(m, new CFrame(0, 0.86, 0), [[0.27, -0.06], [0.27, 0.02], [0.23, 0.06], [0.17, 0.06], [0.15, 0.1, "black"], [0.13, 0.16], [0.1, 0.16]], 6, 1, PI / 6);
	gemBoss(m, new CFrame(0, 1.0, 0), 0.1);
	// Lamellar neck curtain, open at the face.
	const A0 = rad(62);
	const A1 = rad(298);
	const curtain: Surface = (u, v) => {
		const a = A1 + (A0 - A1) * u;
		const back = math.sin(((a - A0) / (A1 - A0)) * PI);
		const r = 0.69 + 0.03 * v + 0.16 * v * v * (0.4 + 0.6 * back) + 0.12 * v ** 5;
		return V3(r * sin(a), 0.36 - v * (0.74 + 0.1 * back), -r * cos(a));
	};
	sheet(m, curtain, 20, [{ to: 0.28, rows: 2, s: "lam", ur: 1.25 }, { to: 0.56, rows: 2, s: "lam", ur: 1.25, uo: 1 / 32 }, { to: 0.84, rows: 2, s: "lam", ur: 1.25 }, { to: 1, rows: 2, s: "fil", ur: 6 }], 0.04);
	const rim: Vector3[] = [];
	for (let i = 0; i <= 6; i++) rim.push(curtain(0, i / 6));
	for (let i = 1; i <= 24; i++) rim.push(curtain(i / 24, 1));
	for (let i = 5; i >= 0; i--) rim.push(curtain(1, i / 6));
	tube(m, rim, 0.04);
}

const SHELL_Y = [1.18, 0.95, 0.6, 0.1, -0.4, -0.8, -1.14];
const SHELL_X = [0.92, 0.99, 1.02, 1.02, 0.96, 0.88, 0.8];
const SHELL_Z = [0.61, 0.66, 0.69, 0.68, 0.63, 0.6, 0.54];
function shellAt(y: number): LuaTuple<[number, number]> {
	for (let i = 0; i < SHELL_Y.size() - 1; i++) {
		if (y >= SHELL_Y[i + 1]) {
			const t = math.clamp((y - SHELL_Y[i]) / (SHELL_Y[i + 1] - SHELL_Y[i]), 0, 1);
			return $tuple(SHELL_X[i] + (SHELL_X[i + 1] - SHELL_X[i]) * t, SHELL_Z[i] + (SHELL_Z[i + 1] - SHELL_Z[i]) * t);
		}
	}
	return $tuple(SHELL_X[SHELL_X.size() - 1], SHELL_Z[SHELL_Z.size() - 1]);
}
/** Front of the cuirass, h studs proud of it. */
const chestBend: Bend = (x, y, h) => {
	const [sx, sz] = shellAt(y);
	const q = math.min(0.985, math.abs(x) / (sx + 0.02));
	return V3(x, y, -sz * (1 - q ** 5) ** 0.2 - h);
};
/**
 * Domed tortoise carapace: hexagons of a regular grid wrapped on a dome, so they are largest in the middle and shrink to the rim.
 * place(x, y, h): x, y in -1..1 over the dome's face. rings = 1 gives 7 scutes, 2 gives 19.
 */
function carapace(m: Soup, rings: number, place: Bend, trim: number, gemR: number): void {
	const span = (rings * math.sqrt(3) + 1) * 1.0;
	const wrap = (q: Vector2) => {
		const d = q.Magnitude / span;
		return d < 1e-4 ? q : q.Unit.mul(sin(math.min(d, 1) * 1.32) / sin(1.32));
	};
	for (let a = -rings; a <= rings; a++) {
		for (let b = -rings; b <= rings; b++) {
			if (math.abs(a + b) > rings) continue;
			const c = new Vector2(a * 1.5, (b + a / 2) * math.sqrt(3));
			const outline: Vector2[] = [];
			for (let i = 0; i < 6; i++) {
				const p = c.add(new Vector2(cos((i * PI) / 3), sin((i * PI) / 3)).mul(0.985));
				const n = c.add(new Vector2(cos(((i + 1) * PI) / 3), sin(((i + 1) * PI) / 3)).mul(0.985));
				if (rings > 1) outline.push(wrap(p));
				else outline.push(wrap(p), wrap(p.add(n).div(2)));
			}
			let mid = Vector2.zero;
			for (const q of outline) mid = mid.add(q);
			mid = mid.div(outline.size());
			const size = outline[0].sub(mid).Magnitude;
			const w = math.min(trim, size * 0.3);
			plate(m, outline, mid, [[0, -0.03], [0, 0.03], [w, 0.045], [w * 2.2, 0.06, "black"]], "black", size * 0.22, place, 1);
			if (a === 0 && b === 0 && gemR > 0) {
				const o = place(0, 0, rings > 1 ? 0.07 : 0.03);
				gemBoss(m, facing(o, place(0, 0, 0.5).sub(o)), gemR);
			}
		}
	}
}

const MANTLE_Y = 0.22;
const mantlePlace: Bend = (x, y, h) => V3(x * 0.88, MANTLE_Y + y * 0.96, 0.9 + 0.42 * math.sqrt(math.max(0, 1 - 0.94 * (x * x + y * y))) + h + 0.08);
/** The chest emblem: x, y in -1..1 over a tall egg, broad end up. */
const HERO_Y = 0.25;
const heroPlace: Bend = (x, y, h) => chestBend(x * (0.54 + 0.035 * y), HERO_Y + y * 0.7, 0.13 + 0.19 * math.sqrt(math.max(0, 1 - 0.95 * (x * x + y * y))) + h);

/** A tortoise's back seen from above: three scutes down the spine, four either side, a scalloped rim; gold shows in the seams. */
function emblem(m: Soup): void {
	const E = (deg: number, k: number) => new Vector2(k * cos(rad(deg)), k * sin(rad(deg)));
	const ring = (u: number, k: number, h: number) => {
		const q = E(u * 360, k);
		return heroPlace(q.X, q.Y, h);
	};
	const rim = (u: number, h: number) => ring(u, 1 + 0.055 * math.abs(sin(u * 18 * PI)), h);
	sheet(m, (u, v) => ring(u, 0.89 * math.max(v, 0.02), 0), 40, [{ to: 1, rows: 4, s: "gold", ur: 1 }], 0.02, false);
	// One unbroken rim: crimson band, scalloped gold edge, and a wall down to the breastplate.
	sheet(m, (u, v) => ring(u, 0.88, 0.01).Lerp(rim(u, 0.01), v), 72, [{ to: 1, rows: 1, s: "plain", ur: 1 }], 0.02, false);
	sheet(m, (u, v) => rim(u, 0.01 - 0.16 * v), 72, [{ to: 1, rows: 1, s: "dgold", ur: 1 }], 0.02);
	tube(m, along((t) => rim(t, 0.015), 108).filter((_, i) => i < 108), 0.036, true, 5);
	tube(m, along((t) => ring(t, 0.88, 0.015), 40).filter((_, i) => i < 40), 0.018, true, 4);
	const scute = (o: Vector2[]) => {
		let mid = Vector2.zero;
		for (const q of o) mid = mid.add(q);
		mid = mid.div(o.size());
		// Growth rings: terraces with a groove between them.
		let near = 1;
		for (const q of o) near = math.min(near, q.sub(mid).Magnitude);
		const g = math.min(1, near / 0.32);
		plate(m, o, mid, [[0, -0.02, "black"], [0.028, -0.02, "black"], [0.04, 0.035, "black"], [0.1 * g, 0.05, "black"], [0.11 * g, 0.022, "dgold"], [0.125 * g, 0.055, "plain"], [0.2 * g, 0.07, "plain"], [0.21 * g, 0.045, "black"], [0.225 * g, 0.075, "plain"]], "red", 0.02, heroPlace, 1);
	};
	const v = (x: number, y: number) => new Vector2(x, y);
	const spine = [v(0.2, 0.82), v(0.42, 0.54), v(0.27, 0.27), v(0.42, 0), v(0.27, -0.27), v(0.42, -0.54), v(0.2, -0.82)];
	for (let k = 0; k < 3; k++) {
		const r = [spine[k * 2], spine[k * 2 + 1], spine[k * 2 + 2]];
		scute([...r, v(-r[2].X, r[2].Y), v(-r[1].X, r[1].Y), v(-r[0].X, r[0].Y)]);
	}
	const sides = [
		[spine[0], spine[1], E(40, 0.86), E(54, 0.86), E(66, 0.86), E(77, 0.85)],
		[spine[1], spine[2], spine[3], E(0, 0.86), E(13, 0.86), E(27, 0.86), E(40, 0.86)],
	];
	for (const side of sides) {
		for (const fy of [1, -1]) for (const fx of [1, -1]) scute(side.map((q) => v(q.X * fx, q.Y * fy)));
	}
	// Ruby at the collar.
	const at = facing(chestBend(0, 1.03, 0.12), V3(0, 0.2, -1));
	lathe(m, at, [[0.21, -0.14], [0.21, 0.03, "dgold"], [0.19, 0.06, "hi"], [0.15, 0.06], [0.13, 0.03, "dgold"]], 6);
	gemBoss(m, at.mul(new CFrame(0, 0.04, 0)), 0.11);
}


function torso(m: Soup): void {
	const shell: Surface = (u, v) => {
		const y = 1.18 - v * 2.32;
		const [sx, sz] = shellAt(y);
		const [x, z] = boxy(u * 2 * PI + PI, sx, sz, 0.4);
		return V3(x, y, z);
	};
	sheet(m, shell, 40, [{ to: 0.5, rows: 5, s: "red", ur: 4 }, { to: 1, rows: 4, s: "black", ur: 2 }], 0.03, false);
	{
		const [sx, sz] = shellAt(-1.12);
		tube(m, loop(sx, sz, -1.12, 0.4, 40), 0.05, true);
		tube(m, along((t) => V3(0.66 * sin(t * 2 * PI), 1.3 - 0.07 * cos(t * 2 * PI), -0.66 * cos(t * 2 * PI) - 0.02), 32).filter((_, i) => i < 32), 0.05, true);
		tube(m, loop(0.64, 0.54, 1.24, 0.8, 30), 0.1, true, 8, "plain", 0.8);
	}
	// Breast plates.
	const from = m.p.size();
	const breast = [
		new Vector2(0.04, 1.02), new Vector2(0.4, 1.06), new Vector2(0.72, 0.98), new Vector2(0.88, 0.72), new Vector2(0.9, 0.36), new Vector2(0.8, 0.0), new Vector2(0.52, -0.2), new Vector2(0.24, -0.2), new Vector2(0.04, -0.1), new Vector2(0.04, 0.5),
	];
	plate(m, breast, new Vector2(0.46, 0.44), edge(0.05, 0.08, "black"), "red", 0.05, chestBend, 3);
	for (const [x, y] of [[0.7, 0.86], [0.78, 0.2]]) rivet(m, chestBend(x, y, 0.1), V3(0.2, 0, -1), 0.05);
	m.mirror(from, true);
	emblem(m);
	// Lamellar belly: rows of real plates, each over the next one down.
	for (let row = 3; row >= 0; row--) {
		const top = 0.06 - row * 0.285;
		const cols = row % 2 === 0 ? 13 : 12;
		for (let c = 0; c < cols; c++) {
			const a = (c - (cols - 1) / 2) * rad(16.5);
			const o = [v2(-1, 0), v2(-1, -0.28), v2(-0.62, -0.4), v2(0, -0.44), v2(0.62, -0.4), v2(1, -0.28), v2(1, 0)];
			const on: Bend = (x, y, h) => {
				const ang = a + x * rad(8.1);
				// The top row sinks towards the sides, for a rounded upper edge.
				const yy = top + y - (row === 0 ? 0.24 * math.clamp((math.abs(ang) - rad(28)) / rad(50), 0, 1) ** 1.6 : 0);
				const [sx, sz] = shellAt(yy);
				const [px, pz] = polar(ang, sx, sz, 5);
				const out = 0.012 + h - y * 0.12;
				const d = V3(px / sx, 0, pz / sz).Unit;
				return V3(px, yy, pz).add(d.mul(out));
			};
			plate(m, o, v2(0, -0.2), [[0, -0.02, "dgold"], [0, 0.032, "gold"], [0.05, 0.026, "gold"]], "black", 0.02, on, 1);
		}
	}
	// Tortoise-shell mantle over the cape: domed, with a scalloped rim and a wall that closes it to the back.
	carapace(m, 2, mantlePlace, 0.035, 0.12);
	const rimAt = (t: number, k: number) => {
		const a = t * 2 * PI;
		const s = k * (1.04 + 0.06 * math.abs(cos(a * 6)));
		return mantlePlace(s * cos(a), s * sin(a), 0.0);
	};
	sheet(m, (u, v) => rimAt(u, math.max(v, 0.02)).sub(V3(0, 0, 0.02)), 48, [{ to: 0.8, rows: 3, s: "dgold", ur: 2 }, { to: 1, rows: 1, s: "dgold", ur: 2 }], 0.03, false);
	sheet(m, (u, v) => {
		const q = rimAt(u, 1);
		return V3(q.X * (1 - 0.06 * v), q.Y - (q.Y - MANTLE_Y) * 0.06 * v, q.Z - 0.4 * v);
	}, 48, [{ to: 1, rows: 1, s: "dgold", ur: 2 }], 0.02);
	tube(m, along((t) => rimAt(t, 1), 60).filter((_, i) => i < 60), 0.042, true);
}

function waist(m: Soup): void {
	const belt: Surface = (u, v) => {
		const [x, z] = boxy(u * 2 * PI + PI, 0.93, 0.68, 0.55);
		return V3(x, 0.17 - v * 0.32, z - 0.04);
	};
	sheet(m, belt, 36, [{ to: 1, rows: 1, s: "fil", ur: 5 }], 0.03, false);
	tube(m, loop(0.94, 0.69, 0.17, 0.55, 40, -0.04), 0.045, true);
	tube(m, loop(0.94, 0.69, -0.15, 0.55, 40, -0.04), 0.045, true);
	// Buckle and side bosses.
	const bk = facing(V3(0, 0.01, -0.72), V3(0, 0, -1));
	lathe(m, bk, [[0.36, -0.06], [0.36, 0.07], [0.32, 0.12], [0.28, 0.12], [0.26, 0.08], [0.17, 0.11, "fil"]], 6, 2);
	gemBoss(m, bk.mul(new CFrame(0, 0.1, 0)), 0.13);
	const from = m.p.size();
	lathe(m, facing(V3(0.56, 0.01, -0.7), V3(0.12, 0, -1)), [[0.17, -0.04], [0.17, 0.05], [0.14, 0.08], [0.11, 0.05], [0, 0.09, "red"]], 6);
	m.mirror(from, true);
	// Short tabard.
	const tab = [new Vector2(-0.24, -0.12), new Vector2(-0.27, -0.5), new Vector2(-0.2, -0.8), new Vector2(0, -1.02), new Vector2(0.2, -0.8), new Vector2(0.27, -0.5), new Vector2(0.24, -0.12)];
	plate(m, tab, new Vector2(0, -0.48), edge(0.065, 0.06), "red", 0.03, (x, y, h) => V3(x, y, -0.7 - h + 0.12 * (y + 0.12) + 0.4 * x * x), 2);
}

function shoulder(m: Soup, crest: boolean): void {
	const J = V3(-0.26, 0.45, -0.02).add(crest ? V3(1.2, 0.33, 0.1) : Vector3.zero); // shoulder joint, in the upper arm's or the chest's space
	const lames: [Vector3, Vector3, Vector3, number][] = [
		[V3(0.15, -0.16, 0), V3(0.7, -0.14, 0), V3(0.69, -0.52, 0), 0.48],
		[V3(0.1, 0.06, 0), V3(0.79, 0.1, 0), V3(0.79, -0.22, 0), 0.53],
		[V3(-0.04, 0.5, 0), V3(0.76, 0.5, 0), V3(0.73, 0.22, 0), 0.56],
		[V3(-0.11, 0.57, 0), V3(0.72, 0.58, 0), V3(1.12, 0.7, 0), 0.6],
	];
	lames.forEach(([a, b, c, rz], k) => {
		if (k >= 2 !== crest) return;
		const f: Surface = (u, v) => {
			const phi = (u * 2 - 1) * rad(82);
			const q = bez(a, b, c, v);
			const s = cos(phi);
			const pull = s ** 0.6;
			const x = a.X - 0.05 + (q.X - a.X + 0.05) * pull;
			const lift = v * v * 0.2 * (1 - s);
			return J.add(V3(x, q.Y - (k === 3 ? 0.34 : 0.26) * (1 - s) - lift, rz * sin(phi) * (0.8 + 0.2 * v)));
		};
		const skin: Strip = k % 2 === 0 ? "black" : "red";
		sheet(m, (u, v) => f(1 - u, v), 14, k === 3 ? [{ to: 0.8, rows: 5, s: skin, ur: 1 }, { to: 1, rows: 1, s: "fil", ur: 3 }] : k % 2 === 0 ? [{ to: 0.4, rows: 2, s: "black", ur: 1 }, { to: 1, rows: 4, s: "inlay", ur: 1 }] : [{ to: 1, rows: 6, s: skin, ur: 1 }], 0.035);
		for (const u of [0.13, 0.87]) {
			const n = f(u + 0.02, 0.86).sub(f(u - 0.02, 0.86)).Cross(f(u, 0.9).sub(f(u, 0.82))).Unit;
			rivet(m, f(u, 0.86).add(n.mul(n.Dot(V3(1, 0.4, 0)) < 0 ? -0.005 : 0.005)), n.Dot(f(u, 0.86).sub(J.sub(V3(0, 0.3, 0)))) < 0 ? n.mul(-1) : n, 0.042);
		}
		tube(m, along((t) => f(0.03 + 0.94 * t, 1), 16), (t) => 0.036 * math.min(1, 0.2 + 8 * math.min(t, 1 - t)), false, 5, k === 1 ? "black" : "gold");
		if (k === 3) {
			// Upturned claw at the crest of the top lame.
			const tip = f(0.5, 0.9);
			blade(m, curve(tip.sub(V3(0.3, 0.06, 0)), tip.add(V3(0.36, 0.06, 0)), tip.add(V3(0.48, 0.68, 0)), 12), (t) => 0.13 * (1 - t ** 1.5), 0.11, Vector3.zAxis);
			// Collar where the horn leaves the plate.
			const hp = (t: number) => bez(tip.sub(V3(0.3, 0.06, 0)), tip.add(V3(0.36, 0.06, 0)), tip.add(V3(0.48, 0.68, 0)), t);
			lathe(m, facing(hp(0.32), hp(0.36).sub(hp(0.28)), Vector3.zAxis), [[0.09, -0.06], [0.13, -0.05], [0.142, 0], [0.13, 0.05], [0.09, 0.06]], 10);
			// Hexagonal tortoise boss and gem on the top lame.
			const p = f(0.5, 0.42);
			const nrm = f(0.5, 0.5).sub(f(0.5, 0.34)).Cross(f(0.6, 0.42).sub(f(0.4, 0.42)));
			const up = nrm.Y < 0 ? nrm.mul(-1) : nrm;
			const cf = facing(p, up, Vector3.zAxis);
			lathe(m, cf, [[0.34, -0.12], [0.34, 0.05], [0.3, 0.1], [0.25, 0.1], [0.23, 0.06], [0.14, 0.12, "red"]], 6);
			gemBoss(m, cf.mul(new CFrame(0, 0.1, 0)), 0.12);
		}
	});
}

/** The lames that turn with the upper arm. */
function pauldron(m: Soup): void {
	shoulder(m, false);
}
/** Top lame and horn: fixed to the chest, or a raised arm would drive the horn into the head. */
function crests(m: Soup): void {
	shoulder(m, true);
	m.mirror(0, true);
}

/** boss = what sits on the outside of the cuff (point, outward, towards the elbow); the default is the hexagonal boss. */
function bracer(m: Soup, boss?: (at: Vector3, out: Vector3, up: Vector3) => void): void {
	const E = V3(-0.16, 0.39, 0);
	const W = V3(0.08, -0.6, -0.23);
	const y = E.sub(W).Unit;
	const x = Vector3.xAxis.sub(y.mul(y.X)).Unit;
	const cf = CFrame.fromMatrix(W, x, y);
	// A closed cuff round the forearm.
	const f: Surface = (u, v) => {
		const a = rad(-90) + u * 2 * PI;
		const k = 1 + 0.02 * v * v;
		const [bx, bz] = polar(a, 0.445 * k, 0.485 * k, 4);
		return cf.PointToWorldSpace(V3(bx, 0.04 + v * 0.7, bz + 0.11));
	};
	sheet(m, (u, v) => f(u, 1 - v), 20, [{ to: 0.8, rows: 2, s: "red", ur: 1.4 }, { to: 1, rows: 1, s: "fil", ur: 5 }], 0.03);
	for (const [v, rr] of [[0, 0.036], [0.2, 0.02], [1, 0.034]]) tube(m, along((t) => f(t, v), 20).filter((_, i) => i < 20), rr, true, 4);
	// Lids, so that no hollow or sleeve shows at either end.
	for (const v of [0.03, 0.97]) {
		const mid = f(0, v).add(f(0.5, v)).div(2);
		const top = v > 0.5 ? mid.add(y.mul(0.22)) : mid;
		sheet(m, (u, w) => f(u, v).Lerp(top, (v > 0.5 ? 0.6 : 0.75) * w), 20, [{ to: 1, rows: 1, s: v > 0.5 ? "plain" : "black", ur: 1 }], 0.01);
	}
	if (boss !== undefined) boss(f(0.5, 0.6), x, y);
	else lathe(m, facing(f(0.5, 0.6), x), [[0.2, -0.05], [0.2, 0.05], [0.17, 0.08], [0.14, 0.05], [0, 0.11, "black"]], 6);
}

function tasset(m: Soup, rows = 3, cols = 5, high = 0.62, pitch = 0.46, boss = true, cap: Strip = "red", allTrim?: Strip): void {
	const A0 = rad(-40);
	const A1 = rad(165);
	const spot = (ang: number, y: number, h: number) => {
		const t = math.clamp((0.95 - y) / 1.6, 0, 1.2);
		const [x, z] = polar(ang, 0.45 + 0.13 * t + h, 0.49 + 0.13 * t + h, 3.4);
		return V3(x + 0.02, y, z);
	};
	sheet(m, (u, v) => spot(A1 + (A0 - A1) * u, 0.95 - v * 1.42, -0.015), 16, [{ to: 1, rows: 4, s: "black", ur: 1 }], 0.03);
	for (let r = rows - 1; r >= 0; r--) {
		const top = 0.9 - r * pitch;
		const last = r === rows - 1;
		for (let c = 0; c < cols; c++) {
			const mid = A0 + ((A1 - A0) * (c + 0.5)) / cols;
			const half = ((A1 - A0) / cols) * 0.5;
			const o: Vector2[] = [
				new Vector2(-1, 0), new Vector2(-1, -0.35), new Vector2(-1, -0.74), new Vector2(-0.5, -0.9), new Vector2(0, -1), new Vector2(0.5, -0.9), new Vector2(1, -0.74), new Vector2(1, -0.35), new Vector2(1, 0), new Vector2(0, 0),
			].map((q) => new Vector2(q.X * 0.22, q.Y * high));
			const trim: Strip = allTrim ?? (last ? "gold" : "black");
			plate(m, o, new Vector2(0, -high * 0.5), [[0, -0.02, trim], [0, 0.035, trim], [0.02, 0.05, trim], [0.04, 0.03, trim]], cap, 0.02, (x, y, h) => spot(mid + (x / 0.22) * half, top + y, 0.02 + h + (-y / high) * 0.08), 1);
		}
	}
	// Knee cop: turns with the thigh and covers its end when the knee bends.
	const cop: Surface = (u, v) => {
		const a = rad(82) * (1 - 2 * u);
		const e = rad(48 - 128 * v);
		return V3(0.45 * sin(a) * cos(e) ** 0.35, -0.8 + 0.44 * sin(e), -0.52 * cos(a) ** 0.6 * cos(e) ** 0.6);
	};
	sheet(m, cop, 12, [{ to: 1, rows: 7, s: "red", ur: 0.6 }], 0.03);
	tube(m, along((t) => cop(t, 0), 12), 0.028);
	if (boss) lathe(m, facing(V3(0, -0.8, -0.5), V3(0, 0, -1)), [[0.27, -0.08], [0.27, 0.05], [0.235, 0.09], [0.2, 0.06], [0.1, 0.1, "black"], [0.08, 0.13], [0, 0.15]], 6);
	else {
		// One hexagonal scute on the knee: bevelled silver rim, black ring, lacquer field with a growth ring.
		const kc = facing(V3(0, -0.8, -0.5), V3(0, 0, -1), Vector3.yAxis);
		lathe(m, kc, [[0.22, -0.08], [0.22, 0.03, "dgold"], [0.2, 0.06, "hi"], [0.165, 0.06], [0.145, 0.035, "dgold"], [0.125, 0.05, "black"], [0.1, 0.06, "red"], [0.085, 0.065, "hi"], [0.07, 0.06, "red"], [0, 0.07, "red"]], 6, 1, PI / 6);
	}
}

function greave(m: Soup, bands: Band[] = [{ to: 0.76, rows: 3, s: "inlay", ur: 1 }, { to: 1, rows: 1, s: "fil", ur: 3 }], snake = false): void {
	// Wraps the shin and both sides (270 degrees); open at the calf, with the rear corners cut low so the knee can fold.
	const f: Surface = (u, v) => {
		const a = rad(135) * (1 - 2 * u);
		const back = math.clamp((math.abs(a) - rad(70)) / rad(65), 0, 1);
		const top = 0.36 - 0.26 * back;
		const h = 0.02 + 0.05 * v * v;
		const [x, z] = polar(a, 0.41 + h, 0.485 + h + 0.05 * math.max(0, cos(a)) ** 4, 4.6);
		return V3(x, top + (-0.36 - top) * v, z);
	};
	sheet(m, f, 24, bands, 0.03);
	const rim: Vector3[] = [];
	for (let i = 0; i <= 3; i++) rim.push(f(0, i / 3));
	for (let i = 1; i <= 24; i++) rim.push(f(i / 24, 1));
	for (let i = 2; i >= 0; i--) rim.push(f(1, i / 3));
	for (let i = 23; i >= 1; i--) rim.push(f(i / 24, 0));
	tube(m, rim, 0.028, true);
	if (snake) {
		// A fine sinuous silver line down the shin (the Black Tortoise's snake), with a row of scale beads along it.
		const at = (v: number) => {
			const u = 0.5 + 0.045 * sin(v * 5.5 * PI);
			const p = f(u, v);
			const n = f(u + 0.01, v).sub(f(u - 0.01, v)).Cross(f(u, v + 0.01).sub(f(u, v - 0.01))).Unit;
			return p.add((n.Z < 0 ? n : n.mul(-1)).mul(0.018));
		};
		const pts = along((t) => at(0.06 + t * 0.66), 40);
		blade(m, pts, (t) => 0.02 * math.min(1, 0.35 + 6 * t) * (1 - 0.45 * t), 0.012, V3(0, 0, -1), "hi");
		for (let i = 1; i < 6; i++) {
			const p = at(0.06 + (i / 6) * 0.66);
			rivet(m, p.add(V3(0, 0, -0.004)), V3(0, 0, -1), 0.026);
		}
	}
}

function boot(m: Soup, toe = true): void {
	// Side guard all round, sole trim, heel plate, ankle band, toe plate.
	const wall: Surface = (u, v) => {
		const a = -u * 2 * PI + PI;
		const heel = math.max(0, -cos(a)) ** 2;
		const [x, z] = polar(a, 0.425, 0.735, 9);
		return V3(x * (1 - 0.03 * v), -0.49 + v * (0.34 + 0.18 * heel), z * (1 - 0.03 * v));
	};
	sheet(m, wall, 24, [{ to: 0.36, rows: 1, s: "dgold", ur: 2 }, { to: 1, rows: 2, s: "red", ur: 2 }], 0.02);
	// Closed upper and shaft, so no bare black shows between the sole guard and the greave.
	const shaft = (u: number, y: number) => {
		const [x, z] = polar(-u * 2 * PI + PI, 0.415, 0.5, 8);
		return V3(x, y, z + 0.23);
	};
	sheet(m, (u, v) => wall(u, 1).Lerp(shaft(u, 0.06), v), 24, [{ to: 1, rows: 2, s: "plain", ur: 2 }], 0.02, false);
	sheet(m, (u, v) => shaft(u, 0.06 + 0.2 * v), 24, [{ to: 1, rows: 1, s: "plain", ur: 2 }], 0.02, false);
	tube(m, along((t) => wall(t, 0.36), 24).filter((_, i) => i < 24), 0.045, true, 4);
	tube(m, along((t) => wall(t, 1), 24).filter((_, i) => i < 24), 0.024, true, 4);
	tube(m, along((t) => {
		const [x, z] = polar(t * 2 * PI, 0.42, 0.5, 4);
		return V3(x, 0.1 + 0.04 * cos(t * 2 * PI), z + 0.22);
	}, 24).filter((_, i) => i < 24), 0.05, true, 4);
	if (!toe) return;
	lathe(m, facing(V3(0, -0.17, 0.71), V3(0, 0, 1)), [[0.2, -0.06], [0.2, 0.03], [0.17, 0.06], [0.14, 0.03], [0, 0.07, "black"]], 6);
	const cf = CFrame.fromMatrix(V3(0, -0.09, -0.5), Vector3.xAxis, V3(0, 0.38, 0.92).Unit);
	const o = [new Vector2(-0.3, -0.28), new Vector2(-0.31, -0.02), new Vector2(-0.18, 0.2), new Vector2(0, 0.38), new Vector2(0.18, 0.2), new Vector2(0.31, -0.02), new Vector2(0.3, -0.28), new Vector2(0, -0.32)];
	plate(m, o, new Vector2(0, 0), edge(0.045, 0.06), "black", 0.04, (x, y, h) => cf.PointToWorldSpace(V3(x * 0.9, y * 0.7, -h + 0.5 * x * x - 0.02)), 2);
}

/** Broad sabre in the frame and proportions of the stored weapon mesh: grip at (0.0855, -1.82), edge on +X, blade along +Y. */
function sabre(m: Soup): void {
	const X = 0.08;
	// Stations from hilt to tip: y, spine x, edge x.
	const st: [number, number, number][] = [
		[-0.95, -0.08, 0.17], [-0.5, -0.09, 0.17], [0, -0.11, 0.18], [0.5, -0.13, 0.22], [0.9, -0.16, 0.26], [1.2, -0.18, 0.25], [1.5, -0.21, 0.2], [1.75, -0.24, 0.13], [2, -0.28, 0.04], [2.2, -0.325, -0.07], [2.36, -0.37, -0.21], [2.45, -0.4, -0.38],
	];
	for (let i = 0; i < st.size() - 1; i++) {
		const sect = (e: [number, number, number]) => {
			const at = (f: number, z: number) => V3(e[1] + (e[2] - e[1]) * f, e[0], z);
			const k = math.min(1, (e[2] - e[1]) / 0.2);
			return [at(0, 0.045 * k), at(0.08, 0.058 * k), at(0.46, 0.056 * k), at(0.53, 0.044 * k), at(0.8, 0.036 * k), at(1, 0)];
		};
		const A = sect(st[i]);
		const B = sect(st[i + 1]);
		const strips: Strip[] = ["gold", i >= 8 ? "steel" : "fil", "gold", "steel", "steel"];
		const va = [0.04, 0.04, 0.04, 0, 0.7];
		const vb = [0.96, 0.96, 0.96, 0.68, 1];
		for (let k = 0; k < 5; k++) {
			const ua = (st[i][0] + 1) * 0.62;
			const ub = (st[i + 1][0] + 1) * 0.62;
			const t = [uvIn(strips[k], ua, va[k]), uvIn(strips[k], ua, vb[k]), uvIn(strips[k], ub, vb[k]), uvIn(strips[k], ub, va[k])];
			m.quad(A[k], A[k + 1], B[k + 1], B[k], t[0], t[1], t[2], t[3]);
			const bk = (p: Vector3) => V3(p.X, p.Y, -p.Z);
			m.quad(bk(B[k]), bk(B[k + 1]), bk(A[k + 1]), bk(A[k]), t[3], t[2], t[1], t[0]);
		}
		const w = uvIn("gold", st[i][0], 0.5);
		m.quad(A[0], B[0], V3(B[0].X, B[0].Y, -B[0].Z), V3(A[0].X, A[0].Y, -A[0].Z), w, w, w, w);
	}
	// Hexagonal guard with a gem on either face, and cloud quillons.
	lathe(m, new CFrame(X, -1.06, 0), [[0.1, -0.08], [0.17, -0.08], [0.29, -0.06, "fil"], [0.32, -0.065, "dgold"], [0.35, -0.02, "hi"], [0.35, 0.02, "gold"], [0.32, 0.065, "hi"], [0.29, 0.06, "dgold"], [0.17, 0.1, "fil"], [0.15, 0.2, "dgold"], [0.1, 0.22]], 6, 2);
	for (const z of [-1, 1]) {
		gemBoss(m, facing(V3(X, -0.88, z * 0.09), V3(0, 0, z)), 0.1);
		blade(m, curve(V3(X + z * 0.2, -1.02, 0), V3(X + z * 0.5, -1.0, 0), V3(X + z * 0.44, -0.66, 0), 6), (t) => 0.075 * (1 - t * t), 0.05, Vector3.zAxis);
	}
	// Bound grip and pommel.
	lathe(m, new CFrame(X, 0, 0), [[0.1, -1.1], [0.115, -1.6, "plain"], [0.1, -2.06, "plain"]], 10, 0.3);
	for (let i = 0; i < 4; i++) lathe(m, new CFrame(X, -1.22 - i * 0.26, 0), [[0.1, -0.03], [0.135, 0], [0.1, 0.03]], 10);
	lathe(m, new CFrame(X, -2.1, 0), [[0.08, 0.12], [0.17, 0.06], [0.2, -0.02], [0.17, -0.1], [0.09, -0.15]], 6);
	lathe(m, new CFrame(X, -2.24, 0), [[0.085, 0.02, "gem"], [0.07, -0.05, "gem"], [0, -0.09, "gem"]], 6);
}


// ---------------------------------------------------------------------------------------------------------------------
// Blue tier (tortoise_blue): the same Black Tortoise family a step below gold. Silver trim, navy lacquer, no gems, no wings or
// horns; a plain ribbed bowl, one hexagonal scute on the brow, the sternum and the buckle, and the bare cape at the back.
// ---------------------------------------------------------------------------------------------------------------------
function helmBlue(m: Soup): void {
	const bowl = (phi: number, th: number) => {
		const c = cos(th) ** 0.75;
		return V3(0.665 * c * sin(phi), 0.4 + 0.47 * sin(th), -0.685 * c * cos(phi));
	};
	sheet(m, (u, v) => bowl(-u * 2 * PI, (v * PI) / 2), 24, [{ to: 1, rows: 6, s: "red", ur: 3 }], 0.03, false);
	for (let i = 0; i < 6; i++) tube(m, along((t) => bowl((i / 6) * 2 * PI, 0.22 + t * 1.25).mul(1.035), 9), (t) => 0.048 - 0.016 * t, false, 6);
	// Brow band: bevelled silver rims round a cloud-scroll band.
	lathe(m, new CFrame(0, 0, 0), [[0.6, 0.31], [0.71, 0.3], [0.745, 0.33], [0.71, 0.36], [0.7, 0.48, "fil"], [0.73, 0.505], [0.71, 0.53], [0.6, 0.53]], 40, 3);
	// One hexagonal scute on the brow, with a rivet for a boss.
	// Seated on the bowl (its front is about 0.6 forward at this height, sloping back about 32 degrees).
	const tilt = new CFrame(0, 0.665, -0.6).mul(CFrame.Angles(rad(32), 0, 0));
	const bend: Bend = (x, y, h) => tilt.PointToWorldSpace(V3(x, y, -h + 0.9 * x * x));
	plate(m, polygon(6, 0.135, PI / 6), new Vector2(0, 0), [...edge(0.03, 0.045), [0.045, 0.045, "black"]], "red", 0.02, bend, 2);
	rivet(m, bend(0, 0, 0.045), tilt.LookVector, 0.038);
	// Low finial knop, and a low spine ridge over the crown from brow to nape (the gold helm's crest, cut down to a plain keel),
	// beaded like a snake's back.
	lathe(m, new CFrame(0, 0.84, 0), [[0.15, -0.05], [0.15, 0.02], [0.125, 0.06, "hi"], [0.085, 0.08], [0.07, 0.1, "dgold"], [0.05, 0.11], [0.06, 0.14, "hi"], [0, 0.17]], 8);
	const keel = (s: number) => {
		const psi = s * rad(78);
		return bowl(s < 0 ? 0 : PI, PI / 2 - math.abs(psi)).mul(1.03);
	};
	const ridge = along((t) => keel(-0.92 + t * 1.84), 30);
	blade(m, ridge, (t) => 0.11 * math.sin(PI * t) ** 0.7, 0.026, Vector3.xAxis, "gold");
	for (let i = 1; i < 9; i++) {
		if (i === 4 || i === 5) continue; // under the knop
		const p = keel(-0.92 + (i / 9) * 1.84);
		const up = p.sub(V3(0, 0.4, 0)).Unit;
		for (const sx of [-1, 1]) rivet(m, p.add(V3(sx * 0.034, 0, 0)).add(up.mul(0.02)), V3(sx, 0, 0).add(up).Unit, 0.024);
	}
	// Short lamellar neck guard, open at the face.
	const A0 = rad(66);
	const A1 = rad(294);
	const curtain: Surface = (u, v) => {
		const a = A1 + (A0 - A1) * u;
		const back = math.sin(((a - A0) / (A1 - A0)) * PI);
		const r = 0.69 + 0.03 * v + 0.12 * v * v * (0.4 + 0.6 * back);
		return V3(r * sin(a), 0.36 - v * (0.5 + 0.08 * back), -r * cos(a));
	};
	sheet(m, curtain, 18, [{ to: 0.42, rows: 2, s: "lam", ur: 1.25 }, { to: 0.84, rows: 2, s: "lam", ur: 1.25, uo: 1 / 32 }, { to: 1, rows: 1, s: "plain", ur: 4 }], 0.04);
	const rim: Vector3[] = [];
	for (let i = 0; i <= 5; i++) rim.push(curtain(0, i / 5));
	for (let i = 1; i <= 20; i++) rim.push(curtain(i / 20, 1));
	for (let i = 4; i >= 0; i--) rim.push(curtain(1, i / 5));
	tube(m, rim, 0.036);
}

function torsoBlue(m: Soup): void {
	const shell: Surface = (u, v) => {
		const y = 1.18 - v * 2.32;
		const [sx, sz] = shellAt(y);
		const [x, z] = boxy(u * 2 * PI + PI, sx, sz, 0.4);
		return V3(x, y, z);
	};
	sheet(m, shell, 40, [{ to: 0.5, rows: 5, s: "red", ur: 4 }, { to: 1, rows: 4, s: "black", ur: 2 }], 0.03, false);
	{
		const [sx, sz] = shellAt(-1.12);
		tube(m, loop(sx, sz, -1.12, 0.4, 40), 0.045, true);
		tube(m, along((t) => V3(0.66 * sin(t * 2 * PI), 1.3 - 0.07 * cos(t * 2 * PI), -0.66 * cos(t * 2 * PI) - 0.02), 32).filter((_, i) => i < 32), 0.045, true);
		tube(m, loop(0.64, 0.54, 1.24, 0.8, 30), 0.09, true, 8, "plain", 0.8);
	}
	// Breast plates, silver-rimmed navy, one rivet each.
	const from = m.p.size();
	const breast = [
		new Vector2(0.05, 1.02), new Vector2(0.4, 1.06), new Vector2(0.72, 0.98), new Vector2(0.88, 0.72), new Vector2(0.9, 0.36), new Vector2(0.8, 0.0), new Vector2(0.52, -0.2), new Vector2(0.24, -0.2), new Vector2(0.05, -0.1), new Vector2(0.05, 0.5),
	];
	plate(m, breast, new Vector2(0.46, 0.44), [...edge(0.075, 0.085), [0.085, 0.06, "black"], [0.1, 0.06, "black"], [0.108, 0.08, "hi"], [0.12, 0.08, "gold"], [0.13, 0.064, "dgold"]], "red", 0.05, chestBend, 3);
	rivet(m, chestBend(0.74, 0.84, 0.1), V3(0.2, 0, -1), 0.05);
	m.mirror(from, true);
	// A single hexagonal scute on the sternum, over the seam of the plates.
	const st = facing(chestBend(0, 0.5, 0.11), V3(0, 0.08, -1), Vector3.zAxis);
	lathe(m, st, [[0.23, -0.12], [0.23, 0.03, "dgold"], [0.205, 0.07, "hi"], [0.17, 0.07], [0.15, 0.04, "dgold"], [0.12, 0.06, "black"], [0.1, 0.08, "red"], [0, 0.1, "red"]], 6, 1, PI / 6);
	rivet(m, st.PointToWorldSpace(V3(0, 0.1, 0)), st.UpVector, 0.05);
	// Lamellar belly: fewer, broader plates than the red tier.
	for (let row = 3; row >= 0; row--) {
		const top = 0.06 - row * 0.285;
		const cols = row % 2 === 0 ? 9 : 8;
		for (let c = 0; c < cols; c++) {
			const a = (c - (cols - 1) / 2) * rad(23);
			const o = [v2(-1, 0), v2(-1, -0.28), v2(-0.62, -0.4), v2(0, -0.44), v2(0.62, -0.4), v2(1, -0.28), v2(1, 0)];
			const on: Bend = (x, y, h) => {
				const ang = a + x * rad(11.3);
				const yy = top + y - (row === 0 ? 0.24 * math.clamp((math.abs(ang) - rad(28)) / rad(50), 0, 1) ** 1.6 : 0);
				const [sx, sz] = shellAt(yy);
				const [px, pz] = polar(ang, sx, sz, 5);
				const out = 0.012 + h - y * 0.12;
				const d = V3(px / sx, 0, pz / sz).Unit;
				return V3(px, yy, pz).add(d.mul(out));
			};
			plate(m, o, v2(0, -0.2), [[0, -0.02, "dgold"], [0, 0.026, "dgold"], [0.02, 0.036, "hi"], [0.05, 0.03, "gold"], [0.065, 0.022, "dgold"]], "plain", 0.025, on, 1);
		}
	}
}

function waistBlue(m: Soup): void {
	const belt: Surface = (u, v) => {
		const [x, z] = boxy(u * 2 * PI + PI, 0.93, 0.68, 0.55);
		return V3(x, 0.15 - v * 0.28, z - 0.04);
	};
	sheet(m, belt, 36, [{ to: 1, rows: 1, s: "fil", ur: 5 }], 0.03, false);
	tube(m, loop(0.94, 0.69, 0.15, 0.55, 40, -0.04), 0.04, true);
	tube(m, loop(0.94, 0.69, -0.13, 0.55, 40, -0.04), 0.04, true);
	// Hexagonal buckle: silver frame, navy field, no stone.
	const bk = facing(V3(0, 0.01, -0.72), V3(0, 0, -1));
	lathe(m, bk, [[0.3, -0.06], [0.3, 0.06], [0.27, 0.1, "hi"], [0.23, 0.1], [0.21, 0.06, "dgold"], [0.17, 0.08, "red"], [0, 0.11, "red"]], 6, 2, PI / 6);
	rivet(m, bk.PointToWorldSpace(V3(0, 0.11, 0)), V3(0, 0, -1), 0.05);
}

// ---------------------------------------------------------------------------------------------------------------------
// White tier (tortoise_white): the plainest of the family. Tan leather with a faint pressed shell pattern, dark iron rims and
// rivets, linen bands with a running stitch. Helmet, breastplate and belt only: no shoulders, no leg armour, no cape.
// ---------------------------------------------------------------------------------------------------------------------
function helmWhite(m: Soup): void {
	const bowl = (phi: number, th: number) => {
		const c = cos(th) ** 0.75;
		return V3(0.665 * c * sin(phi), 0.4 + 0.45 * sin(th), -0.685 * c * cos(phi));
	};
	sheet(m, (u, v) => bowl(-u * 2 * PI, 0.06 + (v * (PI / 2 - 0.06))), 24, [{ to: 1, rows: 5, s: "red", ur: 2 }], 0.03, false);
	// Forged iron brow band with a rolled lower edge, eight rivets round it, and a small iron cap on the crown.
	lathe(m, new CFrame(0, 0, 0), [[0.6, 0.31], [0.705, 0.3], [0.738, 0.325, "hi"], [0.742, 0.4], [0.725, 0.44, "dgold"], [0.6, 0.45]], 40, 3);
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * 2 * PI + PI / 8;
		const d = V3(sin(a), 0, -cos(a));
		rivet(m, V3(0, 0.375, 0).add(d.mul(0.742)), d, 0.03);
	}
	lathe(m, new CFrame(0, 0.835, 0), [[0.16, -0.05], [0.16, 0.0], [0.135, 0.03, "hi"], [0.08, 0.045], [0, 0.05]], 8);
	rivet(m, V3(0, 0.885, 0), Vector3.yAxis, 0.035);
	// Neck flap in the same dark teal leather as the belt and collar, with a stitched linen hem.
	const A0 = rad(70);
	const A1 = rad(290);
	const flap: Surface = (u, v) => {
		const a = A1 + (A0 - A1) * u;
		const r = 0.7 + 0.1 * v * v;
		return V3(r * sin(a), 0.33 - v * 0.42, -r * cos(a));
	};
	sheet(m, flap, 16, [{ to: 0.8, rows: 1, s: "inlay", ur: 2 }, { to: 1, rows: 1, s: "plain", ur: 4 }], 0.035);
}

function torsoWhite(m: Soup): void {
	const shell: Surface = (u, v) => {
		const y = 1.18 - v * 2.32;
		const [sx, sz] = shellAt(y);
		const [x, z] = boxy(u * 2 * PI + PI, sx, sz, 0.4);
		return V3(x, y, z);
	};
	sheet(m, shell, 40, [{ to: 0.5, rows: 5, s: "red", ur: 4 }, { to: 1, rows: 4, s: "black", ur: 2 }], 0.03, false);
	{
		const [sx, sz] = shellAt(-1.12);
		tube(m, loop(sx, sz, -1.12, 0.4, 40), 0.035, true);
		// Collar roll in dyed dark teal leather (xuan), the one cool accent of the white tier.
		tube(m, loop(0.64, 0.54, 1.24, 0.8, 30), 0.08, true, 8, "inlay", 0.8);
	}
	// One domed leather plastron across the chest: iron rim, a stitched linen band inside it, six rivets.
	const half = [
		new Vector2(0.0, 1.0), new Vector2(0.4, 1.05), new Vector2(0.72, 0.97), new Vector2(0.87, 0.72), new Vector2(0.88, 0.36), new Vector2(0.78, 0.02), new Vector2(0.5, -0.18), new Vector2(0.0, -0.24),
	];
	const outline: Vector2[] = [...half];
	for (let i = half.size() - 2; i >= 1; i--) outline.push(new Vector2(-half[i].X, half[i].Y));
	plate(m, outline, new Vector2(0, 0.42), [...edge(0.05, 0.065), [0.07, 0.05, "plain"], [0.12, 0.05, "plain"], [0.125, 0.04, "red"]], "red", 0.1, chestBend, 4);
	for (const [x, y] of [[0.66, 0.9], [0.8, 0.36], [0.46, -0.08]]) {
		for (const sx of [-1, 1]) rivet(m, chestBend(sx * x, y, 0.085), V3(sx * 0.2, 0, -1), 0.035);
	}
}

function waistWhite(m: Soup): void {
	const belt: Surface = (u, v) => {
		const [x, z] = boxy(u * 2 * PI + PI, 0.93, 0.68, 0.55);
		return V3(x, 0.13 - v * 0.24, z - 0.04);
	};
	sheet(m, belt, 36, [{ to: 1, rows: 1, s: "inlay", ur: 5 }], 0.03, false);
	// Plain square iron buckle with a tongue.
	const bk = new CFrame(0, 0.01, -0.73);
	const sq = [v2(-0.17, -0.14), v2(0.17, -0.14), v2(0.17, 0.14), v2(-0.17, 0.14)];
	plate(m, sq, v2(0, 0), [[0, -0.03], [0, 0.03, "dgold"], [0.02, 0.05, "hi"], [0.04, 0.05], [0.055, 0.02, "dgold"]], "black", 0.0, (x, y, h) => bk.PointToWorldSpace(V3(x, y, -h + 0.25 * x * x)), 1);
	tube(m, [bk.PointToWorldSpace(V3(0, -0.1, -0.05)), bk.PointToWorldSpace(V3(0, 0.12, -0.05))], 0.022, false, 6);
	for (const du of [-0.17, -0.1, 0.1, 0.17]) {
		const p = belt(0.5 + du, 0.5);
		const out = V3(p.X, 0, p.Z + 0.04).Unit;
		rivet(m, p.add(out.mul(0.01)), out, 0.03);
	}
}

/** White boot (on the lower leg): a turned-down leather cuff with a dark iron rim, and an ankle strap with a square iron buckle outside. */
function bootWhite(m: Soup): void {
	const ring = (y: number, rx: number, rz: number) =>
		along((t) => {
			const [x, z] = polar(t * 2 * PI, rx, rz, 4.6);
			return V3(x, y, z);
		}, 28).filter((_, i) => i < 28);
	// The limb runs y -0.94..0.94 (half widths about 0.37 x 0.44, narrowing to the knee); the boot top shows at about y 0.8.
	sheet(m, (u, v) => {
		const [x, z] = polar(-u * 2 * PI + PI, 0.4 + 0.015 * v, 0.46 + 0.015 * v, 4.6);
		return V3(x, 0.8 - 0.24 * v, z);
	}, 28, [{ to: 1, rows: 1, s: "red", ur: 2 }], 0.02);
	tube(m, ring(0.8, 0.412, 0.472), 0.026, true, 5);
	tube(m, ring(0.56, 0.42, 0.48), 0.016, true, 4, "dgold");
	sheet(m, (u, v) => {
		const [x, z] = polar(-u * 2 * PI + PI, 0.385, 0.45, 4.6);
		return V3(x, -0.5 - 0.1 * v, z);
	}, 28, [{ to: 1, rows: 1, s: "black", ur: 3 }], 0.02);
	const cf = CFrame.fromMatrix(V3(0.39, -0.55, 0), Vector3.zAxis, Vector3.yAxis);
	const sq = [v2(-0.075, -0.065), v2(0.075, -0.065), v2(0.075, 0.065), v2(-0.075, 0.065)];
	plate(m, sq, v2(0, 0), [[0, -0.02], [0, 0.02, "dgold"], [0.012, 0.032, "hi"], [0.024, 0.032], [0.034, 0.012, "dgold"]], "black", 0, (x, y, h) => cf.PointToWorldSpace(V3(x, y, -h)), 1);
	tube(m, [cf.PointToWorldSpace(V3(0, -0.05, -0.03)), cf.PointToWorldSpace(V3(0, 0.06, -0.03))], 0.012, false, 5);
}

// ---------------------------------------------------------------------------------------------------------------------
// Legendary Grey Wolf (wolf_red): cold blue-grey steel engraved with claw marks, silver trim, grey fur, crimson accents and
// ice-blue gems (WOLF_STRIPS atlas). Fang-pointed plates and lamellae, a fur ruff, swept-back helm fins under a crescent.
// ---------------------------------------------------------------------------------------------------------------------
/** Frame at `pos` whose Z axis is `normal` and whose Y axis is kept near `up`: x, y lie on the surface, z points out of it. */
function frameOn(pos: Vector3, normal: Vector3, up = Vector3.yAxis): CFrame {
	const z = normal.Unit;
	const x = up.Cross(z).Unit;
	return CFrame.fromMatrix(pos, x, z.Cross(x), z);
}
/** Round ice gem: a bevelled silver collar and a domed cabochon, brighter towards its crown (no facets, no hexagon). cf's Y points out. */
function roundGem(m: Soup, cf: CFrame, r: number): void {
	lathe(m, cf, [[r * 1.32, -0.04], [r * 1.32, r * 0.18, "dgold"], [r * 1.24, r * 0.34, "hi"], [r * 1.08, r * 0.34], [r * 1.0, r * 0.18, "dgold"]], 16);
	m.solid(() => {
		const P = (k: number, i: number) => {
			const e = (k / 4) * (PI / 2);
			const a = (i / 16) * 2 * PI;
			return cf.PointToWorldSpace(V3(r * cos(e) * cos(a), r * 0.15 + r * 0.8 * sin(e), r * cos(e) * sin(a)));
		};
		for (let k = 0; k < 4; k++) {
			for (let i = 0; i < 16; i++) {
				const lit = k === 2 && (i === 5 || i === 6) ? 0.3 : 0;
				const g = (q: number) => uvIn("gem", 0.5, math.min(1, q + lit));
				m.quad(P(k, i), P(k, i + 1), P(k + 1, i + 1), P(k + 1, i), g(k * 0.22), g(k * 0.22), g(0.1 + (k + 1) * 0.22), g(0.1 + (k + 1) * 0.22));
			}
		}
	});
}
/** Round silver stud. */
function stud(m: Soup, pos: Vector3, axis: Vector3, r: number): void {
	lathe(m, facing(pos, axis), [[r, -0.01], [r, r * 0.25, "dgold"], [r * 0.85, r * 0.55, "hi"], [r * 0.4, r * 0.8], [0, r * 0.85]], 10);
}
/** A silver crescent: arc of radius r round `c` in the plane of x and y (unit vectors), from a0 to a1 (radians), tapered at both horns. */
function crescent(m: Soup, c: Vector3, x: Vector3, y: Vector3, r: number, a0: number, a1: number, w: number, strip: Strip = "gold"): void {
	const pts = along((t) => {
		const a = a0 + (a1 - a0) * t;
		return c.add(x.mul(r * cos(a))).add(y.mul(r * sin(a)));
	}, 20);
	blade(m, pts, (t) => w * math.sin(math.max(0.03, t) * PI) ** 0.8 + 0.003, 0.03, x.Cross(y), strip);
}
/** A band of fur hanging from a line: root(u) along it, out(u) the way the locks lie; n locks, each with a round tip, one texture lock each. */
function furBand(m: Soup, root: (u: number) => Vector3, out: (u: number) => Vector3, reach: number, drop: number, n: number): void {
	sheet(m, (u, v) => {
		const q = ((u * n) % 1) * 2 - 1;
		const L = 1 - 0.14 * q * q;
		return root(u).add(out(u).mul(reach * v * L + 0.05 * sin(v * PI))).add(V3(0, -drop * v * L, 0));
	}, n * 6, [{ to: 1, rows: 3, s: "fur", ur: (n * 40) / 1024 }], 0.03);
}
/** A claw: a tapered, hooked blade from `root`, first along `a`, then towards `b` (both offsets from root). */
function claw(m: Soup, root: Vector3, a: Vector3, b: Vector3, w: number, flat: Vector3, strip: Strip): void {
	blade(m, curve(root, root.add(a), root.add(b), 12), (t) => w * math.min(1, 0.4 + t * 4) * (1 - t) ** 1.1 + 0.003, 0.03, flat, strip);
}

function wolfHelm(m: Soup): void {
	const bowl = (phi: number, th: number) => {
		const c = cos(th) ** 0.75;
		return V3(0.665 * c * sin(phi), 0.4 + 0.5 * sin(th), -0.685 * c * cos(phi));
	};
	sheet(m, (u, v) => bowl(-u * 2 * PI, (v * PI) / 2), 26, [{ to: 1, rows: 7, s: "red", ur: 3 }], 0.03, false);
	for (let i = 0; i < 4; i++) tube(m, along((t) => bowl(((i + 0.5) / 4) * 2 * PI, t * 1.5), 7), 0.024);
	// Low keel from brow to nape.
	const keel = along((s) => {
		const p = s < 0.5 ? bowl(0, 0.62 + (PI / 2 - 0.62) * (s / 0.5)) : bowl(PI, PI / 2 - (PI / 2 - 0.5) * ((s - 0.5) / 0.5));
		return p.add(p.sub(V3(0, 0.4, 0)).Unit.mul(0.03));
	}, 24);
	blade(m, keel, (t) => 0.035 + 0.02 * sin(t * PI), 0.022, Vector3.xAxis, "gold");
	// Brow band.
	lathe(m, new CFrame(0, 0, 0), [[0.6, 0.31], [0.71, 0.3], [0.745, 0.33], [0.71, 0.36], [0.7, 0.5, "fil"], [0.735, 0.53], [0.71, 0.56], [0.6, 0.56]], 40, 3);
	// Forehead: a crimson shield with a round ice gem, and the great silver crescent rising over it.
	const tilt = new CFrame(0, 0.6, -0.75).mul(CFrame.Angles(rad(10), 0, 0));
	const shield = [v2(0, -0.24), v2(0.13, -0.16), v2(0.17, 0.06), v2(0.12, 0.2), v2(0, 0.25), v2(-0.12, 0.2), v2(-0.17, 0.06), v2(-0.13, -0.16)];
	plate(m, shield, v2(0, 0.02), [...thin(0.03, 0.06), [0.045, 0.065, "black"]], "plain", 0.02, (x, y, h) => tilt.PointToWorldSpace(V3(x, y, -h + 0.6 * x * x)), 2);
	roundGem(m, facing(tilt.PointToWorldSpace(V3(0, 0.03, -0.085)), tilt.LookVector), 0.075);
	const up = V3(0, 1, 0.22).Unit;
	crescent(m, V3(0, 1.18, -0.66), Vector3.xAxis, up, 0.54, rad(200), rad(340), 0.11);
	crescent(m, V3(0, 1.17, -0.67), Vector3.xAxis, up, 0.46, rad(214), rad(326), 0.036, "dgold");
	// Each side: a wolf-ear cheek guard swept back, and four silver plumes streaming back over it.
	const from = m.p.size();
	// Frame on the side of the head: x forward, y up, z out.
	const ec = CFrame.fromMatrix(V3(0.69, 0.1, 0.02), V3(0, 0, -1), Vector3.yAxis);
	const ear = [v2(0.26, 0.34), v2(0.3, 0.05), v2(0.26, -0.26), v2(0.12, -0.42), v2(-0.06, -0.42), v2(-0.24, -0.28), v2(-0.42, -0.02), v2(-0.56, 0.26), v2(-0.68, 0.52), v2(-0.42, 0.42), v2(-0.18, 0.4), v2(0.06, 0.4)];
	const earBend: Bend = (x, y, h) => ec.PointToWorldSpace(V3(x, y, h - 0.22 * x * x - 0.06 * math.max(0, -y)));
	plate(m, ear, v2(-0.04, 0.02), [...edge(0.04, 0.07), [0.06, 0.055, "black"], [0.07, 0.065, "dgold"]], "red", 0.04, earBend, 3);
	// Crimson inner ear, raised.
	const inner = ear.map((q) => q.sub(v2(-0.1, 0.04)).mul(0.5).add(v2(-0.14, 0.06)));
	plate(m, inner, v2(-0.14, 0.06), thin(0.025, 0.05), "plain", 0.02, (x, y, h) => earBend(x, y, h + 0.07), 2);
	stud(m, earBend(0.14, -0.22, 0.1), ec.ZVector, 0.04);
	stud(m, earBend(0.16, 0.24, 0.1), ec.ZVector, 0.04);
	// Plumes: long, thin, streaming back from the temple and curling down at the ends.
	const flat = V3(0.97, 0.06, -0.22).Unit;
	for (let i = 0; i < 4; i++) {
		const r = V3(0.68 + 0.02 * i, 0.68 - 0.07 * i, -0.04 + 0.05 * i);
		const tip = V3(0.9 - 0.02 * i, 0.74 - 0.13 * i, 1.22 - 0.07 * i);
		const pts = along((t) => {
			const a = r.Lerp(tip, t);
			return a.add(V3(0.04 * sin(t * PI), 0.16 * sin(t * PI * 0.8), 0));
		}, 14);
		const w = 0.085 - 0.01 * i;
		blade(m, pts, (t) => w * math.min(1, 0.35 + t * 5) * (1 - t) ** 0.8 + 0.003, 0.024, flat, i === 1 ? "plain" : "gold");
		if (i !== 1) for (const q of [-1, 1]) tube(m, pts.filter((_, k) => k > 1 && k < 11).map((p) => p.add(flat.mul(q * 0.022))), 0.008, false, 4, "dgold");
	}
	lathe(m, facing(V3(0.68, 0.6, 0.02), Vector3.xAxis), [[0.17, -0.02], [0.17, 0.05, "dgold"], [0.155, 0.08, "hi"], [0.12, 0.07], [0.11, 0.05, "black"]], 16);
	roundGem(m, facing(V3(0.74, 0.6, 0.02), Vector3.xAxis), 0.065);
	m.mirror(from, true);
	// Smooth neck guard of two lames, at the back only (the cheek guards cover the sides).
	const A0 = rad(112);
	const A1 = rad(248);
	for (const [v0, v1, push] of [[0, 0.58, 0.03], [0.46, 1, 0]] as [number, number, number][]) {
		const lame: Surface = (u, v) => {
			const vv = v0 + (v1 - v0) * v;
			const a = A1 + (A0 - A1) * u;
			const r = 0.7 + 0.05 * vv + 0.14 * vv * vv + push;
			return V3(r * sin(a), 0.38 - vv * 0.66, -r * cos(a));
		};
		sheet(m, lame, 16, [{ to: 1, rows: 2, s: "red", ur: 1 }], 0.035);
		const rim: Vector3[] = [];
		for (let i = 0; i <= 3; i++) rim.push(lame(0, i / 3));
		for (let i = 1; i <= 16; i++) rim.push(lame(i / 16, 1));
		for (let i = 2; i >= 0; i--) rim.push(lame(1, i / 3));
		tube(m, rim, 0.022, false, 5, "dgold");
	}
}

/** Thin bevel in dark silver: the edge of most wolf plates (only the outer contours carry a bright rim). */
const thin = (w: number, h: number): Step[] => [[0, -0.03], [0, h * 0.6, "dgold"], [w * 0.45, h, "dgold"], [w, h * 0.75, "dgold"]];
/** Heart-guard: a shield of the cuirass's own engraved steel over the sternum, a low crescent in relief, a thin dark bevel. */
function heartGuard(m: Soup): void {
	const hg = [v2(0, 0.86), v2(0.2, 0.8), v2(0.33, 0.62), v2(0.35, 0.38), v2(0.28, 0.16), v2(0.15, 0.0), v2(0, -0.1), v2(-0.15, 0.0), v2(-0.28, 0.16), v2(-0.35, 0.38), v2(-0.33, 0.62), v2(-0.2, 0.8)];
	plate(m, hg, v2(0, 0.42), [[0, 0.12], [0, 0.17, "dgold"], [0.025, 0.2, "dgold"], [0.05, 0.19, "dgold"]], "red", 0.06, chestBend, 4);
	crescent(m, chestBend(0, 0.5, 0.265), Vector3.xAxis, Vector3.yAxis, 0.13, rad(200), rad(340), 0.03, "red");
	// three claw-slash grooves raked across the lower shield: a dark blued cut with a bright lit wall on its upper side
	const onCap = (x: number, y: number, lift: number) => {
		const f = math.min(1, math.sqrt(x * x + (y - 0.42) * (y - 0.42)) / 0.4);
		return chestBend(x, y, 0.19 + 0.06 * (1 - f * f) + lift);
	};
	for (const dx of [-0.115, 0, 0.115]) {
		const path = (lift: number, o: number) =>
			along((t) => onCap(0.12 + dx - 0.2 * t + 0.035 * math.sin(t * PI) + o, 0.37 - 0.33 * t + o * 0.6, lift), 10);
		blade(m, path(0.01, 0), (t) => 0.028 * math.sin(math.min(1, t * 1.15) * PI) + 0.002, 0.008, V3(0, 0, -1), "black");
		tube(m, path(0.018, -0.03), (t) => 0.008 * math.sin(t * PI) + 0.0015, false, 4, "hi");
	}
}

function wolfTorso(m: Soup): void {
	const shell: Surface = (u, v) => {
		const y = 1.18 - v * 2.32;
		const [sx, sz] = shellAt(y);
		const [x, z] = boxy(u * 2 * PI + PI, sx, sz, 0.4);
		return V3(x, y, z);
	};
	sheet(m, shell, 40, [{ to: 0.5, rows: 5, s: "red", ur: 4 }, { to: 1, rows: 4, s: "black", ur: 2 }], 0.03, false);
	{
		const [sx, sz] = shellAt(-1.12);
		tube(m, loop(sx, sz, -1.12, 0.4, 40), 0.05, true);
		tube(m, along((t) => V3(0.66 * sin(t * 2 * PI), 1.3 - 0.07 * cos(t * 2 * PI), -0.66 * cos(t * 2 * PI) - 0.02), 32).filter((_, i) => i < 32), 0.045, true);
	}
	// One breastplate across the chest, no centre seam: engraved steel inside a double silver rim.
	const half = [v2(0.0, 1.02), v2(0.4, 1.06), v2(0.74, 0.98), v2(0.9, 0.7), v2(0.9, 0.32), v2(0.78, 0.0), v2(0.5, -0.16), v2(0.0, -0.22)];
	const outline: Vector2[] = [...half];
	for (let i = half.size() - 2; i >= 1; i--) outline.push(v2(-half[i].X, half[i].Y));
	plate(m, outline, v2(0, 0.42), [...edge(0.04, 0.09), [0.05, 0.07, "plain"], [0.075, 0.07, "plain"], [0.085, 0.085, "dgold"], [0.1, 0.075, "dgold"]], "red", 0.08, chestBend, 4);
	// Claw ribs: three raised silver slashes sweeping up and out over each side of the chest.
	const from = m.p.size();
	for (let k = 0; k < 3; k++) {
		const pts = along((t) => chestBend(0.47 + 0.36 * t + 0.02 * k, 0.0 + 0.17 * k + 0.4 * t - 0.06 * sin(t * PI), 0.135 + 0.02 * sin(t * PI)), 12);
		blade(m, pts, (t) => 0.04 * math.sin(math.max(0.04, t) * PI) ** 0.7 + 0.004, 0.026, V3(0.35, 0, -1).Unit, "gold");
	}
	stud(m, chestBend(0.74, 0.86, 0.11), V3(0.3, 0, -1), 0.045);
	m.mirror(from, true);
	heartGuard(m);
	// The ice gem at the collar (it pulses, see chestGemAt), cradled by a small crescent.
	const gemAt = chestBend(0, 0.97, 0.13);
	roundGem(m, facing(gemAt, V3(0, 0.25, -1)), 0.1);
	crescent(m, gemAt.add(V3(0, 0.01, -0.02)), Vector3.xAxis, Vector3.yAxis, 0.18, rad(205), rad(335), 0.04);
	// Belly: four laminar hoops, each over the one below, a silver rim and studs on each.
	for (let row = 3; row >= 0; row--) {
		const top = -0.1 - row * 0.25;
		const band = (u: number, v: number) => {
			const y = top - v * 0.29;
			const [sx, sz] = shellAt(y);
			const o = 0.015 + 0.014 * (3 - row) + 0.025 * v;
			const [x, z] = boxy(u * 2 * PI + PI, sx + o, sz + o, 0.4);
			return V3(x, y, z);
		};
		sheet(m, band, 40, [{ to: 1, rows: 2, s: row % 2 === 1 ? "plain" : "fil", ur: 6 }], 0.03);
		tube(m, along((t) => band(t, 1), 40).filter((_, i) => i < 40), 0.018, true, 5, "dgold");
		for (let i = 0; i < 7; i++) {
			const u = 0.5 + (i - 3) * 0.055;
			const p = band(u, 0.55);
			stud(m, p, V3(p.X, 0, p.Z).Unit, 0.035);
		}
	}
	// Fur collar: three tidy layered bands, open at the throat, the lowest round the shoulders.
	const collar: [number, number, number, number, number, number, number][] = [
		// rx, rz, y, reach, drop, front gap (radians), locks
		[0.94, 0.74, 1.06, 0.24, 0.36, 1.35, 15],
		[0.8, 0.64, 1.2, 0.26, 0.3, 0.95, 14],
		[0.66, 0.55, 1.31, 0.22, 0.22, 0.68, 12],
	];
	for (const [rx, rz, y, reach, drop, gap, n] of collar) {
		const at = (u: number) => gap + u * (2 * PI - 2 * gap);
		furBand(
			m,
			(u) => {
				const [x, z] = boxy(at(u), rx, rz, 0.7);
				return V3(x, y, z);
			},
			(u) => {
				const [x, z] = boxy(at(u), rx, rz, 0.7);
				return V3(x, 0, z).Unit;
			},
			reach,
			drop,
			n,
		);
	}
	// Back: two layered fur bands over the top of the cape.
	for (const [y, w, len, push, n] of [[0.66, 0.74, 0.36, 0, 6], [0.9, 0.84, 0.36, 0.035, 7]] as [number, number, number, number, number][]) {
		furBand(m, (u) => {
			const x = (u * 2 - 1) * w;
			return V3(x, y, 0.9 - 0.12 * x * x + push);
		}, () => V3(0, 0, 1), 0.06, len, n);
	}
}

function wolfWaist(m: Soup): void {
	const belt: Surface = (u, v) => {
		const [x, z] = boxy(u * 2 * PI + PI, 0.93, 0.68, 0.55);
		return V3(x, 0.17 - v * 0.32, z - 0.04);
	};
	sheet(m, belt, 36, [{ to: 1, rows: 1, s: "black", ur: 5 }], 0.03, false);
	tube(m, loop(0.94, 0.69, 0.17, 0.55, 40, -0.04), 0.04, true);
	tube(m, loop(0.94, 0.69, -0.15, 0.55, 40, -0.04), 0.04, true);
	for (let i = 0; i < 16; i++) {
		const a = (i / 16) * 2 * PI + PI / 16;
		if (math.min(a, 2 * PI - a) < 0.5) continue;
		const [x, z] = boxy(a, 0.95, 0.7, 0.55);
		stud(m, V3(x, 0.01, z - 0.04), V3(x, 0, z).Unit, 0.045);
	}
	// Buckle: a long, low strap plate of cloud scrollwork, a little off centre, closed by two short silver bars.
	const bk = frameOn(V3(-0.08, 0.01, -0.735), V3(0, 0, -1));
	const bkAt: Bend = (x, y, h) => bk.PointToWorldSpace(V3(x, y, h - 0.3 * (x - 0.08) * (x - 0.08)));
	sheet(m, (u, v) => bkAt(-0.36 + 0.72 * u, 0.075 - 0.15 * v, 0.035), 16, [{ to: 1, rows: 1, s: "fil", ur: 1.2 }], 0.02);
	tube(m, [bkAt(-0.37, 0.085, 0.035), bkAt(0.37, 0.085, 0.035), bkAt(0.37, -0.085, 0.035), bkAt(-0.37, -0.085, 0.035)], 0.016, true, 5, "dgold");
	for (const x of [-0.41, 0.41]) tube(m, [bkAt(x, -0.1, 0.04), bkAt(x, 0.1, 0.04)], 0.026, false, 6);
	// Apron: three round-foot scales down the front, each over the next.
	for (let k = 2; k >= 0; k--) {
		const w = 0.2 - 0.025 * k;
		const top = -0.12 - 0.2 * k;
		const o = [v2(-w, 0), v2(-w, -0.16), v2(-w * 0.8, -0.24), v2(-w * 0.4, -0.29), v2(0, -0.3), v2(w * 0.4, -0.29), v2(w * 0.8, -0.24), v2(w, -0.16), v2(w, 0)];
		plate(m, o, v2(0, -0.14), thin(0.03, 0.05), k === 2 ? "plain" : "red", 0.02, (x, y, h) => V3(x, top + y, -0.72 - h - 0.02 * (2 - k) + 0.12 * (top + y + 0.12) + 0.4 * x * x), 2);
	}
}

function wolfShoulder(m: Soup, crest: boolean): void {
	const J = V3(-0.26, 0.45, -0.02).add(crest ? V3(1.2, 0.33, 0.1) : Vector3.zero);
	const lames: [Vector3, Vector3, Vector3, number][] = [
		[V3(0.15, -0.16, 0), V3(0.7, -0.14, 0), V3(0.69, -0.52, 0), 0.48],
		[V3(0.1, 0.06, 0), V3(0.79, 0.1, 0), V3(0.79, -0.22, 0), 0.53],
		[V3(-0.04, 0.5, 0), V3(0.76, 0.5, 0), V3(0.73, 0.22, 0), 0.56],
		[V3(-0.11, 0.57, 0), V3(0.72, 0.58, 0), V3(1.12, 0.7, 0), 0.6],
	];
	lames.forEach(([a, b, c, rz], k) => {
		if (k >= 2 !== crest) return;
		const f: Surface = (u, v) => {
			const phi = (u * 2 - 1) * rad(82);
			const q = bez(a, b, c, v);
			const s = cos(phi);
			const pull = s ** 0.6;
			const x = a.X - 0.05 + (q.X - a.X + 0.05) * pull;
			const lift = v * v * 0.2 * (1 - s);
			return J.add(V3(x, q.Y - (k === 3 ? 0.34 : 0.26) * (1 - s) - lift, rz * sin(phi) * (0.8 + 0.2 * v)));
		};
		const bands: Band[] = k === 3 ? [{ to: 0.8, rows: 5, s: "red", ur: 1 }, { to: 1, rows: 1, s: "fil", ur: 3 }] : [{ to: 1, rows: 6, s: k === 1 ? "red" : "plain", ur: 1 }];
		sheet(m, (u, v) => f(1 - u, v), 14, bands, 0.035);
		const nrm = (u: number, v: number) => {
			const n = f(u + 0.02, v).sub(f(u - 0.02, v)).Cross(f(u, math.min(1, v + 0.04)).sub(f(u, v - 0.04))).Unit;
			return n.Dot(f(u, v).sub(J.sub(V3(0, 0.3, 0)))) < 0 ? n.mul(-1) : n;
		};
		for (const u of [0.13, 0.87]) stud(m, f(u, 0.86).add(nrm(u, 0.86).mul(0.006)), nrm(u, 0.86), 0.04);
		tube(m, along((t) => f(0.03 + 0.94 * t, 1), 16), (t) => 0.026 * math.min(1, 0.2 + 8 * math.min(t, 1 - t)), false, 5, "gold");
		const back = V3(0, 0, 1);
		if (k < 3) {
			// Hooked claws from the lower edge, sweeping back, in alternate silver and crimson; lower lames carry longer ones.
			const len = k === 0 ? 0.42 : k === 1 ? 0.36 : 0.3;
			for (let i = 0; i < 3; i++) {
				const u = 0.36 + 0.2 * i;
				const p = f(u, 0.96);
				const down = p.sub(f(u, 0.8)).Unit;
				claw(m, p.sub(down.mul(0.05)), down.mul(0.1).add(back.mul(len * 0.35)), down.mul(0.06).add(back.mul(len)).add(V3(0, 0.04, 0)), 0.075 - 0.008 * i, nrm(u, 0.97), i === 1 ? "plain" : "gold");
			}
		} else {
			// Top lame: three great claws raking back over the shoulder, and a round ice gem in front of them.
			for (let i = 0; i < 3; i++) {
				const r = f(0.34 + 0.16 * i, 0.5).add(V3(0.02, 0.02, 0));
				const len = 0.66 - 0.1 * i;
				claw(m, r, V3(0.05, 0.16 - 0.03 * i, len * 0.45), V3(0.06, 0.02 - 0.04 * i, len), 0.11 - 0.012 * i, V3(1, -0.2, 0).Unit, i === 1 ? "plain" : "gold");
			}
			const n = nrm(0.2, 0.42);
			roundGem(m, facing(f(0.2, 0.42).add(n.mul(0.02)), n, Vector3.zAxis), 0.07);
		}
	});
}
function wolfPauldron(m: Soup): void {
	wolfShoulder(m, false);
}
function wolfCrests(m: Soup): void {
	wolfShoulder(m, true);
	m.mirror(0, true);
}

/** Long splints hanging from a crimson band round the thigh, `len` studs long (the left side longer), and a laminar knee. */
function wolfTasset(m: Soup, len: number): void {
	const A0 = rad(-40);
	const A1 = rad(165);
	const spot = (ang: number, y: number, h: number) => {
		const t = math.clamp((0.95 - y) / 1.6, 0, 1.2);
		const [x, z] = polar(ang, 0.45 + 0.13 * t + h, 0.49 + 0.13 * t + h, 3.4);
		return V3(x + 0.02, y, z);
	};
	sheet(m, (u, v) => spot(A1 + (A0 - A1) * u, 0.95 - v * (len + 0.1), -0.015), 16, [{ to: 1, rows: 4, s: "black", ur: 1 }], 0.03);
	sheet(m, (u, v) => spot(A1 + (A0 - A1) * u, 0.96 - v * 0.16, 0.03), 16, [{ to: 1, rows: 1, s: "plain", ur: 4 }], 0.03);
	tube(m, along((t) => spot(A1 + (A0 - A1) * t, 0.96, 0.035), 16), 0.02, false, 5, "dgold");
	tube(m, along((t) => spot(A1 + (A0 - A1) * t, 0.8, 0.035), 16), 0.02, false, 5, "dgold");
	const n = 6;
	const half = (A1 - A0) / n / 2;
	for (let c = 0; c < n; c++) {
		const mid = A0 + (A1 - A0) * ((c + 0.5) / n);
		const lift = 0.02 + 0.018 * (c % 2);
		const L = len * (1 - 0.06 * math.abs(c - 1.5));
		const o = [v2(-1, 0), v2(-1, -0.7), v2(-0.92, -0.84), v2(-0.7, -0.94), v2(-0.36, -0.99), v2(0, -1), v2(0.36, -0.99), v2(0.7, -0.94), v2(0.92, -0.84), v2(1, -0.7), v2(1, 0)].map((q) => v2(q.X * 0.13, q.Y * L));
		const bend: Bend = (x, y, h) => spot(mid + (x / 0.13) * half * 0.94, 0.82 + y, lift + h + (-y / L) * 0.05);
		plate(m, o, v2(0, -L * 0.5), [[0, -0.02, "dgold"], [0, 0.03, "dgold"], [0.014, 0.04, "dgold"], [0.024, 0.03, "dgold"]], c === 1 || c === 4 ? "plain" : "red", 0.03, bend, 3);
		stud(m, bend(0, -0.08, 0.05), bend(0, -0.08, 1).sub(bend(0, -0.08, 0)).Unit, 0.035);
	}
	// Knee: a domed cop with three laminar silver arcs across it and a stud.
	const cop: Surface = (u, v) => {
		const a = rad(82) * (1 - 2 * u);
		const e = rad(48 - 128 * v);
		return V3(0.45 * sin(a) * cos(e) ** 0.35, -0.8 + 0.44 * sin(e), -0.52 * cos(a) ** 0.6 * cos(e) ** 0.6);
	};
	sheet(m, cop, 12, [{ to: 1, rows: 7, s: "plain", ur: 0.6 }], 0.03);
	tube(m, along((t) => cop(t, 0), 12), 0.028);
	const outOf = (p: Vector3) => p.sub(V3(0, -0.8, 0)).Unit;
	for (let k = 0; k < 3; k++) {
		const pts = along((t) => {
			const p = cop(0.18 + 0.64 * t, 0.42 + 0.14 * k);
			return p.add(outOf(p).mul(0.03));
		}, 12);
		blade(m, pts, (t) => 0.036 * math.sin(math.max(0.04, t) * PI) ** 0.5 + 0.004, 0.024, V3(0, 0.2, -1).Unit, "gold");
	}
	const c0 = cop(0.5, 0.32);
	stud(m, c0.add(outOf(c0).mul(0.02)), outOf(c0), 0.06);
}

function wolfGreave(m: Soup): void {
	greave(m, [{ to: 0.8, rows: 3, s: "fil", ur: 2 }, { to: 1, rows: 1, s: "plain", ur: 3 }]);
	// A raised silver ridge down the shin, ending in a small crescent.
	const pts = along((t) => {
		const y = 0.3 - t * 0.58;
		return V3(0, y, -0.57 - 0.04 * t * t);
	}, 10);
	blade(m, pts, (t) => 0.038 * (1 - 0.4 * t) + 0.004, 0.03, V3(0, 0, -1), "gold");
	stud(m, V3(0, 0.3, -0.6), V3(0, 0.2, -1).Unit, 0.05);
	crescent(m, V3(0, -0.2, -0.62), Vector3.xAxis, Vector3.yAxis, 0.14, rad(200), rad(340), 0.035);
}

function wolfBoot(m: Soup): void {
	boot(m, true);
	// Fur cuff round the ankle.
	const ring = (u: number) => {
		const [x, z] = polar(u * 2 * PI, 0.44, 0.52, 4);
		return V3(x, 0.26, z + 0.22);
	};
	furBand(m, ring, (u) => {
		const p = ring(u);
		return V3(p.X, 0.6, p.Z - 0.22).Unit;
	}, 0.1, 0.18, 14);
}

/** Long, nearly straight sabre with a clipped point, a crescent guard. Frame as sabre(): grip (0.0855, -1.82), edge +X (the convex side). */
function wolfSword(m: Soup): void {
	const X = 0.08;
	// y, spine x, edge x: the edge stays convex all the way, the spine is clipped towards the point.
	const st: [number, number, number][] = [
		[-0.95, -0.07, 0.15], [-0.5, -0.08, 0.155], [0, -0.09, 0.162], [0.5, -0.1, 0.172], [1, -0.11, 0.182], [1.4, -0.12, 0.186], [1.7, -0.13, 0.18], [1.95, -0.1, 0.165], [2.15, -0.03, 0.14], [2.32, 0.03, 0.11], [2.46, 0.07, 0.077],
	];
	for (let i = 0; i < st.size() - 1; i++) {
		const sect = (e: [number, number, number]) => {
			const at = (f: number, z: number) => V3(e[1] + (e[2] - e[1]) * f, e[0], z);
			const k = math.min(1, (e[2] - e[1]) / 0.2);
			return [at(0, 0.04 * k), at(0.1, 0.052 * k), at(0.42, 0.05 * k), at(0.5, 0.04 * k), at(0.78, 0.032 * k), at(1, 0)];
		};
		const A = sect(st[i]);
		const B = sect(st[i + 1]);
		// Spine silver, polished flat with the ice engraving, a bright ridge, the bevel, then the white cutting edge.
		const strips: Strip[] = ["gold", "etch", "hi", "steel", "steel"];
		const va = [0.04, 0.04, 0.04, 0, 0.7];
		const vb = [0.96, 0.96, 0.96, 0.62, 1];
		for (let k = 0; k < 5; k++) {
			const ua = (st[i][0] + 1) * 0.62;
			const ub = (st[i + 1][0] + 1) * 0.62;
			const t = [uvIn(strips[k], ua, va[k]), uvIn(strips[k], ua, vb[k]), uvIn(strips[k], ub, vb[k]), uvIn(strips[k], ub, va[k])];
			m.quad(A[k], A[k + 1], B[k + 1], B[k], t[0], t[1], t[2], t[3]);
			const bk = (p: Vector3) => V3(p.X, p.Y, -p.Z);
			m.quad(bk(B[k]), bk(B[k + 1]), bk(A[k + 1]), bk(A[k]), t[3], t[2], t[1], t[0]);
		}
		const w = uvIn("gold", st[i][0], 0.5);
		m.quad(A[0], B[0], V3(B[0].X, B[0].Y, -B[0].Z), V3(A[0].X, A[0].Y, -A[0].Z), w, w, w, w);
	}
	// Round guard with silver crescent arms reaching up beside the blade, a round ice gem on either face.
	lathe(m, new CFrame(X, -1.06, 0), [[0.1, -0.08], [0.17, -0.08], [0.26, -0.06, "black"], [0.29, -0.065, "dgold"], [0.31, -0.02, "hi"], [0.31, 0.02, "gold"], [0.29, 0.065, "hi"], [0.26, 0.06, "dgold"], [0.17, 0.09, "black"], [0.15, 0.18, "dgold"], [0.1, 0.2]], 16, 2);
	for (const z of [-1, 1]) {
		roundGem(m, facing(V3(X, -0.88, z * 0.09), V3(0, 0, z)), 0.09);
		blade(m, curve(V3(X + z * 0.22, -1.04, 0), V3(X + z * 0.52, -0.98, 0), V3(X + z * 0.36, -0.6, 0), 10), (t) => 0.07 * (1 - t) ** 1.1 + 0.003, 0.045, Vector3.zAxis);
	}
	// Leather grip in silver bands, a crescent pommel with ice gems.
	lathe(m, new CFrame(X, 0, 0), [[0.1, -1.1], [0.112, -1.6, "black"], [0.1, -2.06, "black"]], 10, 0.3);
	for (let i = 0; i < 4; i++) lathe(m, new CFrame(X, -1.22 - i * 0.26, 0), [[0.1, -0.025], [0.13, 0], [0.1, 0.025]], 10);
	lathe(m, new CFrame(X, -2.1, 0), [[0.08, 0.1], [0.16, 0.05], [0.18, -0.02, "hi"], [0.14, -0.12], [0.07, -0.24], [0, -0.32]], 12);
	for (const z of [-1, 1]) roundGem(m, facing(V3(X, -2.12, z * 0.13), V3(0, 0, z)), 0.055);
}

// ---------------------------------------------------------------------------------------------------------------------
// Designs, cache, fitting
// ---------------------------------------------------------------------------------------------------------------------
interface PieceDef {
	name: string;
	limb: string;
	ref: string;
	mirror: boolean;
	build: (m: Soup) => void;
}
interface Design {
	pieces: PieceDef[];
	/** Replaces the look of the stored weapon mesh, which stays as the invisible grip and trail carrier. */
	weapon: PieceDef[];
	/** Atlas layout, when not the standard one. */
	strips?: Record<Strip, [number, number]>;
}
function pair(name: string, ref: string, build: (m: Soup) => void): PieceDef[] {
	return [
		{ name: `${name}_Right`, limb: `Right${ref}`, ref, mirror: false, build },
		{ name: `${name}_Left`, limb: `Left${ref}`, ref, mirror: true, build },
	];
}
const DESIGNS: Record<string, Design> = {
	tortoise_white: {
		pieces: [
			{ name: "helm", limb: "Head", ref: "Head", mirror: false, build: helmWhite },
			{ name: "cuirass", limb: "UpperTorso", ref: "UpperTorso", mirror: false, build: torsoWhite },
			{ name: "belt", limb: "LowerTorso", ref: "LowerTorso", mirror: false, build: waistWhite },
			...pair("boot", "LowerLeg", bootWhite),
		],
		// The stored tortoise_1_weapon mesh stays as it is.
		weapon: [],
	},
	tortoise_blue: {
		pieces: [
			{ name: "helm", limb: "Head", ref: "Head", mirror: false, build: helmBlue },
			{ name: "cuirass", limb: "UpperTorso", ref: "UpperTorso", mirror: false, build: torsoBlue },
			{ name: "belt", limb: "LowerTorso", ref: "LowerTorso", mirror: false, build: waistBlue },
			...pair("pauldron", "UpperArm", pauldron),
			...pair("tasset", "UpperLeg", (m) => tasset(m, 2, 4, 0.78, 0.6, false, "black", "gold")),
			...pair("greave", "LowerLeg", (m) => greave(m, [{ to: 0.8, rows: 3, s: "black", ur: 1 }, { to: 1, rows: 1, s: "fil", ur: 3 }], true)),
			...pair("boot", "Foot", (m) => boot(m, false)),
		],
		// The stored tortoise_2_weapon mesh stays as it is.
		weapon: [],
	},
	tortoise_red: {
		pieces: [
			{ name: "helm", limb: "Head", ref: "Head", mirror: false, build: helm },
			{ name: "cuirass", limb: "UpperTorso", ref: "UpperTorso", mirror: false, build: torso },
			{ name: "belt", limb: "LowerTorso", ref: "LowerTorso", mirror: false, build: waist },
			{ name: "crests", limb: "UpperTorso", ref: "UpperTorso", mirror: false, build: crests },
			...pair("pauldron", "UpperArm", pauldron),
			...pair("bracer", "LowerArm", bracer),
			...pair("tasset", "UpperLeg", tasset),
			...pair("greave", "LowerLeg", greave),
			...pair("boot", "Foot", boot),
		],
		weapon: [{ name: "blade", limb: "", ref: "Weapon", mirror: false, build: sabre }],
	},
	wolf_red: {
		strips: WOLF_STRIPS,
		pieces: [
			{ name: "helm", limb: "Head", ref: "Head", mirror: false, build: wolfHelm },
			{ name: "cuirass", limb: "UpperTorso", ref: "UpperTorso", mirror: false, build: wolfTorso },
			{ name: "belt", limb: "LowerTorso", ref: "LowerTorso", mirror: false, build: wolfWaist },
			{ name: "crests", limb: "UpperTorso", ref: "UpperTorso", mirror: false, build: wolfCrests },
			...pair("pauldron", "UpperArm", wolfPauldron),
			...pair("bracer", "LowerArm", (m) =>
				bracer(m, (at, out, up) => {
					roundGem(m, facing(at.add(out.mul(0.01)), out, up), 0.075);
					crescent(m, at.add(out.mul(0.045)), out.Cross(up).Unit, up, 0.15, rad(200), rad(340), 0.04);
				}),
			),
			// Asymmetric: the left splints hang longer.
			{ name: "tasset_Right", limb: "RightUpperLeg", ref: "UpperLeg", mirror: false, build: (m) => wolfTasset(m, 1.1) },
			{ name: "tasset_Left", limb: "LeftUpperLeg", ref: "UpperLeg", mirror: true, build: (m) => wolfTasset(m, 1.5) },
			...pair("greave", "LowerLeg", wolfGreave),
			...pair("boot", "Foot", wolfBoot),
		],
		weapon: [{ name: "blade", limb: "", ref: "Weapon", mirror: false, build: wolfSword }],
	},
};

interface Proto {
	part: MeshPart;
	centre: Vector3;
	size: Vector3;
	limb: string;
	ref: string;
	name: string;
}
const CREASE = cos(rad(40));
const keyOf = (p: Vector3) => `${math.round(p.X * 2000)},${math.round(p.Y * 2000)},${math.round(p.Z * 2000)}`;

/** Turns a soup into a MeshPart with crease-aware smooth normals. Yields. */
function bake(s: Soup): { part: MeshPart; centre: Vector3; size: Vector3 } {
	let mn = s.p[0];
	let mx = s.p[0];
	for (const p of s.p) {
		mn = mn.Min(p);
		mx = mx.Max(p);
	}
	const centre = mn.add(mx).div(2);
	const em = AssetService.CreateEditableMesh() as EditableMesh | undefined;
	if (em === undefined) error("mesh budget");
	const verts = new Map<string, number>();
	const around = new Map<string, number[]>();
	const keys: string[] = [];
	const faceN: Vector3[] = [];
	for (let i = 0; i < s.p.size(); i++) {
		const k = keyOf(s.p[i]);
		keys.push(k);
		if (!verts.has(k)) {
			verts.set(k, em.AddVertex(s.p[i].sub(centre)));
			around.set(k, []);
		}
		if (i % 3 === 0) faceN.push(s.p[i + 1].sub(s.p[i]).Cross(s.p[i + 2].sub(s.p[i])));
		around.get(k)!.push(math.floor(i / 3));
	}
	for (let f = 0; f < faceN.size(); f++) {
		const ids = [0, 1, 2].map((j) => verts.get(keys[f * 3 + j])!);
		if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) continue;
		const face = em.AddTriangle(ids[0], ids[1], ids[2]);
		const own = faceN[f].Unit;
		const norms: number[] = [];
		const uvs: number[] = [];
		for (let j = 0; j < 3; j++) {
			let n = Vector3.zero;
			for (const o of around.get(keys[f * 3 + j])!) if (faceN[o].Unit.Dot(own) > CREASE) n = n.add(faceN[o]);
			norms.push(em.AddNormal(n.Magnitude > 0 ? n.Unit : own));
			let uv = s.uv[f * 3 + j];
			// Polished gold: the strip runs light to dark. Fronts take the light end, backs (which face the sun in a match) the dark one.
			const row = uv.Y * 1024;
			if (row >= STRIPS.gold[0] && row <= STRIPS.gold[1]) {
				const dir = n.Magnitude > 0 ? n.Unit : own;
				uv = uvIn("gold", uv.X, 0.5 - 0.15 * dir.Y + 0.28 * dir.Z);
			}
			uvs.push(em.AddUV(uv));
		}
		em.SetFaceNormals(face, norms);
		em.SetFaceUVs(face, uvs);
		if (f % 1500 === 1499) task.wait(); // spread the work over frames
	}
	// A growable EditableMesh books the worst case against the client's small mesh budget; a fixed-size copy only what it holds.
	const fixed = AssetService.CreateEditableMeshAsync(Content.fromObject(em), { FixedSize: true });
	em.Destroy();
	const part = AssetService.CreateMeshPartAsync(Content.fromObject(fixed));
	part.Anchored = false;
	part.CanCollide = false;
	part.CanTouch = false;
	part.CanQuery = false;
	part.Massless = true;
	return { part, centre, size: mx.sub(mn) };
}

const cache = new Map<string, Proto[] | "building" | "failed">();

/** The design's meshes, built on first use. Yields. Undefined when the engine refuses. */
function protosOf(designId: string, kind: "pieces" | "weapon"): Proto[] | undefined {
	const id = `${designId}/${kind}`;
	while (cache.get(id) === "building") task.wait();
	const hit = cache.get(id);
	if (hit === "failed") return undefined;
	if (hit !== undefined && hit !== "building") return hit;
	const design = DESIGNS[designId];
	cache.set(id, "building");
	const [ok, result] = pcall(() => {
		const out: Proto[] = [];
		for (const d of design[kind]) {
			const m = new Soup();
			layout = design.strips ?? STRIPS;
			d.build(m);
			layout = STRIPS;
			if (d.mirror) m.mirror(0, false);
			const b = bake(m);
			b.part.Name = `GearMesh_${d.name}`;
			out.push({ part: b.part, centre: b.centre, size: b.size, limb: d.limb, ref: d.ref, name: d.name });
			task.wait();
		}
		return out;
	});
	if (!ok) {
		warn(`[ornate] ${id} ????????{result}`);
		cache.set(id, "failed");
		return undefined;
	}
	cache.set(id, result);
	return result;
}

/** True when `id` names a design in this module. */
export function hasOrnateDesign(id: unknown): id is string {
	return typeIs(id, "string") && DESIGNS[id] !== undefined;
}

/** The gear slot of an ornate piece by its design name (helm, pauldron_Left, ...). The cuirass, belt, bracers, tassets, greaves and boots are chest. */
export function ornatePieceSlot(name: string): GearPieceSlot {
	if (name === "helm") return "helmet";
	if (name === "crests" || name === "pauldron_Left" || name === "pauldron_Right") return "shoulder";
	return "chest";
}

/** The distinct gear slots the pieces of a design fill (empty for an unknown design). */
export function ornatePieceSlots(id: string): GearPieceSlot[] {
	const out: GearPieceSlot[] = [];
	const design = DESIGNS[id];
	if (design === undefined) return out;
	for (const d of design.pieces) {
		const slot = ornatePieceSlot(d.name);
		if (!out.includes(slot)) out.push(slot);
	}
	return out;
}

function attach(p: Proto, limb: BasePart, parent: Instance, surface: SurfaceAppearance): void {
	const k = limb.Size.div(REF[p.ref]);
	const part = p.part.Clone();
	part.Size = p.size.mul(k);
	const rel = new CFrame(p.centre.mul(k));
	part.CFrame = limb.CFrame.mul(rel);
	part.Material = Enum.Material.Metal;
	surface.Clone().Parent = part;
	const weld = new Instance("Weld");
	weld.Part0 = limb;
	weld.Part1 = part;
	weld.C0 = rel;
	weld.Parent = part;
	part.Parent = parent;
}

/**
 * Welds the design's armour to the avatar's limbs, inside `gear`. surface = the atlas SurfaceAppearance of the set. keep = which
 * pieces (by design name) to put on; undefined puts on all. Yields while the meshes are built the first time. Returns false
 * (nothing attached) when they cannot be built or the gear is gone.
 */
export function equipOrnate(avatar: Model, gear: Folder, id: string, surface: SurfaceAppearance, keep?: (pieceName: string) => boolean): boolean {
	const protos = protosOf(id, "pieces");
	if (protos === undefined) return false;
	gear.SetAttribute("OrnateDesign", id); // read by the legendary fx for their theme
	for (const p of protos) {
		if (keep !== undefined && !keep(p.name)) continue;
		const limb = avatar.FindFirstChild(p.limb);
		if (limb === undefined || !limb.IsA("BasePart")) continue;
		attach(p, limb, gear, surface);
	}
	return true;
}

/** Shows the design's weapon on the (then invisible) stored weapon part. Yields on first use; keeps the stored look on failure. */
export function equipOrnateWeapon(weapon: BasePart, id: string, surface: SurfaceAppearance): void {
	const protos = protosOf(id, "weapon");
	if (protos === undefined || protos.size() === 0 || weapon.Parent === undefined) return;
	for (const p of protos) attach(p, weapon, weapon, surface);
	weapon.Transparency = 1;
	weapon.CastShadow = false;
}

/** A point of the authored geometry on a wearer's limb, in that limb's space. */
function onLimb(limb: BasePart, ref: string, p: Vector3): Vector3 {
	return p.mul(limb.Size.div(REF[ref]));
}
/** Where the chest ruby sits (UpperTorso space) and the guard ruby (space of the stored weapon part). */
export const chestGemAt = (torso: BasePart) => onLimb(torso, "UpperTorso", chestBend(0, 1.03, 0.3));
export const guardGemAt = (weapon: BasePart) => onLimb(weapon, "Weapon", V3(0.08, -0.88, -0.2));
