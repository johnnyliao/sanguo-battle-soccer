// 組隊服務（伺服器）：擁有唯一的 PartyState。客戶端指令先驗證再交給 sim/party.ts 處理，之後推送隊伍畫面資料。
// 客戶端不可信：格式錯誤、目標不存在、超過頻率的指令一律忽略（只有操作失敗才會回傳提示）。
import {
	accept,
	decline,
	expireInvites,
	invite,
	kick,
	leave,
	newPartyState,
	partyOf,
	type Party,
	type PartyErr,
	type PartyResult,
	type PartyState,
} from "shared/game/sim/party";
import { LORD_CLASS_INFO } from "shared/game/data";
import { getPartyRemotes, type PartyCommandMsg, type PartyInviteView, type PartyMemberView, type PartyOp, type PartyUpdateMsg } from "shared/partyNet";
import { getProfile } from "./profile";

const Players = game.GetService("Players");

/** 每位玩家每 RATE_WINDOW 秒最多 RATE_MAX 則指令。 */
const RATE_WINDOW = 2;
const RATE_MAX = 8;
/** 過期邀請檢查的間隔（秒）。 */
const HEARTBEAT_SEC = 1;

const PARTY_ERR_TEXT: Record<PartyErr, string> = {
	self: "不能邀請自己",
	busy: "對方已在其他隊伍",
	not_leader: "只有隊長能邀請",
	full: "隊伍已滿（最多 5 人）",
	no_invite: "邀請已失效",
	expired: "邀請已過期",
	not_member: "對方不在你的隊伍",
	not_in_party: "你不在隊伍中",
};

const remotes = getPartyRemotes();
const state: PartyState = newPartyState();
const changedCallbacks: ((userIds: number[]) => void)[] = [];
const rate = new Map<Player, { start: number; count: number }>();
let initialized = false;

/** 註冊隊伍變動的回呼（參數為受影響的 UserId 列表）。 */
export function onPartyChanged(cb: (userIds: number[]) => void): void {
	changedCallbacks.push(cb);
}

/** userId 所在隊伍的成員 UserId；單人時回傳 [userId]。 */
export function getPartyMembers(userId: number): number[] {
	const p = partyOf(state, userId);
	return p !== undefined ? [...p.members] : [userId];
}

/** userId 所在隊伍的隊長 UserId；不在隊伍時回傳 userId 本身。 */
export function getPartyLeader(userId: number): number {
	const p = partyOf(state, userId);
	return p !== undefined ? p.leader : userId;
}

function isOp(v: unknown): v is PartyOp {
	return v === "invite" || v === "accept" || v === "decline" || v === "leave" || v === "kick";
}

/** 驗證客戶端送來的原始資料；格式不對回傳 undefined。 */
function parseCommand(raw: unknown, sender: Player): PartyCommandMsg | undefined {
	if (!typeIs(raw, "table")) return undefined;
	const r = raw as { op?: unknown; target?: unknown };
	if (!isOp(r.op)) return undefined;
	const op = r.op;
	if (op === "leave") return { op };
	const t = r.target;
	if (!typeIs(t, "number") || t !== math.floor(t)) return undefined;
	if (t === sender.UserId) return undefined;
	if (Players.GetPlayerByUserId(t) === undefined) return undefined;
	return { op, target: t };
}

/** 每位玩家的指令頻率限制（固定視窗）。超過的指令直接丟掉。 */
function allowCommand(player: Player): boolean {
	const now = os.clock();
	let w = rate.get(player);
	if (w === undefined || now - w.start >= RATE_WINDOW) {
		w = { start: now, count: 0 };
		rate.set(player, w);
	}
	if (w.count >= RATE_MAX) return false;
	w.count += 1;
	return true;
}

function nameOf(uid: number): string {
	const p: Player | undefined = Players.GetPlayerByUserId(uid);
	return p !== undefined ? p.Name : "?";
}

/** 與這些玩家有關的所有人：本人、其隊伍成員、其邀請的另一端。 */
function affectedOf(uids: number[]): number[] {
	const out: number[] = [];
	const add = (uid: number) => {
		if (!out.includes(uid)) out.push(uid);
	};
	for (const uid of uids) {
		add(uid);
		const p = partyOf(state, uid);
		if (p !== undefined) {
			for (const m of p.members) add(m);
		}
		for (const inv of state.invites) {
			if (inv.from === uid || inv.to === uid) {
				add(inv.from);
				add(inv.to);
			}
		}
	}
	return out;
}

function mergeInto(a: number[], b: number[]): number[] {
	const out = [...a];
	for (const x of b) {
		if (!out.includes(x)) out.push(x);
	}
	return out;
}

