// Fx of legendary (tier 4) gear: ruby pulse on the chest and sword gems, sparse gold motes, a line-art tortoise seal
// on the grass, a crescent of gold and crimson silk on each slash and a glint on a hit. Well below the paid generals: no fire, bolts or
// wind. Everything hangs under the gear folder or the weapon part, so it goes when they go.
import * as fx from "./fx";
import { chestGemAt, guardGemAt } from "./gearOrnate";

const TweenService = game.GetService("TweenService");
const RunService = game.GetService("RunService");
const ContentProvider = game.GetService("ContentProvider");

/** The look of one set's fx: textures drawn by tools/make-legend-fx-textures.mjs (--wolf for the Grey Wolf), gem and mote colours. */
interface Theme {
	bed: string;
	ring: string;
	gua: string;
	shell: string;
	body: string[];
	edge: string;
	glow: string;
	needle: string;
	glint: string;
	gem: Color3;
	mote: Color3;
}
/** Black Tortoise: ruby, gold, carapace seal, crimson silk slash. */
const TORTOISE: Theme = {
	bed: "rbxassetid://105498192240214",
	ring: "rbxassetid://127309976259221",
	gua: "rbxassetid://132950842299012",
	shell: "rbxassetid://85329577186990",
	body: ["rbxassetid://125916005129304", "rbxassetid://124730716312848", "rbxassetid://123526256272914", "rbxassetid://134985592899637"],
	edge: "rbxassetid://94338328387851",
	glow: "rbxassetid://120773851124115",
	needle: "rbxassetid://101164363679115",
	glint: "rbxassetid://99196996665745",
	gem: Color3.fromRGB(255, 30, 50),
	mote: Color3.fromRGB(255, 222, 140),
};
/** Grey Wolf: ice-blue gems, silver motes, crescent and claw seal, ice slash with crimson threads. */
const WOLF: Theme = {
	bed: "rbxassetid://107673598447641",
	ring: "rbxassetid://82548417253516",
	gua: "rbxassetid://71446114946660",
	shell: "rbxassetid://135664584987170",
	body: ["rbxassetid://126755124035312", "rbxassetid://121382138462816", "rbxassetid://98574156788363", "rbxassetid://120189063958521"],
	edge: "rbxassetid://135929225553475",
	glow: "rbxassetid://97673712174854",
	needle: "rbxassetid://139572338899804",
	glint: "rbxassetid://101828124572011",
	gem: Color3.fromRGB(110, 196, 255),
	mote: Color3.fromRGB(205, 228, 255),
};
/** The theme of an ornate design ("wolf_red") or a gear weapon part ("wolf_4_weapon"); the tortoise one otherwise. */
const themeOf = (key: unknown): Theme => (typeIs(key, "string") && string.sub(key, 1, 5) === "wolf_" ? WOLF : TORTOISE);
/** Seal diameter (studs at avatar scale 1). */
const SEAL_SIZE = 5.6;
const SPARK = "rbxasset://textures/particles/sparkles_main.dds";

const seq = (...p: [number, number][]) => new NumberSequence(p.map(([t, v]) => new NumberSequenceKeypoint(t, v)));
const loop = (secs: number, style: Enum.EasingStyle, back: boolean) => new TweenInfo(secs, style, Enum.EasingDirection.InOut, -1, back);

function attachment(part: BasePart, world: Vector3): Attachment {
	const a = new Instance("Attachment");
	a.Name = "GearFx";
	a.Parent = part;
	a.WorldPosition = world;
	return a;
}

/** Slow breathing ruby light and glow on a gem. */
function gemPulse(part: BasePart, world: Vector3, k: number, colour: Color3): void {
	const at = attachment(part, world);
	const light = new Instance("PointLight");
	light.Color = colour;
	light.Range = 2.2 * k;
	light.Brightness = 0.3;
	light.Shadows = false;
	light.Parent = at;
	TweenService.Create(light, loop(1.8, Enum.EasingStyle.Sine, true), { Brightness: 1.6 }).Play();
	const glow = new Instance("ParticleEmitter");
	glow.Texture = SPARK;
	glow.Color = new ColorSequence(colour);
	glow.Rate = 0.55;
	glow.Lifetime = new NumberRange(3, 3);
	glow.Speed = new NumberRange(0, 0);
	glow.Size = seq([0, 0.3 * k], [0.5, 0.55 * k], [1, 0.3 * k]);
	glow.Transparency = seq([0, 1], [0.5, 0.45], [1, 1]);
	glow.LightEmission = 0.6;
	glow.LockedToPart = true;
	glow.Parent = at;
}

