/** Visual props and effects for the Inferno fitting-room preset. */
import { createBladeAttack, createImpactFx, impactShake, type AttackVariant, type BladeAttack, type ImpactFx } from "./bladeAttack";
import { attachDragonBlade, weaponRoot } from "./dragonBlade";
import { releaseInfernoBody, syncInfernoBody } from "./infernoArmor";
import { LORD_WHIRL_TICKS } from "shared/game/sim/constants";
import { TICK_RATE } from "shared/net";

/** How long the lord's 旋風斬 (whirl) spins, in seconds. */
const WHIRL_SECONDS = LORD_WHIRL_TICKS / TICK_RATE;

const FIRE4 = "rbxassetid://17703378809";
const GROUND4 = "rbxassetid://17703352839";
const coal = Color3.fromRGB(34, 22, 25);
const flameColor = new ColorSequence([
	new ColorSequenceKeypoint(0, Color3.fromRGB(255, 250, 210)),
	new ColorSequenceKeypoint(0.3, Color3.fromRGB(255, 190, 60)),
	new ColorSequenceKeypoint(0.7, Color3.fromRGB(255, 90, 20)),
	new ColorSequenceKeypoint(1, Color3.fromRGB(180, 30, 10)),
]);
const flameAlpha = new NumberSequence([
	new NumberSequenceKeypoint(0, 0.2),
	new NumberSequenceKeypoint(0.15, 0),
	new NumberSequenceKeypoint(0.75, 0.2),
	new NumberSequenceKeypoint(1, 1),
]);
const coreColor = new ColorSequence([
	new ColorSequenceKeypoint(0, Color3.fromRGB(255, 240, 180)),
	new ColorSequenceKeypoint(1, Color3.fromRGB(255, 200, 80)),
]);
const bodyColor = new ColorSequence([
	new ColorSequenceKeypoint(0, Color3.fromRGB(255, 140, 40)),
	new ColorSequenceKeypoint(1, Color3.fromRGB(255, 80, 20)),
]);
const tipColor = new ColorSequence([
	new ColorSequenceKeypoint(0, Color3.fromRGB(200, 40, 10)),
	new ColorSequenceKeypoint(1, Color3.fromRGB(80, 10, 5)),
]);
const tipAlpha = new NumberSequence([new NumberSequenceKeypoint(0, 0.3), new NumberSequenceKeypoint(1, 1)]);
const smokeColor = new ColorSequence([
	new ColorSequenceKeypoint(0, Color3.fromRGB(40, 30, 30)),
	new ColorSequenceKeypoint(1, Color3.fromRGB(40, 30, 30)),
]);
const smokeAlpha = new NumberSequence([
	new NumberSequenceKeypoint(0, 0.8),
	new NumberSequenceKeypoint(0.3, 0.85),
	new NumberSequenceKeypoint(1, 1),
]);
const emberColor = new ColorSequence([
	new ColorSequenceKeypoint(0, Color3.fromRGB(255, 170, 60)),
	new ColorSequenceKeypoint(1, Color3.fromRGB(255, 90, 20)),
]);
const emberAlpha = new NumberSequence([
	new NumberSequenceKeypoint(0, 0),
	new NumberSequenceKeypoint(0.8, 0.2),
	new NumberSequenceKeypoint(1, 1),
]);
const scorchColor = Color3.fromRGB(120, 30, 10);

export interface InfernoPreviewFx {
	frame(dt: number, foot: Vector3, facing: Vector3, running: boolean): void;
	entrance(): void;
	goal(): void;
	/** Normal-attack animation (inferno only; other outfits leave these undefined). */
	attack?(): void;
	/** A special just started (mode = the sim's specialMode). Only "whirl" changes the match FX. */
	special?(mode: string): void;
	/** QA: hold the attack at phase 0..1; undefined (or negative) resumes. */
	freezeAttack?(phase?: number): void;
	/** Pick the keyframe animation of the attack ("A" | "B" | "C"). */
	attackVariant?(variant: AttackVariant): void;
	/** Camera shake of the attack's impact this frame (camera-space offset in studs, roll in radians); undefined when idle. */
	impactShake?(): { offset: Vector3; roll: number } | undefined;
	destroy(): void;
}

/** Dragon-breath timer for one mouth. */
interface Breath {
	timer: number; // seconds until the next breath starts
	age: number; // seconds since the breath started (math.huge while idle)
	strength: number; // 1 during the 0.5 s breath, easing to 0 over 0.3 s
}

type Shape = (target: ParticleEmitter, strength: number) => void;

interface Rated {
	emitter: ParticleEmitter;
	base: number;
	breath?: Breath;
	shape?: Shape;
}

interface Flicker {
	light: PointLight;
	base: number;
	seed: number;
	breath?: Breath;
}

function part(parent: Instance, name: string, size: Vector3, color: Color3, shape: Enum.PartType, material: Enum.Material): Part {
	const result = new Instance("Part");
	result.Name = name;
	result.Size = size;
	result.Color = color;
	result.Shape = shape;
	result.Material = material;
	result.Anchored = true;
	result.Massless = true;
	result.CanCollide = false;
	result.CanTouch = false;
	result.CanQuery = false;
	result.CastShadow = false;
	result.Parent = parent;
	return result;
}

function attachment(parent: Instance, name: string, cframe = new CFrame()): Attachment {
	const handle = new Instance("Attachment");
	handle.Name = name;
	handle.CFrame = cframe;
	handle.Parent = parent;
	return handle;
}

