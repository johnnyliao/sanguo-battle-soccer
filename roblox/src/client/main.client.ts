// Client entry: builds the pitch, wires remotes to the renderer + HUD, drives camera each frame.
import { getRemotes, type Setup, type Snapshot } from "shared/net";
import { FollowCamera } from "./camera";
import * as fx from "./fx";
import { createHud } from "./hud";
import { FX, FX_BAD, type FxSheet } from "./fxIds";
import { createStoryUi } from "./storyUi";
import { createTutorialUi } from "./tutorialUi";
import { startInput } from "./input";
import { createActionBar, onActionSetup, onActionSnapshot, setActionMatch } from "./actionBar";
import { hideBallIndicator, updateBallIndicator } from "./ballIndicator";
import { setCalloutHuman } from "./specialCallout";
import { Renderer } from "./render";
import { buildWorld } from "./world";
import { startLobby } from "./lobby";
import { startPartyUi } from "./partyUi";
import { isLobbyEnabled } from "shared/placeRole";

const RunService = game.GetService("RunService");

// Single-player match: hide chat and player list (they cover the country cards and the HUD).
pcall(() => {
	const sg = game.GetService("StarterGui");
	sg.SetCoreGuiEnabled(Enum.CoreGuiType.Chat, false);
	sg.SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, false);
});

// Preload every effect flipbook texture so the first cast in a match does not show unloaded (solid-colour) quads.
task.spawn(() => {
	const items: Instance[] = [];
	for (const [, sheet] of pairs(FX)) {
		const img = new Instance("ImageLabel");
		img.Image = (sheet as FxSheet).id;
		items.push(img);
	}
	pcall(() =>
		game.GetService("ContentProvider").PreloadAsync(items, (id: string, status: Enum.AssetFetchStatus) => {
			if (status !== Enum.AssetFetchStatus.Success) FX_BAD.add(id);
		}),
	);
	for (const i of items) i.Destroy();
});

const remotes = getRemotes();
buildWorld();
const renderer = new Renderer();
const camera = new FollowCamera();
createActionBar();
startInput(remotes);
// The story menu is created after the HUD: it drives the HUD's country select and match reset.
let story: ReturnType<typeof createStoryUi> | undefined;
// True between match setup and the HUD leaving / full time (drives the ball indicator).
let matchLive = false;
const hud = createHud(
	remotes,
	(on) => {
		matchLive = on;
		setActionMatch(on);
		if (!on) hideBallIndicator();
	},
	// 大廳開啟時，離開比賽選單就回主城；否則回主選單。
	() => (isLobbyEnabled() ? story?.hideMenus() : story?.showMainMenu()),
);
story = createStoryUi(remotes, hud);
startLobby({ showMainMenu: story.showMainMenu, showCamp: story.showCamp });
if (isLobbyEnabled()) startPartyUi();
createTutorialUi(remotes);

remotes.Setup.OnClientEvent.Connect((s: unknown) => {
	renderer.onSetup(s as Setup);
	hud.onSetup(s as Setup);
	onActionSetup(s as Setup);
	const setup = s as Setup;
	setCalloutHuman(setup.players.find((p) => p.idx === setup.humanIdx));
});

remotes.Snapshot.OnClientEvent.Connect((s: unknown) => {
	renderer.onSnapshot(s as Snapshot);
	hud.onSnapshot(s as Snapshot);
	onActionSnapshot(s as Snapshot);
});

RunService.RenderStepped.Connect((dt) => {
	renderer.update(dt);
	const human = renderer.getHumanFoot();
	camera.update(
		dt,
		human === undefined ? undefined : human.X,
		human === undefined ? undefined : human.Z,
		renderer.getFocusX(),
		renderer.getFocusZ(),
		renderer.getAttackDirX(),
	);
	// Ball indicator (screen-edge arrow + distance) after the camera update; the renderer hides it during PK / full time.
	const ballPos = matchLive ? renderer.getLiveBallPos() : undefined;
	const selfPos = renderer.getHumanFoot();
	if (ballPos !== undefined && selfPos !== undefined) updateBallIndicator(ballPos, selfPos);
	else hideBallIndicator();
	// Camera shake from combat effects (hits, roars, crashes); the showroom stage applies its own.
	const cam = game.Workspace.CurrentCamera;
	if (cam !== undefined && game.Workspace.GetAttribute("ShowroomActive") !== true && game.Workspace.GetAttribute("LookPreviewActive") !== true) {
		const off = fx.shakeOffset(dt);
		if (off.Magnitude > 0) cam.CFrame = cam.CFrame.add(off);
	}
	// Studio debug: Workspace attribute DebugWho = charId keeps that player in frame (DebugCam = distance in studs).
	if (cam !== undefined && RunService.IsStudio()) {
		const who = game.Workspace.GetAttribute("DebugWho");
		if (typeIs(who, "string") && who !== "") {
			const dist = (game.Workspace.GetAttribute("DebugCam") as number | undefined) ?? 40;
			for (const slot of game.Workspace.FindFirstChild("Actors")?.GetChildren() ?? []) {
				const m = slot.FindFirstChild(who);
				if (m === undefined || !m.IsA("Model")) continue;
				const p = m.GetPivot().Position;
				cam.CameraType = Enum.CameraType.Scriptable;
				// DebugView = Vector3(yaw degrees from the front, distance, height offset), DebugPart = body part: close-up for gear checks.
				const view = game.Workspace.GetAttribute("DebugView");
				const partName = game.Workspace.GetAttribute("DebugPart");
				const target = m.FindFirstChild(typeIs(partName, "string") ? partName : "UpperTorso");
				const root = m.FindFirstChild("HumanoidRootPart");
				if (typeIs(view, "Vector3") && target?.IsA("BasePart") && root?.IsA("BasePart")) {
					const at = target.Position.add(new Vector3(0, view.Z, 0));
					const look = root.CFrame.LookVector;
					const flat = CFrame.lookAlong(Vector3.zero, new Vector3(look.X, 0, look.Z)).mul(CFrame.Angles(0, math.rad(view.X), 0)).LookVector;
					const lift = game.Workspace.GetAttribute("DebugLift"); // extra camera height in studs (to look down on a slash)
						cam.CFrame = CFrame.lookAt(at.add(flat.mul(view.Y)).add(new Vector3(0, view.Y * 0.12 + (typeIs(lift, "number") ? lift : 0), 0)), at);
					continue;
				}
				cam.CFrame = CFrame.lookAt(p.add(new Vector3(0, dist * 0.79, dist * 0.62)), p.add(new Vector3(0, 2, 0)));
			}
		}
	}
});
