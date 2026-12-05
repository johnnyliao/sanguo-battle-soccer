// 大廳地圖（伺服器）：依 shared/lobbyLayout 建立地面、木柵、錨點、灰盒子、標示與互動提示。
// 美術替換：ServerStorage.LobbyArt 內與錨點同名的 Model/BasePart 會放進 Lobby/Art，並取代 Lobby/Greybox 同名資料夾。
import { isLobbyEnabled } from "shared/placeRole";
import { anchorCFrame, LOBBY_ANCHORS, LOBBY_ORIGIN, LOBBY_SIZE } from "shared/lobbyLayout";
import type { LobbyAnchorName } from "shared/lobbyLayout";

const ServerStorage = game.GetService("ServerStorage");
const Workspace = game.GetService("Workspace");

const GROUND_COLOR = Color3.fromRGB(120, 92, 60);
const SLATE_COLOR = Color3.fromRGB(140, 140, 145);
const WOOD_COLOR = Color3.fromRGB(110, 78, 45);
const GREYBOX_COLOR = Color3.fromRGB(160, 155, 145);
const TENT_COLOR = Color3.fromRGB(200, 180, 120);
const RESERVED_COLOR = Color3.fromRGB(120, 170, 220);

const PALISADE_HEIGHT = 8;
const PALISADE_THICKNESS = 2;
const GATE_OPENING = 30;

/** 建立一個錨定、可碰撞的方塊（Parent 最後設定）。 */
function makeBlock(parent: Instance, cf: CFrame, size: Vector3, color: Color3, material: Enum.Material, name?: string): Part {
	const part = new Instance("Part");
	part.Anchored = true;
	part.CanCollide = true;
	part.Size = size;
	part.CFrame = cf;
	part.Color = color;
	part.Material = material;
	if (name !== undefined) part.Name = name;
	part.Parent = parent;
	return part;
}

/** 在 BasePart 上方產生 BillboardGui + 白字黑邊文字。 */
function makeSign(adornee: BasePart, text: string, width: number, height: number, offsetY: number, maxDistance: number) {
	const gui = new Instance("BillboardGui");
	gui.Adornee = adornee;
	gui.Size = UDim2.fromOffset(width, height);
	gui.StudsOffset = new Vector3(0, offsetY, 0);
	gui.MaxDistance = maxDistance;
	gui.AlwaysOnTop = false;

	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(1, 1);
	label.BackgroundTransparency = 1;
	label.Text = text;
	label.TextScaled = true;
	label.TextColor3 = Color3.fromRGB(255, 255, 255);
	label.TextStrokeColor3 = Color3.fromRGB(0, 0, 0);
	label.TextStrokeTransparency = 0;
	label.Parent = gui;

	gui.Parent = adornee;
}

function makePrompt(parent: Instance, name: string, actionText: string, objectText: string) {
	const prompt = new Instance("ProximityPrompt");
	prompt.Name = name;
	prompt.ActionText = actionText;
	prompt.ObjectText = objectText;
	prompt.MaxActivationDistance = 16;
	prompt.RequiresLineOfSight = false;
	prompt.HoldDuration = 0;
	prompt.Parent = parent;
}

/** 地面（頂面 Y=0）與廣場石板。 */
function buildGround(lobby: Folder) {
	makeBlock(
		lobby,
		// 頂面抬高 0.2，避免和場景預設 Baseplate（頂面 Y=0）重疊閃爍
		new CFrame(LOBBY_ORIGIN.add(new Vector3(0, -0.8, 0))),
		new Vector3(LOBBY_SIZE.X, 2, LOBBY_SIZE.Z),
		GROUND_COLOR,
		Enum.Material.Ground,
		"Ground",
	);

	const plaza = LOBBY_ANCHORS.Plaza.size;
	makeBlock(
		lobby,
		anchorCFrame("Plaza").mul(new CFrame(0, plaza.Y / 2, 0)),
		new Vector3(plaza.X, plaza.Y, plaza.Z),
		SLATE_COLOR,
		Enum.Material.Slate,
		"PlazaFloor",
	);
}

