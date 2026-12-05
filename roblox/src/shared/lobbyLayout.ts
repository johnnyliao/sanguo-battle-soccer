// 大廳地圖配置（純資料，伺服器與客戶端共用）。
// 所有 offset 都相對於 LOBBY_ORIGIN；offset.Y 為地面高度（0）。
// yaw 0 = 正面朝 -Z（朝北）；yaw 90 = 正面朝 +X；yaw -90 = 正面朝 -X。
// 錨點名稱是美術替換的對應鍵（ServerStorage.LobbyArt 內同名物件），改名要同步。

export const LOBBY_ORIGIN = new Vector3(0, 0, -600);

/** 地面範圍（相對 LOBBY_ORIGIN）：X -110..110、Z -120..120。Y 不使用。 */
export const LOBBY_SIZE = new Vector3(220, 0, 240);

export type LobbyAnchorName =
	| "Spawn"
	| "Gate"
	| "Plaza"
	| "Muster"
	| "LordTent"
	| "HallOfFame"
	| "Arena"
	| "Leaderboard"
	| "PvpQueue"
	| "TentGreen"
	| "TentBlue"
	| "TentRed"
	| "Drum"
	| "WeaponRack"
	| "Supplies"
	| "WatchtowerW"
	| "WatchtowerE";

export const LOBBY_ANCHORS: Record<
	LobbyAnchorName,
	{ offset: Vector3; size: Vector3; yawDeg: number; label: string; reserved?: boolean }
> = {
	Spawn: { offset: new Vector3(0, 0, 70), size: new Vector3(8, 1, 8), yawDeg: 0, label: "出生點" },
	Gate: { offset: new Vector3(0, 0, 50), size: new Vector3(40, 30, 8), yawDeg: 0, label: "營門" },
	Plaza: { offset: new Vector3(0, 0, 0), size: new Vector3(80, 0.4, 80), yawDeg: 0, label: "廣場" },
	Muster: { offset: new Vector3(0, 0, 0), size: new Vector3(28, 4, 28), yawDeg: 0, label: "出征台" },
	LordTent: { offset: new Vector3(-65, 0, -10), size: new Vector3(34, 22, 26), yawDeg: 90, label: "主公營帳" },
	HallOfFame: { offset: new Vector3(65, 0, -10), size: new Vector3(34, 22, 26), yawDeg: -90, label: "名將殿", reserved: true },
	Arena: { offset: new Vector3(-65, 0, -75), size: new Vector3(30, 3, 30), yawDeg: 0, label: "擂台", reserved: true },
	Leaderboard: { offset: new Vector3(65, 0, -75), size: new Vector3(20, 14, 4), yawDeg: 0, label: "排行榜", reserved: true },
	PvpQueue: { offset: new Vector3(65, 0, 45), size: new Vector3(20, 2, 20), yawDeg: 0, label: "對戰排隊台", reserved: true },
	TentGreen: { offset: new Vector3(-26, 0, -32), size: new Vector3(18, 12, 16), yawDeg: 180, label: "營帳" },
	TentBlue: { offset: new Vector3(0, 0, -32), size: new Vector3(18, 12, 16), yawDeg: 180, label: "營帳" },
	TentRed: { offset: new Vector3(26, 0, -32), size: new Vector3(18, 12, 16), yawDeg: 180, label: "營帳" },
	Drum: { offset: new Vector3(20, 0, -8), size: new Vector3(8, 10, 8), yawDeg: 0, label: "戰鼓" },
	WeaponRack: { offset: new Vector3(-22, 0, 14), size: new Vector3(10, 8, 3), yawDeg: 0, label: "兵器架" },
	Supplies: { offset: new Vector3(32, 0, 20), size: new Vector3(12, 7, 10), yawDeg: 0, label: "糧草" },
	WatchtowerW: { offset: new Vector3(-100, 0, 105), size: new Vector3(10, 30, 10), yawDeg: 0, label: "箭塔" },
	WatchtowerE: { offset: new Vector3(100, 0, 105), size: new Vector3(10, 30, 10), yawDeg: 0, label: "箭塔" },
};

/**
 * 錨點的世界 CFrame（底面中心，位於地面 Y=0）。
 * 旋轉用 -yaw 才能讓 yaw 90 的正面朝 +X（與上方註解一致）。
 */
export function anchorCFrame(name: LobbyAnchorName): CFrame {
	const anchor = LOBBY_ANCHORS[name];
	const pos = LOBBY_ORIGIN.add(anchor.offset);
	return new CFrame(pos).mul(CFrame.Angles(0, -math.rad(anchor.yawDeg), 0));
}
