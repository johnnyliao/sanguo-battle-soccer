import type { LookMap } from "shared/cosmetics";
import type { LordClass } from "shared/game/data";
import { drawAvatar, makeAvatar, type AvatarView } from "./avatars";
import { shakeOffset } from "./fx";
import { createLookFx, type LookFx } from "./lookFx";
import { applyLook } from "./rankGear";

const Players = game.GetService("Players");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");
const STEP = "LookPreviewCamera";
const ACTIVE = "LookPreviewActive";
const CENTER = new Vector3(0, 190, 620);
const FACING = new Vector3(0, 0, -1);
const LORD_HEIGHT = 8.8;
const FOV = 42;
const VIEW_ANGLE = { front: 0, side: math.pi / 2, back: math.pi };

type View = keyof typeof VIEW_ANGLE;
type Effect = "entrance" | "goal";
type Fit = { id: string; depth: number; offsetY: number };

export interface PreviewStage {
	setLook(look: LookMap, lordClass: LordClass, fit?: Fit): void;
	setView(view: View): void;
	rotate(deltaX: number): void;
	zoom(delta: number): void;
	setRunning(running: boolean): void;
	play(effect: Effect): void;
	destroy(): void;
}

function isRig(instance: Instance | undefined): instance is Model {
	return instance?.IsA("Model") === true && instance.FindFirstChildOfClass("Humanoid")?.RigType === Enum.HumanoidRigType.R15
		&& instance.FindFirstChild("HumanoidRootPart")?.IsA("BasePart") === true && instance.FindFirstChild("UpperTorso")?.IsA("BasePart") === true;
}

function findTemplate(id: string): Model | undefined {
	const deadline = os.clock() + 3;
	const folder = ReplicatedStorage.FindFirstChild("Avatars") ?? ReplicatedStorage.WaitForChild("Avatars", 1);
	const own = folder?.FindFirstChild(id) ?? folder?.WaitForChild(id, math.max(0.1, deadline - os.clock()));
	if (isRig(own)) return own;
	const generic = folder?.FindFirstChild("zhaoyun");
	return isRig(generic) ? generic : undefined;
}

function part(parent: Instance, name: string, shape: Enum.PartType, cf: CFrame, size: Vector3, color: Color3): Part {
	const result = new Instance("Part");
	result.Name = name;
	result.Shape = shape;
	result.Anchored = true;
	result.CanCollide = false;
	result.CanTouch = false;
	result.CanQuery = false;
	result.CastShadow = false;
	result.Color = color;
	result.Size = size;
	result.CFrame = cf;
	result.Parent = parent;
	return result;
}

function createSet(): Folder {
	const folder = new Instance("Folder");
	folder.Name = "LookPreviewStage";
	const flat = CFrame.Angles(0, 0, math.pi / 2);
	const disc = (name: string, y: number, thickness: number, diameter: number, color: Color3) =>
		part(folder, name, Enum.PartType.Cylinder, new CFrame(CENTER.add(new Vector3(0, y, 0))).mul(flat), new Vector3(thickness, diameter, diameter), color);
	disc("Floor", -2.25, 1, 130, Color3.fromRGB(22, 23, 39));
	disc("TurntableBase", -1.15, 1.7, 13, Color3.fromRGB(44, 42, 65));
	disc("TurntableTrim", -0.32, 0.3, 13.2, Color3.fromRGB(215, 156, 76)).Material = Enum.Material.Metal;
	disc("TurntableTop", -0.14, 0.28, 12.6, Color3.fromRGB(79, 71, 96));

	const backdropTarget = CENTER.add(new Vector3(0, 19, 0));
	for (let i = 0; i < 12; i++) {
		const angle = (i / 12) * 2 * math.pi;
		const pos = backdropTarget.add(new Vector3(math.cos(angle) * 55, 0, math.sin(angle) * 55));
		part(folder, "Backdrop", Enum.PartType.Block, CFrame.lookAt(pos, backdropTarget), new Vector3(30, 46, 1), Color3.fromRGB(38, 39, 63));
	}
	for (const [offset, color] of [
		[new Vector3(-8, 11, -10), Color3.fromRGB(255, 230, 199)],
		[new Vector3(8, 9, 10), Color3.fromRGB(199, 212, 255)],
	] as const) {
		const host = part(folder, "LightHost", Enum.PartType.Block, new CFrame(CENTER.add(offset)), Vector3.one, color);
		host.Transparency = 1;
		const light = new Instance("PointLight");
		light.Color = color;
		light.Brightness = 2;
		light.Range = 25;
		light.Parent = host;
	}
	folder.Parent = Workspace;
	return folder;
}