/** 四邊木柵，南邊（+Z）中央留 GATE_OPENING 寬的門口。 */
function buildPalisade(lobby: Folder) {
	const hx = LOBBY_SIZE.X / 2;
	const hz = LOBBY_SIZE.Z / 2;
	const gateHalf = GATE_OPENING / 2;
	const segLen = hx - gateHalf;
	const segCenter = (hx + gateHalf) / 2;
	const y = PALISADE_HEIGHT / 2;
	const t = PALISADE_THICKNESS;

	const walls: [string, Vector3, Vector3][] = [
		["Palisade_North", new Vector3(0, y, -hz), new Vector3(LOBBY_SIZE.X, PALISADE_HEIGHT, t)],
		["Palisade_West", new Vector3(-hx, y, 0), new Vector3(t, PALISADE_HEIGHT, LOBBY_SIZE.Z)],
		["Palisade_East", new Vector3(hx, y, 0), new Vector3(t, PALISADE_HEIGHT, LOBBY_SIZE.Z)],
		["Palisade_SouthW", new Vector3(-segCenter, y, hz), new Vector3(segLen, PALISADE_HEIGHT, t)],
		["Palisade_SouthE", new Vector3(segCenter, y, hz), new Vector3(segLen, PALISADE_HEIGHT, t)],
	];
	for (const [name, pos, size] of walls) {
		makeBlock(lobby, new CFrame(LOBBY_ORIGIN.add(pos)), size, WOOD_COLOR, Enum.Material.WoodPlanks, name);
	}
}

/** 灰盒子：依錨點種類組出粗略形狀。Spawn、Plaza 不建灰盒子。 */
function buildGreybox(greybox: Folder, name: LobbyAnchorName) {
	const anchor = LOBBY_ANCHORS[name];
	const s = anchor.size;
	const base = anchorCFrame(name);
	const folder = new Instance("Folder");
	folder.Name = name;
	folder.Parent = greybox;

	if (anchor.reserved === true) {
		// 預留：半透明平板 + 文字標示
		const slab = makeBlock(
			folder,
			base.mul(new CFrame(0, 0.25, 0)),
			new Vector3(s.X, 0.5, s.Z),
			RESERVED_COLOR,
			Enum.Material.SmoothPlastic,
			"Slab",
		);
		slab.Transparency = 0.6;
		makeSign(slab, "（預留）" + anchor.label, 180, 40, 4, 120);
	} else if (name === "Muster") {
		// 出征台：三層階梯平台
		const tierH = s.Y / 3;
		for (let i = 0; i < 3; i++) {
			makeBlock(
				folder,
				base.mul(new CFrame(0, i * tierH + tierH / 2, 0)),
				new Vector3(s.X - 6 * i, tierH, s.Z - 6 * i),
				GREYBOX_COLOR,
				Enum.Material.Concrete,
				"Tier" + tostring(i + 1),
			);
		}
	} else if (name === "LordTent" || name === "TentGreen" || name === "TentBlue" || name === "TentRed") {
		// 營帳：箱體 + 兩片斜板組成的屋頂（屋脊沿本地 X 軸）
		const boxH = s.Y * 0.6;
		const roofH = s.Y * 0.4;
		const d = s.Z / 2;
		const slopeLen = math.sqrt(roofH * roofH + d * d);
		const ang = math.atan(roofH / d);
		makeBlock(folder, base.mul(new CFrame(0, boxH / 2, 0)), new Vector3(s.X, boxH, s.Z), TENT_COLOR, Enum.Material.Fabric, "Body");
		makeBlock(
			folder,
			base.mul(new CFrame(0, boxH + roofH / 2, d / 2).mul(CFrame.Angles(ang, 0, 0))),
			new Vector3(s.X, 0.5, slopeLen),
			TENT_COLOR,
			Enum.Material.Fabric,
			"RoofA",
		);
		makeBlock(
			folder,
			base.mul(new CFrame(0, boxH + roofH / 2, -d / 2).mul(CFrame.Angles(-ang, 0, 0))),
			new Vector3(s.X, 0.5, slopeLen),
			TENT_COLOR,
			Enum.Material.Fabric,
			"RoofB",
		);
	} else if (name === "Gate") {
		// 營門：兩根柱子 + 橫樑（門口寬 GATE_OPENING）
		const pillarX = s.X / 2 - 2;
		makeBlock(folder, base.mul(new CFrame(-pillarX, s.Y / 2, 0)), new Vector3(4, s.Y, s.Z), GREYBOX_COLOR, Enum.Material.Concrete, "PillarW");
		makeBlock(folder, base.mul(new CFrame(pillarX, s.Y / 2, 0)), new Vector3(4, s.Y, s.Z), GREYBOX_COLOR, Enum.Material.Concrete, "PillarE");
		makeBlock(folder, base.mul(new CFrame(0, s.Y - 3, 0)), new Vector3(s.X, 6, s.Z), GREYBOX_COLOR, Enum.Material.Concrete, "Beam");
	} else if (name === "WatchtowerW" || name === "WatchtowerE") {
		// 箭塔：四支腳 + 頂部平台
		const legInset = s.X / 2 - 1;
		const legH = s.Y - 2;
		for (const [lx, lz] of [[-legInset, -legInset], [legInset, -legInset], [-legInset, legInset], [legInset, legInset]]) {
			makeBlock(folder, base.mul(new CFrame(lx, legH / 2, lz)), new Vector3(1, legH, 1), GREYBOX_COLOR, Enum.Material.Concrete, "Leg");
		}
		makeBlock(folder, base.mul(new CFrame(0, s.Y - 1, 0)), new Vector3(s.X, 2, s.Z), GREYBOX_COLOR, Enum.Material.Concrete, "Platform");
	} else {
		// 其他：單一方塊，佔地為 size
		makeBlock(folder, base.mul(new CFrame(0, s.Y / 2, 0)), s, GREYBOX_COLOR, Enum.Material.Concrete, "Block");
	}
}

