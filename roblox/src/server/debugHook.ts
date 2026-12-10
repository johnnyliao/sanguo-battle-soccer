// Studio-only debug hook for testers. Does nothing unless RunService:IsStudio() is true. Workspace attributes:
//   DebugAct = "<charId>:attack" or "<charId>:special"  -> that player's basic attack or special is pressed for real
//   DebugFreezeAI = true  -> every AI player gets an empty input (humans keep their keys), and the match clock is kept full
//   DebugRun = "<charId>"  -> that player runs up and down the pitch (real movement input) until it is cleared
//   DebugTeams = "shu,wei"  -> the next quick match uses these two countries (read by startQuick)
// The sim itself decides the outcome; this hook only places the target, clears the actor's cooldown and presses the key.
import { attackDir, isInvincible, PUNCH_RANGE, type GameState, type InputFrame } from "shared/game/sim";
import type { Country } from "shared/net";

type SimPlayer = GameState["players"][number];
type Act = "attack" | "special" | "here" | "shot"; // here = special without moving him, shot = shoot at the goal from close range

const NO_INPUT: InputFrame = { moveX: 0, moveY: 0, dash: false, j: false, k: false, l: false };
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

/** A request taken from DebugAct: the release tick went out, the press (and setup) follows on the next tick. */
interface PendingAct {
	state: GameState;
	idx: number;
	kind: Act;
	/** Ticks left before the press (the actor has already been moved to midfield). */
	wait: number;
}

/** Ticks between the move to midfield and the press, so the client has caught up with the teleport. */
const SETTLE_TICKS = 40;

let pending: PendingAct | undefined;
let runDir: -1 | 1 = 1;

/** DebugTeams: "shu,wei" -> [home, away] for the next quick match, or undefined. Studio only. */
export function debugTeams(): [Country, Country] | undefined {
	if (!RunService.IsStudio()) return undefined;
	const raw = Workspace.GetAttribute("DebugTeams");
	if (!typeIs(raw, "string")) return undefined;
	const parts = raw.split(",");
	if (parts.size() !== 2) return undefined;
	const a = parts[0];
	const b = parts[1];
	if (!isCountry(a) || !isCountry(b) || a === b) return undefined;
	return [a, b];
}

function isCountry(v: string): v is Country {
	return v === "shu" || v === "wei" || v === "wu";
}

/** Reads and clears DebugAct when the match is in play. Returns undefined when there is nothing to do. */
function takeRequest(s: GameState): { idx: number; kind: Act } | undefined {
	const raw = Workspace.GetAttribute("DebugAct");
	if (!typeIs(raw, "string") || raw === "") return undefined;
	if (s.match.phase !== "play") return undefined;
	Workspace.SetAttribute("DebugAct", "");
	const parts = raw.split(":");
	const charId = parts[0];
	const kind = parts[1];
	if (kind !== "attack" && kind !== "special" && kind !== "here" && kind !== "shot") {
		print(`[debug] DebugAct bad format: ${raw}`);
		return undefined;
	}
	const p = s.players.find((q) => q.charId === charId);
	if (p === undefined) {
		print(`[debug] DebugAct no player with charId ${charId}`);
		return undefined;
	}
	return { idx: p.idx, kind };
}

