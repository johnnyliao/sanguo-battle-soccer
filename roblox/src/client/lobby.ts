// 大廳（客戶端）：主城裡走路、靠近出征台／主公營帳用 ProximityPrompt 開啟原本的選單頁。
// 比賽中（玩家屬性 InMatch = true）關掉 Roblox 預設角色控制並忽略提示；回大廳再開。鏡頭見 camera.ts。
import { isLobbyEnabled } from "shared/placeRole";
import { setDefaultControlsEnabled } from "./input";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

/** 等大廳地圖複製到客戶端的秒數。 */
const LOBBY_WAIT = 60;

export interface LobbyActions {
	showMainMenu: () => void;
	showCamp: () => void;
}

function inMatch(): boolean {
	return Players.LocalPlayer.GetAttribute("InMatch") === true;
}

/** 啟動大廳：只在大廳功能開啟時有作用。 */
export function startLobby(actions: LobbyActions): void {
	if (!isLobbyEnabled()) return;
	const player = Players.LocalPlayer;

	// 預設控制隨 InMatch 開關。
	const syncControls = (): void => {
		setDefaultControlsEnabled(!inMatch());
	};
	syncControls();
	player.GetAttributeChangedSignal("InMatch").Connect(syncControls);

	task.spawn(() => {
		const lobby = Workspace.WaitForChild("Lobby", LOBBY_WAIT);
		const anchors = lobby === undefined ? undefined : lobby.WaitForChild("Anchors", LOBBY_WAIT);
		if (anchors === undefined) {
			warn("[lobby] Workspace.Lobby.Anchors not found, no prompts");
			return;
		}
		const bind = (anchorName: string, holder: string | undefined, promptName: string, onTriggered: () => void): void => {
			const anchor = anchors.WaitForChild(anchorName, LOBBY_WAIT);
			// 營帳提示掛在入口 Attachment（holder）底下
			const parent = anchor === undefined || holder === undefined ? anchor : anchor.WaitForChild(holder, LOBBY_WAIT);
			const prompt = parent === undefined ? undefined : parent.WaitForChild(promptName, LOBBY_WAIT);
			if (prompt === undefined || !prompt.IsA("ProximityPrompt")) {
				warn(`[lobby] prompt ${anchorName}.${promptName} not found`);
				return;
			}
			prompt.Triggered.Connect((who) => {
				if (who !== player || inMatch()) return;
				onTriggered();
			});
		};
		bind("Muster", undefined, "MusterPrompt", actions.showMainMenu);
		bind("LordTent", "TentDoor", "TentPrompt", actions.showCamp);
	});
}