function goldMotes(part: BasePart, rate: number, k: number, colour: Color3): void {
	const e = new Instance("ParticleEmitter");
	e.Name = "GearFx";
	e.Texture = SPARK;
	e.Color = new ColorSequence(colour);
	e.Rate = rate;
	e.Lifetime = new NumberRange(1, 1.8);
	e.Size = seq([0, 0], [0.5, 0.11 * k], [1, 0]);
	e.Transparency = seq([0, 1], [0.5, 0.2], [1, 1]);
	e.Speed = new NumberRange(0.2, 0.6);
	e.Acceleration = new Vector3(0, 0.5, 0);
	e.LightEmission = 0.15;
	e.LightInfluence = 0;
	e.Shape = Enum.ParticleEmitterShape.Box;
	e.ShapeStyle = Enum.ParticleEmitterShapeStyle.Surface;
	e.Parent = part;
}

/**
 * Seal on the grass under the wearer: cloud border and trigrams turn slowly against each other round a still carapace, breathing.
 * It lies flat on the ground whatever the body does, dims on the run and goes out while he is knocked down or high in the air.
 */
function footSeal(avatar: Model, gear: Folder, k: number, theme: Theme): void {
	const root = avatar.FindFirstChild("HumanoidRootPart");
	const torso = avatar.FindFirstChild("UpperTorso");
	const hip = avatar.FindFirstChildOfClass("Humanoid")?.HipHeight ?? 0;
	if (root === undefined || !root.IsA("BasePart") || hip <= 0) return;
	const sole = hip + root.Size.Y / 2;
	const p = new Instance("Part");
	p.Name = "LegendSeal";
	p.Size = new Vector3(SEAL_SIZE * k, 0.05, SEAL_SIZE * k);
	p.Transparency = 1;
	p.Anchored = true;
	p.CanCollide = false;
	p.CanTouch = false;
	p.CanQuery = false;
	p.CastShadow = false;
	const gui = new Instance("SurfaceGui");
	gui.Face = Enum.NormalId.Top;
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = 1024 / (SEAL_SIZE * k);
	gui.LightInfluence = 0;
	gui.Brightness = 1.6;
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
	const layer = (id: string) => {
		const i = new Instance("ImageLabel");
		i.BackgroundTransparency = 1;
		i.Size = UDim2.fromScale(1, 1);
		i.Image = id;
		i.ImageTransparency = 1;
		i.Parent = gui;
		return i;
	};
	const bed = layer(theme.bed);
	const ring = layer(theme.ring);
	const gua = layer(theme.gua);
	const shell = layer(theme.shell);
	gui.Parent = p;
	// Gold flecks off the rim.
	const e = new Instance("ParticleEmitter");
	e.Texture = theme.needle;
	e.Rate = 3.5;
	e.Lifetime = new NumberRange(1.2, 2);
	e.Speed = new NumberRange(0.02, 0.05);
	e.Acceleration = new Vector3(0, 0.7, 0);
	e.Size = seq([0, 0], [0.3, 0.3 * k], [1, 0.1 * k]);
	e.Transparency = seq([0, 1], [0.25, 0.1], [1, 1]);
	e.LightInfluence = 0;
	e.LightEmission = 0.5;
	e.Shape = Enum.ParticleEmitterShape.Cylinder;
	e.ShapeStyle = Enum.ParticleEmitterShapeStyle.Surface;
	e.ShapeInOut = Enum.ParticleEmitterShapeInOut.Outward;
	e.Parent = p;
	p.Parent = gear;

	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = [game.Workspace.FindFirstChild("Actors") ?? avatar, avatar];
	const born = os.clock();
	let seen = false;
	let shown = 0;
	let speed = 0;
	let last = root.Position;
	const conn = RunService.RenderStepped.Connect((dt) => {
		if (!p.IsDescendantOf(game)) {
			if (seen || os.clock() - born > 30) conn.Disconnect();
			return;
		}
		seen = true;
		const at = root.Position;
		const move = at.sub(last).mul(new Vector3(1, 0, 1)).Magnitude / math.max(dt, 1e-3);
		last = at;
		speed += (move - speed) * (1 - math.exp(-dt * 6));
		// The pitch under him: big flat anchored parts only, so a ball or a prop never lifts the seal.
		const hit = game.Workspace.Raycast(at, new Vector3(0, -40, 0), params);
		const big = hit !== undefined && hit.Normal.Y > 0.98 && (hit.Instance.IsA("Terrain") || hit.Instance.Size.X > 12);
		const ground = big ? hit.Position.Y : at.Y - sole;
		p.CFrame = new CFrame(at.X, ground + 0.12, at.Z);
		const lying = torso !== undefined && torso.IsA("BasePart") && torso.CFrame.UpVector.Y < 0.5;
		const want = lying || at.Y - sole - ground > 4 ? 0 : 1 - 0.55 * math.clamp((speed - 2) / 10, 0, 1);
		shown += (want - shown) * (1 - math.exp(-dt * 5));
		const t = os.clock() - born;
		const breath = 0.5 + 0.5 * math.sin(t * 1.9);
		ring.Rotation = (t * 9) % 360;
		gua.Rotation = (-t * 5) % 360;
		ring.ImageTransparency = 1 - shown * (0.75 + 0.25 * breath);
		gua.ImageTransparency = 1 - shown * (0.72 + 0.28 * (0.5 + 0.5 * math.sin(t * 1.9 - 1)));
		shell.ImageTransparency = 1 - shown * (0.65 + 0.35 * (0.5 + 0.5 * math.sin(t * 1.9 - 2)));
		bed.ImageTransparency = 1 - 0.75 * shown;
		e.Enabled = shown > 0.6;
	});
}

