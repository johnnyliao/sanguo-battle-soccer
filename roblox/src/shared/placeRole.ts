// 場景角色（place role）：同一個 codebase 會發佈成「大廳場景」與「比賽場景」兩個 place（同一個 universe）。
// 這個模組判斷目前跑的是哪一種：lobby（大廳）、match（比賽）、local（Studio 或未登錄的 place，大廳與比賽都在同一台伺服器）。
// 伺服器與客戶端共用。

const RunService = game.GetService("RunService");

export type PlaceRole = "lobby" | "match" | "local";

/** 發佈後把大廳 place 的 PlaceId 填進來。 */
export const LOBBY_PLACE_IDS: number[] = [];

/** 發佈後把比賽 place 的 PlaceId 填進來。 */
export const MATCH_PLACE_IDS: number[] = [];

let cachedRole: PlaceRole | undefined;

/** 目前 place 的角色（第一次呼叫後會快取）。Studio 一律是 "local"。 */
export function getPlaceRole(): PlaceRole {
	if (cachedRole !== undefined) return cachedRole;
	let role: PlaceRole = "local";
	if (RunService.IsStudio()) {
		role = "local";
	} else if (LOBBY_PLACE_IDS.includes(game.PlaceId)) {
		role = "lobby";
	} else if (MATCH_PLACE_IDS.includes(game.PlaceId)) {
		role = "match";
	}
	cachedRole = role;
	return role;
}

/** 大廳功能是否開啟：大廳 place 或 local 模式（local 時大廳與比賽在同一台伺服器）。 */
export function isLobbyEnabled(): boolean {
	const role = getPlaceRole();
	return role === "lobby" || role === "local";
}
