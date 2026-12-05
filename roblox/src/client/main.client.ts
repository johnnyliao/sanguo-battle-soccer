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
const hud = createHud(
	remotes,
	(on) => setActionMatch(on),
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
	// Camera shake from combat effects (hits, roars, crashes); the showroom stage applies its own.
	const cam = game.Workspace.CurrentCamera;
	if (cam !== undefined && game.Workspace.GetAttribute("ShowroomActive") !== true && game.Workspace.GetAttribute("LookPreviewActive") !== true) {
		const off = fx.shakeOffset(dt);
		if (off.Magnitude > 0) cam.CFrame = cam.CFrame.add(off);
	}
});