/**
 * The local player's yellow disc would cover the seal: once the seal is there, the disc (a cylinder lying with +X up) becomes a thin
 * ring just outside it, which stays lit whatever the seal does.
 */
export function outlineMarker(disc: Part, gear: Folder): void {
	const apply = (seal: Instance) => {
		if (seal.Name !== "LegendSeal" || !seal.IsA("BasePart") || disc.FindFirstChild("Outline") !== undefined) return;
		const d = seal.Size.X * 1.07;
		disc.Size = new Vector3(disc.Size.X, d, d);
		disc.Transparency = 1;
		const gui = new Instance("SurfaceGui");
		gui.Name = "Outline";
		gui.Face = Enum.NormalId.Right;
		gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
		gui.PixelsPerStud = 100;
		gui.LightInfluence = 0;
		const f = new Instance("Frame");
		f.BackgroundTransparency = 1;
		f.AnchorPoint = new Vector2(0.5, 0.5);
		f.Position = UDim2.fromScale(0.5, 0.5);
		f.Size = new UDim2(1, -24, 1, -24);
		const corner = new Instance("UICorner");
		corner.CornerRadius = new UDim(0.5, 0);
		corner.Parent = f;
		const line = new Instance("UIStroke");
		line.Color = disc.Color;
		line.Thickness = 9;
		line.Transparency = 0.1;
		line.Parent = f;
		f.Parent = gui;
		gui.Parent = disc;
	};
	gear.GetChildren().forEach(apply);
	gear.ChildAdded.Connect(apply);
}

/** k = avatar scale. Call once the armour's meshes are on. */
export function addLegendArmourFx(avatar: Model, gear: Folder, k: number): void {
	const theme = themeOf(gear.GetAttribute("OrnateDesign"));
	const torso = avatar.FindFirstChild("UpperTorso");
	const cuirass = gear.FindFirstChild("GearMesh_cuirass");
	if (torso?.IsA("BasePart") && cuirass?.IsA("BasePart")) gemPulse(cuirass, torso.CFrame.mul(chestGemAt(torso)), k, theme.gem);
	for (const name of ["belt", "tasset_Left", "tasset_Right", "pauldron_Left", "pauldron_Right"]) {
		const part = gear.FindFirstChild(`GearMesh_${name}`);
		if (part?.IsA("BasePart")) goldMotes(part, 1.2, k, theme.mote);
	}
	footSeal(avatar, gear, k, theme);
}