export function createPreviewStage(): PreviewStage {
	const player = Players.LocalPlayer;
	const charId = `lord_${player.UserId}`;
	const folder = createSet();
	const bannerInstances = new Set<Instance>();
	const previousActive = Workspace.GetAttribute(ACTIVE);
	Workspace.SetAttribute(ACTIVE, true);
	const cameras = new Map<Camera, { type: Enum.CameraType; pose: CFrame; focus: CFrame; fov: number }>();
	let avatar: AvatarView | undefined;
	let fxModel: Model | undefined;
	let lookFx: LookFx | undefined;
	let look: LookMap = {};
	let lordClass: LordClass | undefined;
	let fit: Fit | undefined;
	let pending: Effect | undefined;
	let destroyed = false;
	let running = false;
	let elapsed = 0;
	let azimuth = 0;
	let distance = 21;

	function refreshLook(): void {
		if (avatar === undefined || lordClass === undefined) return;
		applyLook(avatar.model, look, lordClass, fit);
		fxModel?.Destroy();
		fxModel = new Instance("Model");
		fxModel.Name = "LookPreviewEffects";
		fxModel.Parent = folder;
		lookFx = createLookFx(fxModel, look, lordClass, true, player.DisplayName, LORD_HEIGHT);
		lookFx.frame(0, CENTER, FACING);
	}

	function playEffect(effect: Effect): void {
		if (destroyed) return;
		if (lookFx === undefined) {
			pending = effect;
			return;
		}
		if (effect === "entrance") {
			const gui = player.FindFirstChildOfClass("PlayerGui");
			const before = new Set(gui?.GetChildren() ?? []);
			lookFx.entrance();
			for (const child of gui?.GetChildren() ?? []) {
				if (child.Name === "LookFxBanner" && !before.has(child)) bannerInstances.add(child);
			}
		} else {
			const right = new Vector3(math.cos(azimuth), 0, -math.sin(azimuth));
			lookFx.goal(CENTER.sub(right.mul(11)), CENTER.add(right.mul(11)));
		}
	}

	RunService.BindToRenderStep(STEP, Enum.RenderPriority.Camera.Value + 3, (dt) => {
		elapsed += dt;
		if (avatar !== undefined) {
			const now = os.clock();
			// Give the existing gait controller a steady foot speed without moving the avatar off the turntable.
			avatar.lastFoot = running ? CENTER.sub(FACING.mul(7 * (now - avatar.lastClock))) : CENTER;
			drawAvatar(avatar, CENTER, FACING.X, FACING.Z, "normal", now);
		}
		// Sweep the existing trail emitters behind the runner so Roblox can draw a trail from their motion.
		const trailFoot = running ? CENTER.sub(FACING.mul(0.95 + 0.75 * math.sin(elapsed * 9))) : CENTER;
		lookFx?.frame(dt, trailFoot, FACING);

		const camera = Workspace.CurrentCamera;
		if (camera === undefined) return;
		if (!cameras.has(camera)) cameras.set(camera, { type: camera.CameraType, pose: camera.CFrame, focus: camera.Focus, fov: camera.FieldOfView });
		const focus = CENTER.add(new Vector3(0, 4.5, 0));
		const eye = focus.add(new Vector3(-math.sin(azimuth) * distance, distance * 0.18, -math.cos(azimuth) * distance));
		const cameraPose = CFrame.lookAt(eye, focus);
		const aspect = camera.ViewportSize.X / math.max(1, camera.ViewportSize.Y);
		const offset = cameraPose.RightVector.mul(distance * math.tan(math.rad(FOV / 2)) * aspect * 0.32);
		camera.CameraType = Enum.CameraType.Scriptable;
		camera.FieldOfView = FOV;
		camera.CFrame = cameraPose.add(offset).add(shakeOffset(dt));
		camera.Focus = new CFrame(focus);
	});

	task.spawn(() => {
		let template = findTemplate(charId);
		if (destroyed) return;
		let owned = false;
		if (template === undefined) {
			const description = new Instance("HumanoidDescription");
			const [ok, defaultRig] = pcall(() => Players.CreateHumanoidModelFromDescriptionAsync(description, Enum.HumanoidRigType.R15));
			description.Destroy();
			if (ok) {
				template = defaultRig;
				owned = true;
			}
		}
		if (template !== undefined && isRig(template) && !destroyed) {
			avatar = makeAvatar(template, folder, LORD_HEIGHT, charId);
			refreshLook();
			if (pending !== undefined) {
				playEffect(pending);
				pending = undefined;
			}
		} else if (!destroyed) {
			warn("[試衣間] 無法載入 R15 主公模型");
		}
		if (owned) template?.Destroy();
	});

	return {
		setLook(nextLook, nextClass, nextFit) {
			look = nextLook;
			lordClass = nextClass;
			fit = nextFit;
			refreshLook();
		},
		setView(view) {
			azimuth = VIEW_ANGLE[view];
		},
		rotate(deltaX) {
			azimuth = (azimuth + deltaX * 0.008) % (2 * math.pi);
		},
		zoom(delta) {
			distance = math.clamp(distance - delta * 2, 10, 38);
		},
		setRunning(value) {
			running = value;
		},
		play(effect) {
			playEffect(effect);
		},
		destroy() {
			if (destroyed) return;
			destroyed = true;
			RunService.UnbindFromRenderStep(STEP);
			for (const [camera, saved] of cameras) {
				if (camera.Parent === undefined) continue;
				camera.FieldOfView = saved.fov;
				camera.CFrame = saved.pose;
				camera.Focus = saved.focus;
				camera.CameraType = saved.type;
			}
			for (const banner of bannerInstances) banner.Destroy();
			folder.Destroy();
			avatar = undefined;
			lookFx = undefined;
			Workspace.SetAttribute(ACTIVE, previousActive);
		},
	};
}