/** 建立一個錨點 Part，並依需要加灰盒子、標示、互動提示與美術替換。 */
function buildAnchor(anchors: Folder, greybox: Folder, art: Folder, artSource: Instance | undefined, name: LobbyAnchorName) {
	const anchor = LOBBY_ANCHORS[name];
	const s = anchor.size;

	const part = new Instance("Part");
	part.Name = name;
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.Transparency = 1;
	part.Size = new Vector3(math.max(1, s.X), math.max(1, s.Y), math.max(1, s.Z));
	part.CFrame = anchorCFrame(name).add(new Vector3(0, part.Size.Y / 2, 0));
	part.SetAttribute("Label", anchor.label);
	part.SetAttribute("Reserved", anchor.reserved === true);
	part.Parent = anchors;

	if (name !== "Spawn" && name !== "Plaza") {
		buildGreybox(greybox, name);
	}

	if (name === "Muster" || name === "LordTent") {
		makeSign(part, anchor.label, 240, 60, part.Size.Y / 2 + 3, 150);
	}
	if (name === "Muster") {
		makePrompt(part, "MusterPrompt", "出征", anchor.label);
	} else if (name === "LordTent") {
		// 提示掛在入口前（錨點正面 -Z 方向）離地 3 格；掛在錨點中心會太高，站地上觸發不到
		const door = new Instance("Attachment");
		door.Name = "TentDoor";
		door.Position = new Vector3(0, -part.Size.Y / 2 + 3, -(part.Size.Z / 2 + 2));
		door.Parent = part;
		makePrompt(door, "TentPrompt", "進入營帳", anchor.label);
	}

	// 美術替換：LobbyArt 內同名物件取代灰盒子
	if (artSource !== undefined) {
		const src = artSource.FindFirstChild(name);
		if (src !== undefined && (src.IsA("Model") || src.IsA("BasePart"))) {
			const clone = src.Clone();
			clone.PivotTo(anchorCFrame(name));
			clone.Parent = art;
			const old = greybox.FindFirstChild(name);
			if (old !== undefined) old.Destroy();
		}
	}
}

function buildLobby() {
	const lobby = new Instance("Folder");
	lobby.Name = "Lobby";
	lobby.Parent = Workspace;

	buildGround(lobby);
	buildPalisade(lobby);

	const anchors = new Instance("Folder");
	anchors.Name = "Anchors";
	anchors.Parent = lobby;

	const greybox = new Instance("Folder");
	greybox.Name = "Greybox";
	greybox.Parent = lobby;

	const art = new Instance("Folder");
	art.Name = "Art";
	art.Parent = lobby;

	const artSource = ServerStorage.FindFirstChild("LobbyArt");
	for (const [key] of pairs(LOBBY_ANCHORS)) {
		buildAnchor(anchors, greybox, art, artSource, key as LobbyAnchorName);
	}
}

// 場景檔裡殘留的預設 Baseplate（頂面 Y=0）會和球場草地、主城地面重疊閃爍；程式沒用到它，開局移除
game.GetService("Workspace").FindFirstChild("Baseplate")?.Destroy();

if (isLobbyEnabled()) {
	buildLobby();
}