export function addLegendWeaponFx(weapon: BasePart, k: number): void {
	const theme = themeOf(weapon.Name);
	gemPulse(weapon, weapon.CFrame.mul(guardGemAt(weapon)), k * 0.8, theme.gem);
	goldMotes(weapon, 3, k, theme.mote);
	// Glint of a hit, fired by legendHit.
	const at = attachment(weapon, weapon.Position);
	at.Name = "LegendGlint";
	const e = new Instance("ParticleEmitter");
	e.Texture = theme.glint;
	e.Enabled = false;
	e.Lifetime = new NumberRange(0.22, 0.22);
	e.Speed = new NumberRange(0, 0);
	e.Rotation = new NumberRange(-12, 12);
	e.Size = seq([0, 1.2 * k], [0.25, 2.3 * k], [1, 2.7 * k]);
	e.Transparency = seq([0, 0], [0.4, 0.1], [1, 1]);
	e.LightEmission = 0.7;
	e.LightInfluence = 0;
	e.ZOffset = 3;
	e.Parent = at;
}

/** A blow of `attacker` landed at `pos`: a crisp gold glint, when he carries a legendary gear weapon. */
export function legendHit(attacker: Model | undefined, pos: Vector3): void {
	const own = attacker?.FindFirstChild("LegendGlint", true)?.FindFirstChildOfClass("ParticleEmitter");
	if (own === undefined) return;
	// On a part of its own at the spot: Emit works from where its parent was last drawn, and the blade is moving.
	const host = fx.anchorPart(pos);
	host.Name = "LegendHit";
	const e = own.Clone();
	e.Parent = host;
	fx.expire(host, 1);
	task.delay(0.02, () => e.Emit(1));
	task.delay(0.6, () => host.Destroy());
}

export interface LegendSlash {
	/** A strike starts / its blade stops cutting. */
	begin(): void;
	stop(): void;
	/** A hit interrupts the strike before its normal fade. */
	cancel(): void;
	/** Every frame, after the pose. */
	step(dt: number, speed?: number): void;
	/** Seconds since the strike began (huge when idle). */
	age(): number;
	destroy(): void;
}

/** Seconds: the crescent starts to dissolve, and is gone. */
const ERODE_FROM = 0.14;
const SLASH_END = 0.41;
const MAX_ARC = math.rad(90);

/** Angle between two vectors, and the direction a part t of the way round from a to b. */
const turn = (a: Vector3, b: Vector3) => math.acos(math.clamp(a.Unit.Dot(b.Unit), -1, 1));
function slerp(a: Vector3, b: Vector3, t: number): Vector3 {
	const w = turn(a, b);
	if (w < 0.01 || w > 3.1) return a.Unit.Lerp(b.Unit, t).Unit;
	return a.Unit.mul(math.sin((1 - t) * w)).add(b.Unit.mul(math.sin(t * w))).div(math.sin(w));
}

/**
 * Crescent slash: the tip's path this strike, in the body's own space, fitted with one cubic curve and drawn by stacked Beams of 48
 * segments (round at any frame rate, unlike a Trail): crimson afterglow, silk body in four stages of erosion, white-gold edge.
 */
