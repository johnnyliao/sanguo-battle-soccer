/** Visual props and effects for the Inferno fitting-room preset. */
import { decorateInferno } from "./infernoArt";
import { releaseInfernoBody, syncInfernoBody } from "./infernoArmor";

const FIRE8 = "rbxassetid://17703243127";
const FIRE4 = "rbxassetid://17703378809";
const GROUND4 = "rbxassetid://17703352839";
const RIBBON = "rbxassetid://133611931002938";
const sparks = "rbxasset://textures/particles/sparkles_main.dds";
const smoke = "rbxasset://textures/particles/smoke_main.dds";
const coal = Color3.fromRGB(34, 22, 25);
const darkRed = Color3.fromRGB(140, 35, 25);
const ember = Color3.fromRGB(255, 87, 22);
const fire = Color3.fromRGB(255, 174, 53);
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

export interface InfernoPreviewFx {
	frame(dt: number, foot: Vector3, facing: Vector3, running: boolean): void;
	entrance(): void;
	goal(): void;
	destroy(): void;
}

interface Rated {
	emitter: ParticleEmitter;
	base: number;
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

/** Creates an emitter that is driven by the three-level rate multiplier in frame(). */
function emitter(parent: Instance, name: string, texture: string, base: number, rated: Rated[]): ParticleEmitter {
	const result = new Instance("ParticleEmitter");
	result.Name = name;
	result.Texture = texture;
	result.LightEmission = 1;
	result.LightInfluence = 0;
	result.Rate = base;
	result.Parent = parent;
	rated.push({ emitter: result, base });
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

function dust(parent: Instance, name: string, image: string, dark: Color3, bright: Color3, radius: number): ParticleEmitter {
	const result = new Instance("ParticleEmitter");
	result.Name = name;
	result.Texture = image;
	result.Color = new ColorSequence(bright, dark);
	result.LightEmission = image === sparks ? 0.6 : 0.28;
	result.LightInfluence = 0;
	result.Size = new NumberSequence(radius, 0);
	result.Transparency = new NumberSequence(0.24, 1);
	result.Lifetime = new NumberRange(0.35, 0.65);
	result.Speed = new NumberRange(1.1, 3.6);
	result.SpreadAngle = new Vector2(32, 32);
	result.Acceleration = new Vector3(0, 2.1, 0);
	result.Rate = 0;
	result.Parent = parent;
	return result;
}

function ribbon(a: Attachment, b: Attachment, width: number, endWidth: number): Beam {
	const beam = new Instance("Beam");
	beam.Name = "InfernoFlameRibbon";
	beam.Attachment0 = a;
	beam.Attachment1 = b;
	beam.Texture = RIBBON;
	beam.TextureMode = Enum.TextureMode.Stretch;
	beam.TextureLength = 1;
	beam.TextureSpeed = 2;
	beam.FaceCamera = true;
	beam.Color = new ColorSequence(fire, ember);
	beam.Transparency = new NumberSequence(0.18, 0.7);
	beam.LightEmission = 1;
	beam.LightInfluence = 0;
	beam.Segments = 12;
	beam.Width0 = width;
	beam.Width1 = endWidth;
	beam.Enabled = false;
	beam.Parent = a;
	return beam;
}

export function createInfernoPreviewFx(avatar: Model, gear: Folder, stage: Instance): InfernoPreviewFx {
	const torso = avatar.FindFirstChild("UpperTorso") as BasePart;
	const hips = avatar.FindFirstChild("LowerTorso") as BasePart;
	const scale = math.clamp(torso.Size.X / 1.9, 0.52, 1.6);
	const root = new Instance("Folder");
	root.Name = "InfernoPreviewEffects";
	root.Parent = stage;

	// Avatar-attached instances are tracked here so destroy() removes them even if the avatar is reused.
	const owned: Instance[] = [];
	const rated: Rated[] = [];
	const bloom = new Instance("BloomEffect");
	bloom.Name = "InfernoBloom";
	bloom.Intensity = 1;
	bloom.Size = 24;
	bloom.Threshold = 0.95;
	bloom.Parent = game.GetService("Lighting");

	const diameter = 1.42 * scale;
	const ball = part(root, "InfernoLavaFootball", Vector3.one.mul(diameter * 0.94), coal, Enum.PartType.Ball, Enum.Material.Slate);
	const core = part(root, "MagmaCore", Vector3.one.mul(diameter * 0.91), darkRed, Enum.PartType.Ball, Enum.Material.Neon);
	const ballSeal = part(root, "FootballDragonSeal", new Vector3(0.77, 0.77, 1.06).mul(diameter), coal, Enum.PartType.Block, Enum.Material.SmoothPlastic);
	ballSeal.Transparency = 1;
	decorateInferno(ballSeal, Enum.NormalId.Front, "ball");
	decorateInferno(ballSeal, Enum.NormalId.Back, "ball");
	const panels: { shell: Part; pose: CFrame; glow: Part }[] = [];
	const directions = [
		new Vector3(1, 1, 1), new Vector3(-1, 1, 1), new Vector3(1, -1, 1), new Vector3(-1, -1, 1),
		new Vector3(1, 1, -1), new Vector3(-1, 1, -1), new Vector3(1, -1, -1), new Vector3(-1, -1, -1),
	];
	for (const direction of directions) {
		const normal = direction.Unit;
		const shell = part(root, "CharredPanel", new Vector3(0.46, 0.43, 0.15).mul(diameter), coal, Enum.PartType.Ball, Enum.Material.Slate);
		const glow = part(root, "MagmaCrack", new Vector3(0.50, 0.48, 0.13).mul(diameter), ember, Enum.PartType.Ball, Enum.Material.Neon);
		const pose = CFrame.lookAt(normal.mul(diameter * 0.45), normal.mul(diameter));
		panels.push({ shell, pose, glow });
	}
	const ballEmbers = dust(ball, "FootballEmbers", sparks, darkRed, fire, 0.24 * scale);
	ballEmbers.Rate = 10;
	rated.push({ emitter: ballEmbers, base: 10 });
	const ballSmoke = dust(ball, "FootballSmoke", smoke, darkRed, ember, 0.5 * scale);
	ballSmoke.Rate = 3;
	rated.push({ emitter: ballSmoke, base: 3 });
	const ballFire = emitter(ball, "FootballFire", FIRE4, 8, rated);
	flipbook(ballFire, Enum.ParticleFlipbookLayout.Grid4x4);
	ballFire.Size = grow(1.2 * scale, 2.1 * scale);
	ballFire.Lifetime = new NumberRange(0.4, 0.7);
	ballFire.Speed = new NumberRange(0.5, 1.5);

	// Invisible flat disc on the ground; its top surface is the ground fire source and the pillar/ribbon anchor.
	const floor = part(root, "InfernoGroundDisc", new Vector3(0.2, 3.2 * scale, 3.2 * scale), coal, Enum.PartType.Cylinder, Enum.Material.SmoothPlastic);
	floor.Transparency = 1;
	const groundFire = emitter(floor, "InfernoGroundFire", GROUND4, 6, rated);
	flipbook(groundFire, Enum.ParticleFlipbookLayout.Grid4x4);
	groundFire.Brightness = 4;
	groundFire.ZOffset = -0.5;
	groundFire.Shape = Enum.ParticleEmitterShape.Disc;
	groundFire.ShapeStyle = Enum.ParticleEmitterShapeStyle.Surface;
	groundFire.EmissionDirection = Enum.NormalId.Top;
	groundFire.Size = grow(1.5 * scale, 2.7 * scale);
	groundFire.Lifetime = new NumberRange(0.4, 0.7);
	groundFire.Speed = new NumberRange(0.5, 1.5);

	const pillar = emitter(floor, "InfernoFirePillar", FIRE8, 0, rated);
	flipbook(pillar, Enum.ParticleFlipbookLayout.Grid8x8);
	pillar.Enabled = false;
	pillar.EmissionDirection = Enum.NormalId.Top;
	pillar.Size = grow(3 * scale, 6 * scale);
	pillar.Lifetime = new NumberRange(0.6, 0.9);
	pillar.Speed = new NumberRange(12, 18);

	// Shoulder dragon fire and flame ribbons trailing behind the runner.
	const tailL = attachment(floor, "InfernoFx_TrailL");
	const tailR = attachment(floor, "InfernoFx_TrailR");
	const trails = [tailL, tailR];
	const shoulderFire: ParticleEmitter[] = [];
	const ribbons: Beam[] = [];
	for (const side of [-1, 1]) {
		// Tilt the socket so its local +Y (EmissionDirection Top) leans away from the head: left (-X) tilts toward -X.
		const socket = attachment(torso, "InfernoFx_Shoulder",
			new CFrame(side * 0.62 * torso.Size.X, 0.5 * torso.Size.Y, -0.55 * torso.Size.Z).mul(CFrame.Angles(0, 0, -side * 0.9)));
		owned.push(socket);
		const flames = emitter(socket, "InfernoShoulderFire", FIRE4, 8, rated);
		flipbook(flames, Enum.ParticleFlipbookLayout.Grid4x4);
		flames.Size = grow(0.8 * scale, 1.6 * scale);
		flames.Lifetime = new NumberRange(0.45, 0.75);
		flames.Speed = new NumberRange(3, 5);
		flames.SpreadAngle = new Vector2(20, 20);
		flames.Acceleration = new Vector3(0, 4, 0);
		flames.EmissionDirection = Enum.NormalId.Top;
		flames.ZOffset = -1.2;
		shoulderFire.push(flames);
		ribbons.push(ribbon(socket, side < 0 ? trails[0] : trails[1], 1.1 * scale, 0.1 * scale));
	}

	// Back aura.
	const aura = attachment(torso, "InfernoFx_Aura", new CFrame(0, 0.3 * torso.Size.Y, 0.6 * torso.Size.Z));
	owned.push(aura);
	const backAura = emitter(aura, "InfernoBackAura", FIRE8, 7, rated);
	flipbook(backAura, Enum.ParticleFlipbookLayout.Grid8x8);
	backAura.Size = grow(3.6 * scale, 5.7 * scale);
	backAura.Lifetime = new NumberRange(0.6, 1.0);
	backAura.Speed = new NumberRange(1, 2);
	backAura.EmissionDirection = Enum.NormalId.Top;
	backAura.ZOffset = -2.5;

	// Cape-hem fire, streaming backward when running.
	const hems: ParticleEmitter[] = [];
	for (const x of [-0.4, 0, 0.4]) {
		const point = attachment(hips, "InfernoFx_Hem", new CFrame(x * hips.Size.X, -0.9 * hips.Size.Y, 0.7 * hips.Size.Z));
		owned.push(point);
		const hem = emitter(point, "InfernoHemFire", FIRE4, 5, rated);
		flipbook(hem, Enum.ParticleFlipbookLayout.Grid4x4);
		hem.Size = grow(1.35 * scale, 2.55 * scale);
		hem.ZOffset = -1.5;
		hem.Lifetime = new NumberRange(0.4, 0.7);
		hem.Speed = new NumberRange(1, 2);
		hems.push(hem);
	}

	// Rising embers from the upper torso.
	const emberPoint = attachment(torso, "InfernoFx_Embers", new CFrame(0, 0.5 * torso.Size.Y, 0));
	owned.push(emberPoint);
	const embers = emitter(emberPoint, "InfernoEmbers", sparks, 14, rated);
	embers.Size = grow(0.22 * scale, 0.08 * scale);
	embers.Lifetime = new NumberRange(1.4, 2.4);
	embers.Speed = new NumberRange(3, 6);
	embers.SpreadAngle = new Vector2(50, 50);
	embers.EmissionDirection = Enum.NormalId.Top;
	embers.Drag = 1;
	embers.Color = new ColorSequence(Color3.fromRGB(255, 200, 80), Color3.fromRGB(255, 90, 20));
	embers.Transparency = new NumberSequence(0.2, 1);

	// Dark smoke behind the back.
	const smokePoint = attachment(torso, "InfernoFx_Smoke", new CFrame(0, 0, 0.6 * torso.Size.Z));
	owned.push(smokePoint);
	const backSmoke = emitter(smokePoint, "InfernoBackSmoke", smoke, 3, rated);
	backSmoke.Color = new ColorSequence(Color3.fromRGB(60, 30, 25), Color3.fromRGB(30, 25, 25));
	backSmoke.Transparency = new NumberSequence(0.65, 1);
	backSmoke.Size = grow(2 * scale, 5 * scale);
	backSmoke.Lifetime = new NumberRange(1.5, 2.5);
	backSmoke.Speed = new NumberRange(0.5, 1.5);
	backSmoke.LightEmission = 0;
	backSmoke.ZOffset = -2;

	// Warm light on the torso.
	const glow = new Instance("PointLight");
	glow.Name = "InfernoFx_Light";
	glow.Color = Color3.fromRGB(255, 120, 40);
	glow.Range = 12 * scale;
	glow.Shadows = false;
	glow.Brightness = 1.6;
	glow.Parent = torso;
	owned.push(glow);

	// Flame trail behind the lava football when it flies into the goal.
	const ballTrailEnd = attachment(floor, "InfernoFx_BallTrailEnd");
	const goalTail = ribbon(attachment(ball, "InfernoFx_BallWake"), ballTrailEnd, 1.47 * scale, 0.06 * scale);

	const ballFlightSeconds = 1.3;
	const burstSeconds = 1.2;
	const fadeSeconds = 0.4;
	// Cape flap: swing the cape mesh about its top edge, lifting it behind the runner.
	const capeMesh = gear.FindFirstChild("InfernoMesh_cape");
	const capeWeld = capeMesh?.FindFirstChildWhichIsA("Weld");
	const capeBase = capeWeld?.C0;
	const capeHalf = capeMesh?.IsA("BasePart") ? capeMesh.Size.Y / 2 : 0;
	let capeLift = 0;
	let capeBlend = 0;
	let time = 0;
	let burstAge = math.huge;
	let flightAge = math.huge;
	let destroyed = false;
	return {
		frame(dt, foot, facing, running) {
			if (destroyed) return;
			syncInfernoBody(gear);
			time += dt;
			burstAge += dt;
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
			flightAge += dt;
			const forward = facing.Magnitude > 0.001 ? facing.Unit : new Vector3(0, 0, -1);
			const side = forward.Cross(Vector3.yAxis);
			floor.CFrame = new CFrame(foot.add(new Vector3(0, 0.1 * scale, 0))).mul(CFrame.Angles(0, 0, math.pi / 2));
			const home = foot.add(forward.mul(1.32 * scale)).add(side.mul(0.90 * scale));
			const inFlight = flightAge < ballFlightSeconds;
			const progress = inFlight ? math.clamp(flightAge / ballFlightSeconds, 0, 1) : 0;
			const travel = 4 * progress * (1 - progress);
			const location = home.add(side.mul(travel * 3.15 * scale)).add(forward.mul(travel * 1.4 * scale));
			const lift = diameter * 0.59 + 0.09 * scale * math.sin(time * 3.7) + travel * 2.2 * scale;
			const spin = time * 1.25 + travel * 3;
			ball.CFrame = new CFrame(location.add(new Vector3(0, lift, 0))).mul(CFrame.Angles(spin * 0.25, spin, -0.34));
			core.CFrame = ball.CFrame;
			const camera = game.Workspace.CurrentCamera;
			ballSeal.CFrame = camera === undefined
				? ball.CFrame
				: CFrame.lookAt(ball.Position, camera.CFrame.Position).mul(CFrame.Angles(0, 0, spin * 0.24));
			for (const panel of panels) {
				panel.shell.CFrame = ball.CFrame.mul(panel.pose);
				panel.glow.CFrame = panel.shell.CFrame.mul(new CFrame(0, 0, diameter * 0.021));
			}
			const ballHot = inFlight && progress < 0.92;
			goalTail.Enabled = ballHot;
			const trailWorld = ball.Position.sub(side.mul((2.5 - travel) * scale)).sub(new Vector3(0, 0.62 * scale, 0));
			ballTrailEnd.Position = floor.CFrame.PointToObjectSpace(trailWorld);

			// Three intensity levels: idle 1x, running 2x, burst 4x (eases back over the last 0.4 s of the burst window).
			const target = running ? 2 : 1;
			const fade = math.clamp((burstSeconds + fadeSeconds - burstAge) / fadeSeconds, 0, 1);
			const multiplier = target + (4 - target) * fade;
			for (const entry of rated) entry.emitter.Rate = entry.base * multiplier;

			const hip = new Vector3(torso.Position.X, torso.Position.Y + 0.5 * torso.Size.Y, torso.Position.Z)
				.sub(forward.mul(3.5 * scale))
				.add(new Vector3(0, math.sin(time * 9) * 0.12 * scale, 0));
			tailL.Position = floor.CFrame.PointToObjectSpace(hip.add(side.mul(0.6 * scale)));
			tailR.Position = floor.CFrame.PointToObjectSpace(hip.sub(side.mul(0.6 * scale)));
			const streamingRibbons = running || burstAge < burstSeconds;
			for (const beam of ribbons) beam.Enabled = streamingRibbons;

			const pull = new Vector3(0, 5, 0).sub(forward.mul(running ? 10 : 2));
			for (const hem of hems) hem.Acceleration = pull;

			const base = running ? 2.2 : 1.6;
			const decay = math.clamp(1 - burstAge / burstSeconds, 0, 1);
			glow.Brightness = base + (6 - base) * decay + 0.12 * math.sin(time * 23) + 0.08 * math.sin(time * 41);
		},
		entrance() {
			if (destroyed) return;
			burstAge = 0;
			pillar.Emit(45);
			groundFire.Emit(70);
			for (const flames of shoulderFire) flames.Emit(20);
			embers.Emit(140);
		},
		goal() {
			if (destroyed) return;
			burstAge = 0;
			flightAge = 0;
			pillar.Emit(30);
			groundFire.Emit(45);
			embers.Emit(60);
		},
		destroy() {
			if (destroyed) return;
			destroyed = true;
			releaseInfernoBody(gear);
			root.Destroy();
			bloom.Destroy();
			for (const item of owned) item.Destroy();
		},
	};
}