function grow(from: number, to: number): NumberSequence {
	return new NumberSequence([new NumberSequenceKeypoint(0, from), new NumberSequenceKeypoint(1, to)]);
}

/** Flame size curve: grows to `peak` at mid-life, then shrinks to nothing. */
function flameSize(start: number, peak: number): NumberSequence {
	return new NumberSequence([
		new NumberSequenceKeypoint(0, start),
		new NumberSequenceKeypoint(0.5, peak),
		new NumberSequenceKeypoint(1, 0),
	]);
}

/** Shape update for a breathing flame layer: size x(1 + 0.4s), speed x(1 + 1.2s). */
function breathed(start: number, peak: number, speedLo: number, speedHi: number): Shape {
	return (target, strength) => {
		const size = 1 + 0.4 * strength;
		const speed = 1 + 1.2 * strength;
		target.Size = flameSize(start * size, peak * size);
		target.Speed = new NumberRange(speedLo * speed, speedHi * speed);
	};
}

/** Creates an emitter that is driven by the rate multiplier in frame() (optionally breath-driven). */
function emitter(parent: Instance, name: string, texture: string, base: number, rated: Rated[], breath?: Breath, shape?: Shape): ParticleEmitter {
	const result = new Instance("ParticleEmitter");
	result.Name = name;
	result.Texture = texture;
	result.LightEmission = 1;
	result.LightInfluence = 0;
	result.Rate = base;
	result.Parent = parent;
	rated.push({ emitter: result, base, breath, shape });
	return result;
}

/** Flipbook look shared by all fire sprites; size, lifetime and speed are set by the caller. */
function flipbook(target: ParticleEmitter, layout: Enum.ParticleFlipbookLayout): void {
	target.FlipbookLayout = layout;
	target.FlipbookMode = Enum.ParticleFlipbookMode.OneShot;
	target.Orientation = Enum.ParticleOrientation.FacingCamera;
	target.Brightness = 5;
	target.Color = flameColor;
	target.Transparency = flameAlpha;
	target.Rotation = new NumberRange(-20, 20);
}

/** Warm orange point light; brightness is driven by the flicker in frame(). */
function warmLight(parent: Instance, name: string, range: number, brightness: number): PointLight {
	const light = new Instance("PointLight");
	light.Name = name;
	light.Color = Color3.fromRGB(255, 120, 40);
	light.Range = range;
	light.Brightness = brightness;
	light.Shadows = false;
	light.Parent = parent;
	return light;
}

/** Smooth flicker noise in [-1, 1]; each seed gives its own curve. */
function noise(time: number, seed: number): number {
	return math.clamp(math.noise(time * 8, seed) * 2, -1, 1);
}

/** Breath curve: full strength for 0.5 s, then eases back to 0 over 0.3 s. */
function breathStrength(age: number): number {
	return age < 0.5 ? 1 : math.clamp(1 - (age - 0.5) / 0.3, 0, 1);
}

export function createInfernoPreviewFx(avatar: Model, gear: Folder, stage: Instance): InfernoPreviewFx {
	return buildInfernoFx(avatar, gear, stage, "InfernoPreviewEffects", true);
}

/** Match-side Inferno FX: the same fire, dragon blade and blade attack as the preview, without the preview-only extras. */
export interface InfernoMatchFx {
	/** Once per render frame. `foot` is the lord's world foot position; `facing` is unused (the fire follows the body); `running` drives the faster flames. */
	frame(dt: number, foot: Vector3, facing: Vector3, running: boolean): void;
	/** Kickoff entrance burst. */
	entrance(): void;
	/** Goal burst. */
	goal(): void;
	/** Blade attack (slash_B) on the lord's own Animator; replaces the native punch / tackle clip and weapon swing. */
	attack(): void;
	/** A special just started (mode = the sim's specialMode). "whirl" burns the dragon blade and trails fire for the spin. */
	special(mode: string): void;
	destroy(): void;
}

/**
 * Match version of the Inferno outfit FX. The lord's native weapon is hidden (the dragon blade is held in the outfit's hand instead).
 * No bloom is created: the match already has its MatchBloom in Lighting (worldDecor.ts), which would be a second screen-wide post effect.
 */
export function createInfernoMatchFx(avatar: Model, gear: Folder, fxParent: Instance): InfernoMatchFx {
	const weapon = avatar.FindFirstChild("Weapon");
	if (weapon !== undefined) {
		for (const d of weapon.GetDescendants()) {
			if (!d.IsA("BasePart")) continue;
			d.Transparency = 1;
			d.CastShadow = false;
		}
	}
	const fx = buildInfernoFx(avatar, gear, fxParent, "InfernoMatchEffects", false);
	return {
		frame(dt, foot, facing, running) {
			fx.frame(dt, foot, facing, running);
		},
		entrance() {
			fx.entrance();
		},
		goal() {
			fx.goal();
		},
		attack() {
			fx.attack?.();
		},
		special(mode) {
			fx.special?.(mode);
		},
		destroy() {
			fx.destroy();
		},
	};
}