function buildMembers(p: Party): PartyMemberView[] {
	const out: PartyMemberView[] = [];
	for (const uid of p.members) {
		const player: Player | undefined = Players.GetPlayerByUserId(uid);
		const profile = player !== undefined ? getProfile(player) : undefined;
		const cls = profile?.lordClass;
		out.push({
			userId: uid,
			name: player !== undefined ? player.Name : "?",
			level: profile?.lordLevel ?? 1,
			className: cls !== undefined ? LORD_CLASS_INFO[cls].name : undefined,
			isLeader: p.leader === uid,
		});
	}
	return out;
}

/** 組出某位玩家看到的畫面資料。單人隊伍視為不在隊伍中（members 為空）。 */
function buildUpdate(uid: number, now: number): PartyUpdateMsg {
	const p = partyOf(state, uid);
	const members = p !== undefined && p.members.size() >= 2 ? buildMembers(p) : [];
	const invites: PartyInviteView[] = [];
	for (const inv of state.invites) {
		if (inv.to === uid) {
			invites.push({ from: inv.from, fromName: nameOf(inv.from), expiresIn: math.max(0, inv.expires - now) });
		}
	}
	return { members, invites };
}

/** 只送畫面資料給一位玩家（不觸發回呼）。 */
function sendUpdate(uid: number): void {
	const player: Player | undefined = Players.GetPlayerByUserId(uid);
	if (player === undefined) return;
	remotes.PartyUpdate.FireClient(player, buildUpdate(uid, os.clock()));
}

/** 推送畫面資料給受影響的玩家，並通知回呼。 */
function pushUpdates(uids: number[]): void {
	for (const uid of uids) sendUpdate(uid);
	for (const cb of changedCallbacks) cb(uids);
}

function runCommand(player: Player, cmd: PartyCommandMsg): void {
	const uid = player.UserId;
	const t = cmd.target ?? 0;
	const now = os.clock();
	const ids: number[] = cmd.target !== undefined ? [uid, t] : [uid];
	const before = affectedOf(ids);

	let res: PartyResult;
	if (cmd.op === "invite") res = invite(state, uid, t, now);
	else if (cmd.op === "accept") res = accept(state, uid, t, now);
	else if (cmd.op === "decline") res = decline(state, uid, t);
	else if (cmd.op === "leave") res = leave(state, uid);
	else res = kick(state, uid, t);

	if (!res.ok) {
		remotes.PartyNotice.FireClient(player, PARTY_ERR_TEXT[res.err]);
		return;
	}
	if (cmd.op === "invite") {
		const target: Player | undefined = Players.GetPlayerByUserId(t);
		if (target !== undefined) {
			remotes.PartyNotice.FireClient(target, player.Name + " 邀請你組隊");
		}
	}
	pushUpdates(mergeInto(before, affectedOf(ids)));
}

function onPartyCommand(player: Player, raw: unknown): void {
	if (!allowCommand(player)) return;
	const cmd = parseCommand(raw, player);
	if (cmd === undefined) return;
	runCommand(player, cmd);
}

/** 每秒清除過期邀請；只有真的有邀請過期時才推送畫面資料。 */
function heartbeat(): void {
	const now = os.clock();
	const expiredUsers: number[] = [];
	for (const inv of state.invites) {
		if (inv.expires <= now) {
			expiredUsers.push(inv.from);
			expiredUsers.push(inv.to);
		}
	}
	if (expiredUsers.size() === 0) {
		expireInvites(state, now);
		return;
	}
	const before = affectedOf(expiredUsers);
	expireInvites(state, now);
	pushUpdates(mergeInto(before, affectedOf(expiredUsers)));
}

function onPlayerRemoving(player: Player): void {
	const uid = player.UserId;
	const before = affectedOf([uid]);
	leave(state, uid);
	state.invites = state.invites.filter((inv) => inv.to !== uid && inv.from !== uid);
	rate.delete(player);
	pushUpdates(before.filter((x) => x !== uid));
}

/** 伺服器啟動時呼叫一次（只在大廳功能開啟時）。 */
export function initPartyService(): void {
	if (initialized) return;
	initialized = true;

	remotes.PartyCommand.OnServerEvent.Connect((player, raw) => {
		onPartyCommand(player as Player, raw);
	});
	Players.PlayerAdded.Connect((player) => {
		sendUpdate(player.UserId);
	});
	Players.PlayerRemoving.Connect((player) => {
		onPlayerRemoving(player);
	});
	for (const p of Players.GetPlayers()) {
		sendUpdate(p.UserId);
	}

	task.spawn(() => {
		while (true) {
			task.wait(HEARTBEAT_SEC);
			heartbeat();
		}
	});
}