/** Places the nearest standing, non-invincible, non-keeper opponent in front of the actor, and resets the actor. */
function setupAct(s: GameState, actor: SimPlayer, kind: Act): void {
	if (actor.facingX === 0 && actor.facingY === 0) {
		actor.facingX = attackDir(s, actor.team);
		actor.facingY = 0;
	}
	actor.specialCooldown = 0;
	actor.stamina = actor.maxStamina;
	actor.action = "normal";
	actor.actionTimer = 0;
	actor.silenceTicks = 0;
	actor.specialBuffer = 0;

	if (kind === "here") return;
	if (kind === "shot") {
		s.ball.ownerIdx = actor.idx;
		s.ball.special = undefined;
		return;
	}

	// A basic attack by a ball holder would be a shot, so the ball is knocked loose behind him first.
	const b = s.ball;
	if (kind === "attack" && b.ownerIdx === actor.idx) {
		b.ownerIdx = -1;
		b.lastTouchIdx = actor.idx;
		b.x = actor.x - actor.facingX * (actor.radius + 14);
		b.y = actor.y - actor.facingY * (actor.radius + 14);
		b.z = 0;
		b.vx = 0;
		b.vy = 0;
		b.vz = 0;
		b.special = undefined;
		b.tiger = undefined;
		b.passerIdx = undefined;
	}

	let target: SimPlayer | undefined;
	let bestD = 1e9;
	for (const v of s.players) {
		if (v.team === actor.team || v.role === "GK") continue;
		if (v.action === "down" || isInvincible(v)) continue;
		const dx = v.x - actor.x;
		const dy = v.y - actor.y;
		const d = math.sqrt(dx * dx + dy * dy);
		if (d < bestD) {
			bestD = d;
			target = v;
		}
	}
	if (target === undefined) {
		print("[debug] DebugAct: no opponent to place in front; the press goes ahead anyway");
		return;
	}
	// The centre of the punch strike circle, which sits well inside the hit radius.
	const reach = kind === "attack" ? actor.radius + PUNCH_RANGE : 90;
	target.x = math.max(0, math.min(s.field.w, actor.x + actor.facingX * reach));
	target.y = math.max(0, math.min(s.field.d, actor.y + actor.facingY * reach));
	target.z = actor.z;
	target.vx = 0;
	target.vy = 0;
	target.vz = 0;
	target.stamina = target.maxStamina;
	target.action = "normal";
	target.actionTimer = 0;
}

/**
 * Runs once per tick, right before the sim step and after the human inputs are set. Edits inputs (and the state for the
 * setup) in place. Does nothing outside Studio.
 */
export function applyDebugHook(s: GameState, inputs: InputFrame[], humanIdxs: number[]): void {
	if (!RunService.IsStudio()) return;

	let actor = -1;
	let press: Act | undefined;
	if (pending !== undefined && pending.state === s) {
		// Released until the actor has settled, then the key is pressed.
		actor = pending.idx;
		pending.wait -= 1;
		if (pending.wait <= 0) {
			press = pending.kind;
			pending = undefined;
			setupAct(s, s.players[actor], press);
		}
	} else {
		pending = undefined;
		const req = takeRequest(s);
		if (req !== undefined) {
			// First tick: a full release, so the sim sees a fresh press on the next tick.
			actor = req.idx;
			pending = { state: s, idx: actor, kind: req.kind, wait: SETTLE_TICKS };
			// Midfield: in his own box a keeper's J is a dive, not a punch. Sun Quan's ship is tied to his goal, so he stays.
			const p = s.players[actor];
			if (req.kind === "shot") {
				p.x = attackDir(s, p.team) > 0 ? s.field.w - 200 : 200;
				p.y = s.field.d / 2;
				p.vx = 0;
				p.vy = 0;
			} else if (req.kind !== "here" && !(p.charId === "sunquan" && req.kind === "special")) {
				p.x = s.field.w / 2;
				p.y = s.field.d / 2;
				p.vx = 0;
				p.vy = 0;
				// Clear midfield, so nobody bumps the actor or is hit at point-blank range by accident.
				for (const q of s.players) {
					if (q.idx === p.idx) continue;
					if (math.abs(q.x - p.x) < 150 && math.abs(q.y - p.y) < 60) q.x = p.x + (q.x < p.x ? -1 : 1) * (170 + q.idx * 12);
				}
			}
			p.facingX = attackDir(s, p.team);
			p.facingY = 0;
		}
	}

	if (Workspace.GetAttribute("DebugFreezeAI") === true) {
		for (let i = 0; i < inputs.size(); i++) {
			if (i !== actor && !humanIdxs.includes(i)) inputs[i] = { ...NO_INPUT };
		}
		if (s.match.phase !== "fulltime") s.match.clockTicks = s.match.halfTicks;
	}

	const runner = Workspace.GetAttribute("DebugRun");
	if (actor < 0 && typeIs(runner, "string") && s.match.phase === "play") {
		const p = s.players.find((q) => q.charId === runner);
		if (p !== undefined) {
			if (p.x > s.field.w * 0.7) runDir = -1;
			if (p.x < s.field.w * 0.3) runDir = 1;
			inputs[p.idx] = { ...NO_INPUT, moveX: runDir };
		}
	}

	if (actor >= 0) {
		inputs[actor] =
			press === undefined ? { ...NO_INPUT } : { ...NO_INPUT, j: press === "attack" || press === "shot", l: press === "special" || press === "here" };
	}
}