function buildInfernoFx(avatar: Model, gear: Folder, parent: Instance, folderName: string, withBloom: boolean): InfernoPreviewFx {
	const torso = avatar.FindFirstChild("UpperTorso") as BasePart;
	const scale = math.clamp(torso.Size.X / 1.9, 0.52, 1.6);
	const root = new Instance("Folder");
	root.Name = folderName;
	root.Parent = parent;

	// Avatar-attached instances are tracked here so destroy() removes them even if the avatar is reused.
	const owned: Instance[] = [];
	const rated: Rated[] = [];
	const mouthRated: Rated[] = [];
	const flickers: Flicker[] = [];
	const breaths: Breath[] = [];
	let bloom: BloomEffect | undefined;
	if (withBloom) {
		bloom = new Instance("BloomEffect");
		bloom.Name = "InfernoBloom";
		bloom.Intensity = 1;
		bloom.Size = 24;
		bloom.Threshold = 0.95;
		bloom.Parent = game.GetService("Lighting");
	}

	// Dragon-head mouths: a layered flame from each pauldron (core, body, tips, smoke, embers) plus a light.
	// Placed and aimed by the template's MouthOffset (fraction of Size) and MouthDir (part-local direction) attributes.
	// Clone() keeps the attributes. The body and tips breathe every ~3 s; the rest runs at the mouth rate only.
	for (const name of ["InfernoMesh_pauldron_L", "InfernoMesh_pauldron_R"]) {
		const pauldron = gear.FindFirstChild(name);
		if (pauldron === undefined || !pauldron.IsA("BasePart")) continue;
		const offsetAttr = pauldron.GetAttribute("MouthOffset");
		const offset = typeIs(offsetAttr, "Vector3") ? offsetAttr : new Vector3(0, -0.08, -0.48);
		const dirAttr = pauldron.GetAttribute("MouthDir");
		const dir = typeIs(dirAttr, "Vector3") && dirAttr.Magnitude > 0.001 ? dirAttr.Unit : new Vector3(0, -0.15, -1).Unit; // measured snout tip (-Z end, slightly down)
		// Attachment +Y is the emission "Top" axis, so +Y is set to the mouth direction.
		const ref = math.abs(dir.Y) > 0.9 ? Vector3.xAxis : Vector3.yAxis;
		const right = dir.Cross(ref).Unit;
		const mouth = attachment(pauldron, "InfernoMouthFx", CFrame.fromMatrix(pauldron.Size.mul(offset), right, dir));
		owned.push(mouth);

		// Dragon breath timer: the left mouth starts at 2.0 s, the right at 3.1 s, so the breaths alternate.
		const breath: Breath = { timer: 2 + 1.1 * breaths.size(), age: math.huge, strength: 0 };
		breaths.push(breath);
		const seed = breaths.size();

		const mouthCore = emitter(mouth, "InfernoMouthCore", FIRE4, 12, mouthRated);
		flipbook(mouthCore, Enum.ParticleFlipbookLayout.Grid4x4);
		mouthCore.Color = coreColor;
		mouthCore.Brightness = 4;
		mouthCore.Size = flameSize(0.12 * scale, 0.24 * scale);
		mouthCore.Lifetime = new NumberRange(0.15, 0.25);
		mouthCore.Speed = new NumberRange(1, 1.6);
		mouthCore.SpreadAngle = new Vector2(8, 8);
		mouthCore.Drag = 0.5;
		mouthCore.EmissionDirection = Enum.NormalId.Top;
		mouthCore.ZOffset = -1.2;

		const body = emitter(mouth, "InfernoMouthFire", FIRE4, 25, mouthRated, breath, breathed(0.31 * scale, 0.625 * scale, 2, 3));
		flipbook(body, Enum.ParticleFlipbookLayout.Grid4x4);
		body.Color = bodyColor;
		body.Brightness = 3;
		body.LightEmission = 0.8;
		body.Size = flameSize(0.31 * scale, 0.625 * scale);
		body.Lifetime = new NumberRange(0.25, 0.4);
		body.Speed = new NumberRange(2, 3);
		body.SpreadAngle = new Vector2(12, 12);
		body.Drag = 0.5;
		body.EmissionDirection = Enum.NormalId.Top;
		body.ZOffset = -1.2;

		const tips = emitter(mouth, "InfernoMouthTips", FIRE4, 14, mouthRated, breath, breathed(0.3 * scale, 0.8 * scale, 2.5, 3.5));
		flipbook(tips, Enum.ParticleFlipbookLayout.Grid4x4);
		tips.Color = tipColor;
		tips.Transparency = tipAlpha;
		tips.Brightness = 3;
		tips.LightEmission = 0.3;
		tips.Size = flameSize(0.3 * scale, 0.8 * scale);
		tips.Lifetime = new NumberRange(0.4, 0.6);
		tips.Speed = new NumberRange(2.5, 3.5);
		tips.SpreadAngle = new Vector2(14, 14);
		tips.Drag = 0.5;
		tips.EmissionDirection = Enum.NormalId.Top;
		tips.ZOffset = -1.2;

		const mouthSmoke = emitter(mouth, "InfernoMouthSmoke", GROUND4, 6, mouthRated);
		flipbook(mouthSmoke, Enum.ParticleFlipbookLayout.Grid4x4);
		mouthSmoke.Color = smokeColor;
		mouthSmoke.Transparency = smokeAlpha;
		mouthSmoke.Brightness = 1;
		mouthSmoke.LightEmission = 0;
		mouthSmoke.Size = grow(0.3 * scale, 0.9 * scale);
		mouthSmoke.Lifetime = new NumberRange(1, 1.4);
		mouthSmoke.Speed = new NumberRange(1, 1.2);
		mouthSmoke.SpreadAngle = new Vector2(20, 20);
		mouthSmoke.EmissionDirection = Enum.NormalId.Top;
		mouthSmoke.ZOffset = -1;

		const mouthEmbers = emitter(mouth, "InfernoMouthEmbers", FIRE4, 8, mouthRated);
		flipbook(mouthEmbers, Enum.ParticleFlipbookLayout.Grid4x4);
		mouthEmbers.Color = emberColor;
		mouthEmbers.Transparency = emberAlpha;
		mouthEmbers.Brightness = 4;
		mouthEmbers.Size = new NumberSequence([new NumberSequenceKeypoint(0, 0.07), new NumberSequenceKeypoint(1, 0.04)]);
		mouthEmbers.Lifetime = new NumberRange(0.8, 1.4);
		mouthEmbers.Speed = new NumberRange(1.5, 2.5);
		mouthEmbers.SpreadAngle = new Vector2(30, 30);
		mouthEmbers.Acceleration = new Vector3(0, 3, 0);
		mouthEmbers.Drag = 0.5;
		mouthEmbers.EmissionDirection = Enum.NormalId.Top;
		mouthEmbers.ZOffset = -1.2;

		flickers.push({ light: warmLight(mouth, "InfernoMouthLight", 4, 1.2), base: 1.2, seed, breath });
	}

	// Cape-bottom fire: an invisible strip welded to the cape's bottom edge, so it follows the cape sway.
	// The cape lookup is shared with the sway code in frame().
	const capeMesh = gear.FindFirstChild("InfernoMesh_cape");
	const capeWeld = capeMesh?.FindFirstChildWhichIsA("Weld");
	const capeBase = capeWeld?.C0;
	const capeHalf = capeMesh?.IsA("BasePart") ? capeMesh.Size.Y / 2 : 0;
	if (capeMesh !== undefined && capeMesh.IsA("BasePart")) {
		const edge = new CFrame(0, -capeMesh.Size.Y / 2, 0);
		const strip = part(capeMesh, "InfernoCapeFireStrip", new Vector3(capeMesh.Size.X * 0.9, 0.2, math.max(capeMesh.Size.Z, 0.3)), coal, Enum.PartType.Block, Enum.Material.SmoothPlastic);
		strip.Anchored = false;
		strip.Transparency = 1;
		strip.CFrame = capeMesh.CFrame.mul(edge);
		const weld = new Instance("Weld");
		weld.Part0 = capeMesh;
		weld.Part1 = strip;
		weld.C0 = edge;
		weld.Parent = strip;
		owned.push(strip);
		const capeFlames = emitter(strip, "InfernoCapeFire", FIRE4, 40, rated);
		flipbook(capeFlames, Enum.ParticleFlipbookLayout.Grid4x4);
		capeFlames.Brightness = 3;
		capeFlames.LightEmission = 0.7;
		capeFlames.Shape = Enum.ParticleEmitterShape.Box;
		capeFlames.ShapeStyle = Enum.ParticleEmitterShapeStyle.Volume;
		capeFlames.EmissionDirection = Enum.NormalId.Top;
		capeFlames.Acceleration = new Vector3(0, 4, 0);
		capeFlames.SpreadAngle = new Vector2(15, 15);
		capeFlames.Size = flameSize(0.3 * scale, 0.6 * scale);
		capeFlames.Lifetime = new NumberRange(0.3, 0.5);
		capeFlames.Speed = new NumberRange(0.8, 1.4);
		capeFlames.ZOffset = -1.2;

		// Dark-red tips: rise about 1 stud at most (speed x life + 0.5 x accel x life^2 is about 1.0).
		const capeTips = emitter(strip, "InfernoCapeTips", FIRE4, 14, rated);
		flipbook(capeTips, Enum.ParticleFlipbookLayout.Grid4x4);
		capeTips.Color = tipColor;
		capeTips.Transparency = tipAlpha;
		capeTips.Brightness = 3;
		capeTips.LightEmission = 0.3;
		capeTips.Shape = Enum.ParticleEmitterShape.Box;
		capeTips.ShapeStyle = Enum.ParticleEmitterShapeStyle.Volume;
		capeTips.EmissionDirection = Enum.NormalId.Top;
		capeTips.Acceleration = new Vector3(0, 2, 0);
		capeTips.SpreadAngle = new Vector2(15, 15);
		capeTips.Size = flameSize(0.35 * scale, 0.7 * scale);
		capeTips.Lifetime = new NumberRange(0.4, 0.55);
		capeTips.Speed = new NumberRange(1, 1.3);
		capeTips.ZOffset = -1.2;

		flickers.push({ light: warmLight(strip, "InfernoCapeLight", 5, 1), base: 1, seed: 3 });
	}

	// Feet: one invisible flat pad under each foot carries a ring of ground flames, and a scorched
	// glowing patch sits just above the ground under the foot (flat, non-colliding, no shadow).
	const feet: { part: BasePart; pad: Part; scorch: Part; seed: number }[] = [];
	for (const name of ["LeftFoot", "RightFoot"]) {
		const footPart = avatar.FindFirstChild(name);
		if (footPart === undefined || !footPart.IsA("BasePart")) continue;
		// Cylinder with X as its axis: the pad lies flat, with a radius of about 0.6 studs.
		const pad = part(root, "InfernoFootFirePad", new Vector3(0.2, 1.2 * scale, 1.2 * scale), coal, Enum.PartType.Cylinder, Enum.Material.SmoothPlastic);
		pad.Transparency = 1;
		const ring = emitter(pad, "InfernoFootFire", GROUND4, 30, rated);
		flipbook(ring, Enum.ParticleFlipbookLayout.Grid4x4);
		ring.Brightness = 4;
		ring.ZOffset = -0.5;
		ring.Shape = Enum.ParticleEmitterShape.Disc;
		ring.ShapeStyle = Enum.ParticleEmitterShapeStyle.Surface;
		ring.EmissionDirection = Enum.NormalId.Top;
		ring.Size = flameSize(0.45 * scale, 0.6 * scale);
		ring.Lifetime = new NumberRange(0.3, 0.5);
		ring.Speed = new NumberRange(0.5, 1.2);
		const scorch = part(root, "InfernoFootScorch", new Vector3(0.02, 1.1 * scale, 1.1 * scale), scorchColor, Enum.PartType.Cylinder, Enum.Material.Neon);
		scorch.Transparency = 0.55;
		const seed = 4 + feet.size();
		flickers.push({ light: warmLight(pad, "InfernoFootLight", 4, 1), base: 1, seed });
		feet.push({ part: footPart, pad, scorch, seed });
	}

	// Warm light on the torso.
	const glow = new Instance("PointLight");
	glow.Name = "InfernoFx_Light";
	glow.Color = Color3.fromRGB(255, 120, 40);
	glow.Range = 12 * scale;
	glow.Shadows = false;
	glow.Brightness = 1.6;
	glow.Parent = torso;
	owned.push(glow);

	// Dragon flame broadsword in the right hand: flame layers, swirling ribbons, embers and a light, all riding on the blade.
	const blade = attachDragonBlade(gear);
	let updateBladeSwirl = (_dt: number): void => {};
	let attackControl: BladeAttack | undefined;
	let bladeLight: PointLight | undefined;
	let slashAge = math.huge;
	let impactFx: ImpactFx | undefined;
	// Whirl: seconds since the spin began (huge = none); the blade's fire emitters; the whirl trail switch (blade only).
	let whirlAge = math.huge;
	const bladeRated: Rated[] = [];
	let whirlTrailOn = (_on: boolean): void => {};
	if (blade !== undefined) {
		owned.push(weaponRoot(blade));
		const startAttr = blade.GetAttribute("BladeStart");
		const endAttr = blade.GetAttribute("BladeEnd");
		const startFrac = typeIs(startAttr, "Vector3") ? startAttr : new Vector3(0.146, -0.2575, 0);
		const endFrac = typeIs(endAttr, "Vector3") ? endAttr : new Vector3(-0.498, 0.4987, 0.061);
		const bladeStart = blade.Size.mul(startFrac);
		const bladeEnd = blade.Size.mul(endFrac);
		const along = bladeEnd.sub(bladeStart);
		const length = along.Magnitude;
		const axis = along.Unit;
		const radialA = axis.Cross(Vector3.zAxis).Unit; // in the blade's XY plane, perpendicular to the axis
		const radialB = axis.Cross(radialA).Unit;

		// Invisible strip along the cutting length, welded to the blade.
		const strip = part(blade, "InfernoBladeFireStrip", new Vector3(0.3, length, 0.2), coal, Enum.PartType.Block, Enum.Material.SmoothPlastic);
		strip.Anchored = false;
		strip.Transparency = 1;
		const stripPose = CFrame.fromMatrix(bladeStart.add(bladeEnd).div(2), radialA, axis, radialB);
		strip.CFrame = blade.CFrame.mul(stripPose);
		const stripWeld = new Instance("Weld");
		stripWeld.Part0 = blade;
		stripWeld.Part1 = strip;
		stripWeld.C0 = stripPose;
		stripWeld.Parent = strip;

		const bladeCore = emitter(strip, "InfernoBladeCore", FIRE4, 15, rated);
		flipbook(bladeCore, Enum.ParticleFlipbookLayout.Grid4x4);
		bladeCore.Color = coreColor;
		bladeCore.Brightness = 4;
		bladeCore.Shape = Enum.ParticleEmitterShape.Box;
		bladeCore.ShapeStyle = Enum.ParticleEmitterShapeStyle.Volume;
		bladeCore.EmissionDirection = Enum.NormalId.Front;
		bladeCore.Acceleration = new Vector3(0, 5, 0);
		bladeCore.Size = flameSize(0.15, 0.3);
		bladeCore.Lifetime = new NumberRange(0.2, 0.35);
		bladeCore.Speed = new NumberRange(0.2, 0.6);
		bladeCore.ZOffset = -1.2;

		const bladeBody = emitter(strip, "InfernoBladeFire", FIRE4, 45, rated);
		flipbook(bladeBody, Enum.ParticleFlipbookLayout.Grid4x4);
		bladeBody.Color = bodyColor;
		bladeBody.Brightness = 3;
		bladeBody.LightEmission = 0.8;
		bladeBody.Shape = Enum.ParticleEmitterShape.Box;
		bladeBody.ShapeStyle = Enum.ParticleEmitterShapeStyle.Volume;
		bladeBody.EmissionDirection = Enum.NormalId.Front;
		bladeBody.Acceleration = new Vector3(0, 5, 0);
		bladeBody.SpreadAngle = new Vector2(20, 20);
		bladeBody.Size = flameSize(0.25, 0.5);
		bladeBody.Lifetime = new NumberRange(0.3, 0.5);
		bladeBody.Speed = new NumberRange(0.5, 1.2);
		bladeBody.ZOffset = -1.2;

		const bladeTips = emitter(strip, "InfernoBladeTips", FIRE4, 14, rated);
		flipbook(bladeTips, Enum.ParticleFlipbookLayout.Grid4x4);
		bladeTips.Color = tipColor;
		bladeTips.Transparency = tipAlpha;
		bladeTips.Brightness = 3;
		bladeTips.LightEmission = 0.3;
		bladeTips.Shape = Enum.ParticleEmitterShape.Box;
		bladeTips.ShapeStyle = Enum.ParticleEmitterShapeStyle.Volume;
		bladeTips.EmissionDirection = Enum.NormalId.Front;
		bladeTips.Acceleration = new Vector3(0, 5, 0);
		bladeTips.SpreadAngle = new Vector2(20, 20);
		bladeTips.Size = flameSize(0.3, 0.6);
		bladeTips.Lifetime = new NumberRange(0.4, 0.55);
		bladeTips.Speed = new NumberRange(0.8, 1.4);
		bladeTips.ZOffset = -1.2;

		const bladeEmbers = emitter(strip, "InfernoBladeEmbers", FIRE4, 10, rated);
		flipbook(bladeEmbers, Enum.ParticleFlipbookLayout.Grid4x4);
		bladeEmbers.Color = emberColor;
		bladeEmbers.Transparency = emberAlpha;
		bladeEmbers.Brightness = 4;
		bladeEmbers.Shape = Enum.ParticleEmitterShape.Box;
		bladeEmbers.ShapeStyle = Enum.ParticleEmitterShapeStyle.Volume;
		bladeEmbers.EmissionDirection = Enum.NormalId.Front;
		bladeEmbers.Size = new NumberSequence([new NumberSequenceKeypoint(0, 0.07), new NumberSequenceKeypoint(1, 0.04)]);
		bladeEmbers.Lifetime = new NumberRange(0.6, 1.1);
		bladeEmbers.Speed = new NumberRange(0.8, 1.6);
		bladeEmbers.SpreadAngle = new Vector2(30, 30);
		bladeEmbers.Acceleration = new Vector3(0, 3, 0);
		bladeEmbers.ZOffset = -1.2;

		for (const entry of rated) {
			if (entry.emitter.Parent === strip) bladeRated.push(entry);
		}
		bladeLight = warmLight(strip, "InfernoBladeLight", 5, 1.2);
		flickers.push({ light: bladeLight, base: 1.2, seed: 7 });

		// Slash arc: a wide fire trail from the guard to the tip plus a narrow white-hot core trail, enabled only from the
		// strike to the end of the follow-through.
		const slashTrail = new Instance("Trail");
		slashTrail.Name = "InfernoSlashTrail";
		slashTrail.Attachment0 = attachment(blade, "InfernoSlashA", new CFrame(bladeStart.add(along.mul(0.02))));
		slashTrail.Attachment1 = attachment(blade, "InfernoSlashB", new CFrame(bladeEnd));
		slashTrail.Color = new ColorSequence([
			new ColorSequenceKeypoint(0, Color3.fromRGB(255, 250, 200)),
			new ColorSequenceKeypoint(0.35, Color3.fromRGB(255, 170, 50)),
			new ColorSequenceKeypoint(0.7, Color3.fromRGB(255, 80, 20)),
			new ColorSequenceKeypoint(1, Color3.fromRGB(150, 20, 8)),
		]);
		slashTrail.Transparency = new NumberSequence([new NumberSequenceKeypoint(0, 0.1), new NumberSequenceKeypoint(1, 1)]);
		slashTrail.WidthScale = new NumberSequence([new NumberSequenceKeypoint(0, 1), new NumberSequenceKeypoint(1, 0.35)]);
		slashTrail.Lifetime = 0.18;
		slashTrail.LightEmission = 1;
		slashTrail.LightInfluence = 0;
		slashTrail.FaceCamera = true;
		slashTrail.Enabled = false;
		slashTrail.Parent = blade;
		const slashCore = new Instance("Trail");
		slashCore.Name = "InfernoSlashCore";
		slashCore.Attachment0 = attachment(blade, "InfernoSlashCoreA", new CFrame(bladeStart.add(along.mul(0.35))));
		slashCore.Attachment1 = attachment(blade, "InfernoSlashCoreB", new CFrame(bladeEnd));
		slashCore.Color = new ColorSequence([
			new ColorSequenceKeypoint(0, Color3.fromRGB(255, 255, 240)),
			new ColorSequenceKeypoint(1, Color3.fromRGB(255, 215, 120)),
		]);
		slashCore.Transparency = new NumberSequence([new NumberSequenceKeypoint(0, 0), new NumberSequenceKeypoint(1, 1)]);
		slashCore.WidthScale = new NumberSequence([new NumberSequenceKeypoint(0, 1), new NumberSequenceKeypoint(1, 0.2)]);
		slashCore.Lifetime = 0.18;
		slashCore.LightEmission = 1;
		slashCore.LightInfluence = 0;
		slashCore.FaceCamera = true;
		slashCore.Enabled = false;
		slashCore.Parent = blade;

		// Whirl trail: the blade's outer half leaves a wide fire band as the lord spins, so the trail draws a ring of flame.
		// Enabled only while a whirl runs (see frame()).
		const whirlTrail = new Instance("Trail");
		whirlTrail.Name = "InfernoWhirlTrail";
		whirlTrail.Attachment0 = attachment(blade, "InfernoWhirlA", new CFrame(bladeStart.add(along.mul(0.5))));
		whirlTrail.Attachment1 = attachment(blade, "InfernoWhirlB", new CFrame(bladeEnd));
		whirlTrail.Color = new ColorSequence([
			new ColorSequenceKeypoint(0, Color3.fromRGB(255, 250, 200)),
			new ColorSequenceKeypoint(0.4, Color3.fromRGB(255, 150, 40)),
			new ColorSequenceKeypoint(1, Color3.fromRGB(170, 30, 10)),
		]);
		whirlTrail.Transparency = new NumberSequence([new NumberSequenceKeypoint(0, 0.05), new NumberSequenceKeypoint(1, 1)]);
		whirlTrail.WidthScale = new NumberSequence([new NumberSequenceKeypoint(0, 1), new NumberSequenceKeypoint(1, 0.2)]);
		whirlTrail.Lifetime = 0.45;
		whirlTrail.LightEmission = 1;
		whirlTrail.LightInfluence = 0;
		whirlTrail.FaceCamera = true;
		whirlTrail.Enabled = false;
		whirlTrail.Parent = blade;
		whirlTrailOn = (on: boolean): void => {
			whirlTrail.Enabled = on;
		};

		const impact = createImpactFx(root);
		impactFx = impact;
		const bladeWeld = blade.FindFirstChild("InfernoBladeWeld");
		const bodyModel = gear.FindFirstChild("InfernoBody");
		if (bladeWeld !== undefined && bladeWeld.IsA("Weld") && bodyModel !== undefined && bodyModel.IsA("Model")) {
			attackControl = createBladeAttack(bodyModel, blade, bladeWeld, {
				lordAvatar: avatar,
				onSlash: (active) => {
					slashTrail.Enabled = active;
					slashCore.Enabled = active;
					if (active) slashAge = 0;
				},
				onBurst: () => {
					for (const entry of rated) {
						if (entry.emitter.Parent === strip) entry.emitter.Emit(25);
					}
				},
				// Impact flash, sparks and shock ring at the blade's front sweep point (about 65% along the cutting edge).
				onImpact: (_forward, right) => {
					impact.trigger(blade.CFrame.PointToWorldSpace(bladeStart.add(along.mul(0.65))), right);
				},
			});
		}

		// Two flame ribbons wrapping the blade in a helix (180 degrees apart), travelling start -> tip and wrapping.
		const ribbonColor = new ColorSequence([
			new ColorSequenceKeypoint(0, Color3.fromRGB(255, 230, 110)),
			new ColorSequenceKeypoint(0.5, Color3.fromRGB(255, 130, 30)),
			new ColorSequenceKeypoint(1, Color3.fromRGB(190, 35, 10)),
		]);
		const ribbonTaper = new NumberSequence([new NumberSequenceKeypoint(0, 1), new NumberSequenceKeypoint(1, 0)]);
		const ribbons: { a0: Attachment; a1: Attachment; trail: Trail; phase: number; lastFrac: number }[] = [];
		for (let i = 0; i < 2; i++) {
			const a0 = attachment(blade, `InfernoBladeSwirl${i}A`);
			const a1 = attachment(blade, `InfernoBladeSwirl${i}B`);
			const trail = new Instance("Trail");
			trail.Name = `InfernoBladeRibbon${i}`;
			trail.Attachment0 = a0;
			trail.Attachment1 = a1;
			trail.Color = ribbonColor;
			trail.Transparency = new NumberSequence([new NumberSequenceKeypoint(0, 0), new NumberSequenceKeypoint(1, 1)]);
			trail.WidthScale = ribbonTaper;
			trail.Lifetime = 0.25;
			trail.LightEmission = 1;
			trail.LightInfluence = 0;
			trail.FaceCamera = true;
			trail.Parent = blade;
			ribbons.push({ a0, a1, trail, phase: i * math.pi, lastFrac: 0 });
		}
		const swirlRadius = 0.25;
		const swirlSpin = 10; // rad/s
		const swirlTravel = 0.85; // blade lengths per second
		updateBladeSwirl = (_dt: number): void => {
			for (const ribbon of ribbons) {
				const frac = (time * swirlTravel + ribbon.phase / (2 * math.pi)) % 1;
				const angle = time * swirlSpin + ribbon.phase;
				const radial = radialA.mul(math.cos(angle)).add(radialB.mul(math.sin(angle)));
				const centre = bladeStart.add(along.mul(frac));
				ribbon.a0.CFrame = new CFrame(centre.add(radial.mul(swirlRadius)));
				ribbon.a1.CFrame = new CFrame(centre.add(radial.mul(swirlRadius + 0.2)));
				if (frac < ribbon.lastFrac) ribbon.trail.Clear(); // wrapped back to the grip: no streak along the blade
				ribbon.lastFrac = frac;
			}
		};
	}

	const burstSeconds = 1.2;
	const fadeSeconds = 0.4;
	// Cape flap: swing the cape mesh about its top edge, lifting it behind the runner.
	let capeLift = 0;
	let capeBlend = 0;
	let time = 0;
	let burstAge = math.huge;
	let destroyed = false;
	return {
		frame(dt, foot, _facing, running) {
			if (destroyed) return;
			syncInfernoBody(gear);
			time += dt;
			burstAge += dt;
			slashAge += dt;
			whirlAge += dt;
			attackControl?.update(dt);
			impactFx?.update(attackControl?.impactAge() ?? math.huge);
			if (capeWeld !== undefined && capeBase !== undefined) {
				// Soft cloth feel: slow easing, a run/idle blend instead of a hard switch, gusty layered waves,
				// plus a little side sway and twist so the single cape mesh never moves like a rigid board.
				const ease = math.min(1, dt * 2.2);
				capeLift += ((running ? 0.7 : 0.1) - capeLift) * ease;
				capeBlend += ((running ? 1 : 0) - capeBlend) * ease;
				const gust = 0.5 + 0.5 * math.sin(time * 0.9) * math.sin(time * 1.7 + 1);
				const flutter = (0.03 + 0.09 * capeBlend) * math.sin(time * (2 + 5 * capeBlend))
					+ (0.01 + 0.05 * capeBlend * gust) * math.sin(time * (3.1 + 8.5 * capeBlend) + 0.7)
					+ 0.02 * capeBlend * math.sin(time * 15.7);
				const sway = (0.025 + 0.05 * capeBlend) * math.sin(time * (1.3 + 2.4 * capeBlend) + 0.4);
				const twist = (0.02 + 0.04 * capeBlend) * math.sin(time * (1.1 + 1.9 * capeBlend) + 2.1);
				const hinge = new CFrame(0, capeHalf, 0);
				capeWeld.C0 = capeBase.mul(hinge).mul(CFrame.Angles(-(capeLift + flutter), twist, sway)).mul(hinge.Inverse());
			}
			const groundY = foot.Y + 0.1 * scale;
			for (const entry of feet) {
				entry.pad.CFrame = new CFrame(entry.part.Position.X, groundY, entry.part.Position.Z).mul(CFrame.Angles(0, 0, math.pi / 2));
				entry.scorch.CFrame = new CFrame(entry.part.Position.X, groundY + 0.02, entry.part.Position.Z).mul(CFrame.Angles(0, 0, math.pi / 2));
				entry.scorch.Transparency = 0.55 - 0.1 * noise(time, entry.seed);
			}
			updateBladeSwirl(dt);

			// Three intensity levels: idle 1x, running 2x, burst 4x (eases back over the last 0.4 s of the burst window).
			const target = running ? 2 : 1;
			const fade = math.clamp((burstSeconds + fadeSeconds - burstAge) / fadeSeconds, 0, 1);
			const multiplier = target + (4 - target) * fade;
			for (const entry of rated) entry.emitter.Rate = entry.base * multiplier;
			// Whirl: the blade burns at 3x its usual fire and its fire trail is on for the whole spin (the blade turns with the body).
			const whirling = whirlAge < WHIRL_SECONDS;
			whirlTrailOn(whirling);
			if (whirling) {
				for (const entry of bladeRated) entry.emitter.Rate = entry.base * multiplier * 3;
			}

			// Dragon breath: each mouth breathes every 2.6-3.4 s; a 0.5 s breath, then 0.3 s ease back.
			for (const b of breaths) {
				b.timer -= dt;
				if (b.timer <= 0) {
					b.age = 0;
					b.timer = 2.6 + math.random() * 0.8;
				}
				b.age += dt;
				b.strength = breathStrength(b.age);
			}
			// Mouth flames: a steady small tongue, slightly stronger while running (not part of the 2x/4x multiplier).
			// Breathing layers get rate x2.5, speed x2.2, size x1.4 at full strength.
			const runBoost = running ? 1.28 : 1;
			for (const entry of mouthRated) {
				const strength = entry.breath === undefined ? 0 : entry.breath.strength;
				entry.emitter.Rate = entry.base * runBoost * (1 + 1.5 * strength);
				if (entry.shape !== undefined) entry.shape(entry.emitter, strength);
			}
			// Flickering lights: +-25% smooth noise; breathing mouths double their light at full strength.
			for (const f of flickers) {
				const lift = f.breath === undefined ? 1 : 1 + f.breath.strength;
				f.light.Brightness = f.base * lift * (1 + 0.25 * noise(time, f.seed));
			}
			if (bladeLight !== undefined) bladeLight.Brightness *= 1 + 2.5 * math.clamp(1 - slashAge / 0.5, 0, 1);
			if (whirling && bladeLight !== undefined) bladeLight.Brightness *= 2;

			const base = running ? 2.2 : 1.6;
			const decay = math.clamp(1 - burstAge / burstSeconds, 0, 1);
			glow.Brightness = base + (6 - base) * decay + 0.12 * math.sin(time * 23) + 0.08 * math.sin(time * 41);
		},
		entrance() {
			if (destroyed) return;
			burstAge = 0;
			for (const entry of rated) entry.emitter.Emit(25);
			for (const entry of mouthRated) entry.emitter.Emit(math.floor(entry.base / 4));
		},
		goal() {
			if (destroyed) return;
			burstAge = 0;
			for (const entry of rated) entry.emitter.Emit(12);
			for (const entry of mouthRated) entry.emitter.Emit(math.floor(entry.base / 8));
		},
		attack() {
			if (destroyed) return;
			attackControl?.play();
		},
		special(mode) {
			if (destroyed || mode !== "whirl") return;
			whirlAge = 0;
			for (const entry of bladeRated) entry.emitter.Emit(25);
		},
		freezeAttack(phase) {
			if (destroyed) return;
			attackControl?.setFreeze(phase);
		},
		attackVariant(variant) {
			attackControl?.setVariant(variant);
		},
		impactShake() {
			return attackControl === undefined ? undefined : impactShake(attackControl.impactAge());
		},
		destroy() {
			if (destroyed) return;
			destroyed = true;
			attackControl?.destroy();
			impactFx?.destroy();
			releaseInfernoBody(gear);
			root.Destroy();
			bloom?.Destroy();
			for (const item of owned) item.Destroy();
		},
	};
}
