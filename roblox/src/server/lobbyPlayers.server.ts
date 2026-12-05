// 大廳玩家（伺服器）：玩家以自己的主公外觀（Roblox 角色）進入主城，頭上顯示「流派 Lv.等級」與玩家名稱。
// 比賽中（玩家屬性 InMatch = true，由 match.server.ts 設定）角色會被錨定，回大廳後解除。
// 只在大廳功能開啟時運作（match.server.ts 已把 CharacterAutoLoads 關掉，角色由這裡載入）。
import { isLobbyEnabled } from "shared/placeRole";
import { classInfo, parseLordClass } from "shared/loadout";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

/** 等 Workspace.Lobby 建好的秒數。 */
const LOBBY_WAIT = 30;
/** 死亡後幾秒重生。 */
const RESPAWN_SECONDS = 3;
/** 出生點隨機散開的半徑與抬高（避免卡進地面）。 */
const SPAWN_SPREAD = 6;
const SPAWN_LIFT = 4;
/** 沒有流派時的頭銜。 */
const NO_CLASS_TITLE = "新兵";

const TITLE_GOLD = Color3.fromRGB(255, 214, 90);
const NAME_WHITE = Color3.fromRGB(255, 255, 255);
const STROKE = Color3.fromRGB(20, 14, 6);

/** 玩家的 HumanoidDescription 快取（重生時重用）。 */
const descriptions = new Map<Player, HumanoidDescription>();
/** 已開始載入角色的玩家（避免重複註冊）。 */
const started = new Set<Player>();

/** 取玩家的外觀描述：抓得到真實外觀就用，否則（Studio 測試玩家等）用預設。 */
function getDescription(player: Player): HumanoidDescription {
	const cached = descriptions.get(player);
	if (cached !== undefined) return cached;
	let desc: HumanoidDescription | undefined;
	if (player.UserId > 0) {
		const [ok, result] = pcall(() => {
			return Players.GetHumanoidDescriptionFromUserIdAsync(player.UserId as never);
		});
		if (ok && result !== undefined) desc = result;
	}
	if (desc === undefined) desc = new Instance("HumanoidDescription");
	descriptions.set(player, desc);
	return desc;
}

/** 頭銜文字：「<流派> Lv.<等級>」，沒有流派就是「新兵」。 */
function titleText(player: Player): string {
	const level = player.GetAttribute("LordLevel");
	const lv = typeIs(level, "number") ? math.floor(level) : 1;
	const cls = parseLordClass(player.GetAttribute("LordClass"));
	const name = cls === undefined ? NO_CLASS_TITLE : classInfo(cls).name;
	return `${name} Lv.${lv}`;
}

function makeLine(parent: Instance, text: string, color: Color3, y: number, h: number): TextLabel {
	const label = new Instance("TextLabel");
	label.BackgroundTransparency = 1;
	label.Size = UDim2.fromScale(1, h);
	label.Position = UDim2.fromScale(0, y);
	label.Text = text;
	label.TextScaled = true;
	label.Font = Enum.Font.GothamBold;
	label.TextColor3 = color;
	label.TextStrokeColor3 = STROKE;
	label.TextStrokeTransparency = 0;
	label.Parent = parent;
	return label;
}

/** 在角色頭上掛頭銜，並隨玩家屬性 LordLevel / LordClass 更新。 */
function attachTitle(player: Player, character: Model): void {
	const head = character.WaitForChild("Head", 10);
	if (head === undefined || !head.IsA("BasePart")) return;
	const old = head.FindFirstChild("LordTitle");
	if (old !== undefined) old.Destroy();

	const gui = new Instance("BillboardGui");
	gui.Name = "LordTitle";
	gui.Adornee = head;
	gui.Size = UDim2.fromScale(6, 1.2);
	gui.StudsOffset = new Vector3(0, 2.6, 0);
	gui.MaxDistance = 90;
	gui.AlwaysOnTop = false;
	const titleLabel = makeLine(gui, titleText(player), TITLE_GOLD, 0, 0.62);
	makeLine(gui, player.DisplayName, NAME_WHITE, 0.64, 0.36);
	gui.Parent = head;

	const refresh = (): void => {
		titleLabel.Text = titleText(player);
	};
	const c1 = player.GetAttributeChangedSignal("LordLevel").Connect(refresh);
	const c2 = player.GetAttributeChangedSignal("LordClass").Connect(refresh);
	gui.Destroying.Connect(() => {
		c1.Disconnect();
		c2.Disconnect();
	});
}

/** 比賽中（InMatch）錨定角色，回大廳解除。 */
function applyFreeze(player: Player): void {
	const character = player.Character;
	if (character === undefined) return;
	const root = character.FindFirstChild("HumanoidRootPart");
	if (root !== undefined && root.IsA("BasePart")) {
		root.Anchored = player.GetAttribute("InMatch") === true;
	}
}

function loadCharacter(player: Player): void {
	if (player.Parent === undefined) return;
	const desc = getDescription(player);
	if (player.Parent === undefined) return;
	const [ok, err] = pcall(() => {
		player.LoadCharacterWithHumanoidDescription(desc);
	});
	if (!ok) warn(`[lobby] LoadCharacter failed for ${player.Name}: ${err}`);
}

function onCharacterAdded(player: Player, character: Model, spawn: BasePart | undefined): void {
	if (spawn !== undefined) {
		const dx = (math.random() * 2 - 1) * SPAWN_SPREAD;
		const dz = (math.random() * 2 - 1) * SPAWN_SPREAD;
		character.PivotTo(spawn.CFrame.add(new Vector3(dx, SPAWN_LIFT, dz)));
	}
	const humanoid = character.WaitForChild("Humanoid", 10);
	if (humanoid !== undefined && humanoid.IsA("Humanoid")) {
		// 頭上只留自己的頭銜，不顯示 Roblox 預設名稱列。
		humanoid.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None;
		humanoid.Died.Connect(() => {
			task.delay(RESPAWN_SECONDS, () => {
				if (player.Parent !== undefined) loadCharacter(player);
			});
		});
	}
	applyFreeze(player);
	attachTitle(player, character);
}

function setupPlayer(player: Player, spawn: BasePart | undefined): void {
	if (started.has(player)) return;
	started.add(player);
	player.CharacterAdded.Connect((character) => {
		onCharacterAdded(player, character, spawn);
	});
	player.GetAttributeChangedSignal("InMatch").Connect(() => applyFreeze(player));
	task.spawn(loadCharacter, player);
}

if (isLobbyEnabled()) {
	task.spawn(() => {
		const lobby = Workspace.WaitForChild("Lobby", LOBBY_WAIT);
		const anchors = lobby === undefined ? undefined : lobby.WaitForChild("Anchors", LOBBY_WAIT);
		const spawnPart = anchors === undefined ? undefined : anchors.WaitForChild("Spawn", LOBBY_WAIT);
		const spawn = spawnPart !== undefined && spawnPart.IsA("BasePart") ? spawnPart : undefined;
		if (spawn === undefined) warn("[lobby] Workspace.Lobby.Anchors.Spawn missing, players spawn at the default place");

		Players.PlayerAdded.Connect((player) => setupPlayer(player, spawn));
		Players.PlayerRemoving.Connect((player) => {
			descriptions.delete(player);
			started.delete(player);
		});
		for (const player of Players.GetPlayers()) setupPlayer(player, spawn);
	});
}