export function createLegendSlash(avatar: Model, weapon: BasePart, grip: Vector3): LegendSlash | undefined {
	const theme = themeOf(weapon.Name);
	const root = avatar.FindFirstChild("HumanoidRootPart");
	if (root === undefined || !root.IsA("BasePart")) return undefined;
	const torso = avatar.FindFirstChild("UpperTorso");
	const endAttr = weapon.GetAttribute("BladeEnd");
	const tipAt = (typeIs(endAttr, "Vector3") ? endAttr : new Vector3(0, 0.5, 0)).mul(weapon.Size);
	const innerAt = grip.Lerp(tipAt, 0.3);
	const reach = tipAt.sub(innerAt).Magnitude;
	const width = reach * 0.46;

	const folder = new Instance("Folder");
	folder.Name = "LegendSlash";
	const a0 = new Instance("Attachment");
	const a1 = new Instance("Attachment");
	for (const a of [a0, a1]) {
		a.Name = "LegendSlash";
		a.Parent = root;
	}
	const beam = (id: string, z: number, emission: number, brightness: number) => {
		const b = new Instance("Beam");
		b.Attachment0 = a0;
		b.Attachment1 = a1;
		b.Texture = id;
		b.TextureMode = Enum.TextureMode.Stretch;
		b.TextureLength = 1;
		b.TextureSpeed = 0;
		b.FaceCamera = false;
		b.Segments = 48;
		b.Width0 = width;
		b.Width1 = width;
		b.Color = new ColorSequence(new Color3(1, 1, 1));
		b.LightInfluence = 0;
		b.LightEmission = emission;
		b.Brightness = brightness;
		b.ZOffset = z;
		// Enabled but clear while idle, so that the texture is in memory for the first strike.
		b.Transparency = new NumberSequence(1);
		b.Parent = folder;
		return b;
	};
	const glow = beam(theme.glow, 0, 0.1, 1);
	const body = theme.body.map((id, i) => beam(id, 0.02 + i * 0.01, 0.1, 1.6));
	const edge = beam(theme.edge, 0.08, 0.75, 1.6);
	folder.Parent = avatar.FindFirstChild("Weapon") ?? avatar;
	task.spawn(() => ContentProvider.PreloadAsync([glow, ...body, edge]));

	const sparkAt = new Instance("Attachment");
	sparkAt.Name = "LegendSlash";
	sparkAt.Parent = root;
	const sparks = new Instance("ParticleEmitter");
	sparks.Texture = theme.needle;
	sparks.Enabled = false;
	sparks.EmissionDirection = Enum.NormalId.Front;
	sparks.SpreadAngle = new Vector2(14, 14);
	sparks.Speed = new NumberRange(2, 6);
	sparks.Drag = 5;
	sparks.Acceleration = new Vector3(0, -6, 0);
	sparks.Lifetime = new NumberRange(0.12, 0.28);
	sparks.Orientation = Enum.ParticleOrientation.VelocityParallel;
	sparks.Size = seq([0, reach * 0.13], [1, reach * 0.04]);
	sparks.Transparency = seq([0, 0], [0.5, 0.15], [1, 1]);
	sparks.LightEmission = 0.8;
	sparks.LightInfluence = 0;
	sparks.Parent = sparkAt;

	let age = math.huge;
	let cutting = false;
	let pts: Vector3[] = [];
	let outs: Vector3[] = [];
	let tips: Vector3[] = []; // from the chest
	let lastTip: Vector3 | undefined;
	let lastOut: Vector3 | undefined;
	let lastStep = Vector3.zero;
	let sparkDue = false;

	/**
	 * Adds the blade's place to the path. The gap since the last frame is filled by turning about the chest, so the sweep stays
	 * a round arc even when a slow frame rate gives only a few samples of it.
	 */
	function sample(): void {
		const base = (root as BasePart).CFrame;
		const pivot = torso !== undefined && torso.IsA("BasePart") ? base.PointToObjectSpace(torso.Position) : Vector3.zero;
		const tip = base.PointToObjectSpace(weapon.CFrame.mul(tipAt)).sub(pivot);
		const out = tip.sub(base.PointToObjectSpace(weapon.CFrame.mul(innerAt)).sub(pivot)).Unit;
		const from = lastTip;
		const fromOut = lastOut;
		if (from !== undefined && tip.sub(from).Magnitude < reach * 0.02) return;
		// One way only: the end of the wind-up is dropped when the blade turns round, the rebound after the cut is left out.
		const step = from !== undefined ? tip.sub(from) : Vector3.zero;
		if (step.Dot(lastStep) < 0) {
			if (age > 0.15) return;
			pts = [];
			outs = [];
			tips = [];
		}
		lastStep = step;
		lastTip = tip;
		lastOut = out;
		const n = from === undefined ? 1 : math.max(1, math.ceil(turn(from, tip) / math.rad(7)));
		for (let i = 1; i <= n; i++) {
			const t = i / n;
			const p = from === undefined ? tip : slerp(from, tip, t).mul(from.Magnitude + (tip.Magnitude - from.Magnitude) * t);
			const o = fromOut === undefined ? out : slerp(fromOut, out, t);
			tips.push(p);
			outs.push(o);
			pts.push(p.add(pivot).sub(o.mul(width * 0.38))); // the edge is drawn at 12 % of the texture's height
		}
		// The tail follows the blade: never more than MAX_ARC of it, which also keeps the single curve true to the path.
		while (pts.size() > 3 && turn(tips[0], tip) > MAX_ARC) {
			tips.shift();
			outs.shift();
			pts.shift();
		}
		// Sparks leave a tip that is well into its cut. Emit works from where the attachment was drawn, so they go a frame later.
		if (sparkDue) sparks.Emit(2);
		sparkDue = false;
		if (from !== undefined && step.Magnitude > reach * 0.1) {
			sparkAt.CFrame = CFrame.lookAlong(tip.add(pivot), step);
			sparkDue = turn(tips[0], tip) > math.rad(40);
		}
	}

	/** Cubic through the first and last point, inner controls by least squares over chord length. */
	function fit(): void {
		const n = pts.size();
		if (n < 2) return;
		const p0 = pts[0];
		const p3 = pts[n - 1];
		const chord = [0];
		for (let i = 1; i < n; i++) chord.push(chord[i - 1] + pts[i].sub(pts[i - 1]).Magnitude);
		const total = chord[n - 1];
		let c1 = p0.Lerp(p3, 1 / 3);
		let c2 = p0.Lerp(p3, 2 / 3);
		if (n >= 3) {
			let aa = 0.02; // the small weight pulls a short path towards the straight line
			let bb = 0.02;
			let ab = 0;
			let ra = c1.mul(0.02);
			let rb = c2.mul(0.02);
			for (let i = 1; i < n - 1; i++) {
				const t = chord[i] / total;
				const u = 1 - t;
				const w1 = 3 * u * u * t;
				const w2 = 3 * u * t * t;
				const d = pts[i].sub(p0.mul(u * u * u)).sub(p3.mul(t * t * t));
				aa += w1 * w1;
				bb += w2 * w2;
				ab += w1 * w2;
				ra = ra.add(d.mul(w1));
				rb = rb.add(d.mul(w2));
			}
			const det = aa * bb - ab * ab;
			if (math.abs(det) > 1e-6) {
				c1 = ra.mul(bb).sub(rb.mul(ab)).div(det);
				c2 = rb.mul(aa).sub(ra.mul(ab)).div(det);
			}
		}
		const frame = (at: Vector3, along: Vector3, out: Vector3) => {
			const x = along.Unit;
			const y = out.sub(x.mul(out.Dot(x))).Unit;
			return CFrame.fromMatrix(at, x, y);
		};
		a0.CFrame = frame(p0, c1.sub(p0), outs[0]);
		a1.CFrame = frame(p3, p3.sub(c2), outs[n - 1]);
		for (const b of [glow, ...body, edge]) {
			b.CurveSize0 = c1.sub(p0).Magnitude;
			b.CurveSize1 = p3.sub(c2).Magnitude;
		}
	}

	function paint(): void {
		const live = age < SLASH_END && pts.size() >= 2;
		const p = math.clamp((age - ERODE_FROM) / (SLASH_END - ERODE_FROM), 0, 1) * 4;
		const set = (b: Beam, alpha: number) => {
			b.Transparency = new NumberSequence(live ? 1 - math.clamp(alpha, 0, 1) : 1);
		};
		body.forEach((b, i) => set(b, 1 - math.abs(p - i)));
		// The edge goes out from the tail.
		const cut = math.clamp((age - 0.12) / 0.2, 0, 1);
		if (live && cut < 1) edge.Transparency = cut <= 0 ? new NumberSequence(0) : seq([0, 1], [math.clamp(cut, 0.01, 0.8), 1], [math.clamp(cut + 0.18, 0.02, 0.99), cut * 0.6], [1, cut]);
		else set(edge, 0);
		set(glow, 0.75 * (1 - p / 4));
	}

	return {
		begin() {
			age = 0;
			cutting = true;
			pts = [];
			outs = [];
			tips = [];
			lastTip = undefined;
			lastOut = undefined;
			lastStep = Vector3.zero;
			sparkDue = false;
		},
		stop() {
			cutting = false;
		},
		cancel() {
			if (age === math.huge) return;
			cutting = false;
			age = math.huge;
			paint();
			sparks.Clear();
		},
		step(dt, speed = 1) {
			if (age === math.huge) return;
			age += dt;
			if (cutting) {
				sample();
				fit();
			}
			sparks.TimeScale = dt > 0 ? speed : 0;
			paint();
			if (age >= SLASH_END) age = math.huge;
		},
		age() {
			return age;
		},
		destroy() {
			folder.Destroy();
			for (const a of [a0, a1, sparkAt]) a.Destroy();
		},
	};
}
