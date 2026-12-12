// Server match sessions. Each player has at most one MatchInstance (quick match or story stage) that only that player
// sees. Routes Command/Input, steps every instance from Heartbeat, and pays story rewards to the profile.
import { COUNTRY_INFO, getTeam, SIZE_PARAMS } from "shared/game/data";
import { createInitialState, defaultFieldFor, type GameState, type MatchSetup } from "shared/game/sim";
import { getRemotes, type Country, type Setup, type SetupPlayer, type StoryResult } from "shared/net";
import { getPartyRemotes } from "shared/partyNet";
import { buildEnemyTeam, buildPartyTeam, lordDef, type PartyLord } from "shared/teamBuilder";
import {
	clearedKey,
	getStages,
	isStarterFor,
	isUnlocked,
	LAST_STAGE_ID,
	RIVAL,
	TUTORIAL_HALF_SECONDS,
	TUTORIAL_STAGE_ID,
	type StageDef,
} from "shared/story";
import { parseLordWeapon, type Profile } from "shared/profileTypes";
import { LORD_MAX_LEVEL, rankFor, xpToNext } from "shared/rank";
import { cosmeticDef, isCosmeticUnlocked, isSlot, resolveLook, type Slot } from "shared/cosmetics";
import {
	chooseClassGear,
	classPool,
	effectiveSpecial,
	effectiveWeapon,
	isEquippableSpecial,
	isEquippableWeapon,
	lordSpecialName,
	parseLordClass,
	specialIconKey,
} from "shared/loadout";
import {
	allPieces,
	GEAR_PIECE_SLOTS,
	gearById,
	parseGearId,
	parseGearPieceSlot,
	type GearPieces,
} from "shared/equipment";
import { loadProfile, updateProfile } from "./profile";
import { isCreator } from "shared/creator";
import { debugTeams } from "./debugHook";
import { applyMatchProgress, OUTFIT_GEAR, parseOutfitId, type OutfitId } from "shared/outfits";
import { MatchInstance, type MatchHuman } from "./matchInstance";
import { getPartyLeader, getPartyMembers } from "./partyService";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");

const COUNTRIES: Country[] = ["shu", "wei", "wu"];
/** Idx of the human-controlled player in the quick match (home FW). */
const HUMAN_IDX = 4;
/** Story rewards. */
const WIN_XP = 100;
const WIN_COINS = 50;
const LOSE_XP = 30;
const LOSE_COINS = 10;

const remotes = getRemotes();
Players.CharacterAutoLoads = false;

/** Owned in the save (earned or bought), or the creator (who is never granted paid outfits into the save). */
function ownsOutfit(player: Player, outfit: OutfitId): boolean {
	return isCreator(player) || loadProfile(player).outfits.owned.includes(outfit);
}

/** Ownership gate for the outfits (套裝). Studio may wear any outfit for testing. */
function canWearOutfit(player: Player, outfit: OutfitId): boolean {
	return RunService.IsStudio() || ownsOutfit(player, outfit);
}

/** Studio may wear every gear item; a live game needs ownership. */
function canWearGear(player: Player, id: string): boolean {
	return RunService.IsStudio() || loadProfile(player).gear.owned.includes(id);
}

/** The gear pieces the player wears: the saved ones that exist and that he may wear. undefined when none. */
function wornPieces(player: Player): GearPieces | undefined {
	const saved = loadProfile(player).gear.pieces ?? {};
	const out: GearPieces = {};
	let any = false;
	for (const slot of GEAR_PIECE_SLOTS) {
		const id = saved[slot];
		if (id !== undefined && gearById(id) !== undefined && canWearGear(player, id)) {
			out[slot] = id;
			any = true;
		}
	}
	return any ? out : undefined;
}

/** Puts the gear pieces on the player's lord (a general never wears gear). Weapon, stats and type are not changed. */
function applyGearPieces(setup: Setup, humanIdx: number, state: GameState, pieces: GearPieces): void {
	const lord = state.players.find((sp) => sp.idx === humanIdx);
	const human = setup.players.find((sp) => sp.idx === humanIdx);
	if (lord?.weapon === undefined || human === undefined) return;
	human.gearPieces = pieces;
}

/**
 * The outfit the lord wears in a match: the session attribute "Outfit" (set by SetOutfit), else the saved wear, else
 * (Studio only) Workspace.DebugOutfit. Applied only when the player may wear it.
 */
function applyOutfit(setup: Setup, player: Player, humanIdx: number, state: GameState): void {
	let value = parseOutfitId(player.GetAttribute("Outfit"));
	if (value === undefined) value = loadProfile(player).outfits.wear;
	if (value === undefined || !canWearOutfit(player, value)) {
		const pieces = wornPieces(player);
		if (pieces !== undefined) {
			applyGearPieces(setup, humanIdx, state, pieces);
			return;
		}
	}
	if (value === undefined && RunService.IsStudio()) {
		value = parseOutfitId(game.GetService("Workspace").GetAttribute("DebugOutfit"));
	}
	if (value === undefined || !canWearOutfit(player, value)) return;
	const human = setup.players.find((sp) => sp.idx === humanIdx);
	if (human !== undefined) human.outfit = value;
	// The outfit's weapon decides the lord's normal attack and special. Only a lord carries a weapon; a general in a quick
	// match keeps his own.
	const lord = state.players.find((sp) => sp.idx === humanIdx);
	if (lord?.weapon === undefined) return;
	const gear = OUTFIT_GEAR[value];
	lord.weapon = gear.weapon;
	lord.specialMode = gear.special;
	lord.specialKind = "straight";
	lord.specialName = lordSpecialName(gear.special) ?? gear.special;
	lord.specialNoBall = true;
	lord.specialBumpPct = undefined;
	if (human !== undefined) {
		human.weapon = lord.weapon;
		human.specialName = lord.specialName;
		human.specialMode = lord.specialMode;
		human.specialIcon = specialIconKey(lord.charId, lord.specialMode);
	}
}

/** "none" takes everything off; an outfit id or a gear id puts it on (one at a time). A gear id wears that item on every
 *  gear slot (saved as gear.pieces). Owned outfits are saved as worn. */
remotes.SetOutfit.OnServerEvent.Connect((player, raw) => {
	if (raw === "none") {
		player.SetAttribute("Outfit", undefined);
		updateProfile(player, (p) => {
			p.outfits.wear = undefined;
			p.gear.pieces = {};
		});
		return;
	}
	const gearId = parseGearId(raw);
	if (gearId !== undefined) {
		if (!canWearGear(player, gearId)) return;
		player.SetAttribute("Outfit", undefined);
		updateProfile(player, (p) => {
			p.outfits.wear = undefined;
			p.gear.pieces = allPieces(gearId);
		});
		return;
	}
	const id = parseOutfitId(raw);
	if (id === undefined || !canWearOutfit(player, id)) return;
	player.SetAttribute("Outfit", id);
	updateProfile(player, (p) => {
		p.gear.pieces = {};
	});
	if (ownsOutfit(player, id)) {
		updateProfile(player, (p) => {
			p.outfits.wear = id;
		});
	}
});

/** The one running match per player. */
const sessions = new Map<Player, MatchInstance>();
/** Story matches that have not reached fulltime yet (the lord's class and loadout cannot change while one runs). */
const runningStories = new Set<MatchInstance>();

function parseCountry(v: unknown): Country | undefined {
	if (v === "shu" || v === "wei" || v === "wu") return v;
	return undefined;
}

function pickAway(home: Country): Country {
	const others = COUNTRIES.filter((c) => c !== home);
	return others[math.random(0, others.size() - 1)];
}

function newSeed(): number {
	return (os.time() + math.random(1, 1000000000)) % 2147483647;
}

function buildSetup(
	state: GameState,
	home: Country,
	away: Country,
	humanIdx: number,
	mode: "quick" | "story",
	stageId: number | undefined,
	awayLabel: string,
): Setup {
	const players = state.players.map(
		(p): SetupPlayer => ({
			idx: p.idx,
			charId: p.charId,
			name: p.name,
			team: p.team,
			role: p.role,
			size: p.size,
			radius: p.radius,
			weapon: p.weapon,
			specialName: p.specialName,
			specialIcon: specialIconKey(p.charId, p.specialMode),
			specialMode: p.specialMode,
		}),
	);
	return {
		home,
		away,
		humanIdx,
		halfTicks: state.match.halfTicks,
		players,
		teamSize: state.teamSize,
		field: { w: state.field.w, d: state.field.d, goalHalfW: state.field.goalHalfW },
		mode,
		stageId,
		awayLabel,
	};
}

/**
 * Takes the player out of his session (does not touch InMatch). A match shared with other humans (party) goes on without
 * him: his lord becomes AI. A match that would have no human left is destroyed.
 */
function detachSession(player: Player): void {
	const inst = sessions.get(player);
	if (inst === undefined) return;
	sessions.delete(player);
	if (inst.humanPlayers().size() > 1) {
		inst.removeHuman(player);
	} else {
		inst.destroy();
		runningStories.delete(inst);
	}
}

/** Replaces the player's running match (if any) with inst. A match shared with other humans is only left, not destroyed. */
function replaceSession(player: Player, inst: MatchInstance): void {
	if (sessions.get(player) !== inst) detachSession(player);
	sessions.set(player, inst);
	// 玩家屬性 InMatch：大廳（lobbyPlayers.server.ts）據此凍結角色，客戶端據此切換鏡頭與提示。
	player.SetAttribute("InMatch", true);
}

/** 玩家回大廳：結束他的比賽（組隊比賽則只讓他的主公改由 AI 接手）並清掉 InMatch。 */
function leaveMatch(player: Player): void {
	detachSession(player);
	player.SetAttribute("InMatch", undefined);
}

/** Refusal message to one player through the party notice remote (created lazily: only parties need it). */
function partyNotice(player: Player, msg: string): void {
	getPartyRemotes().PartyNotice.FireClient(player, msg);
}

function startQuick(player: Player, homeIn: Country): void {
	// Studio debug: DebugTeams = "shu,wei" picks both countries (see debugHook.ts).
	const dbgTeams = debugTeams();
	const home = dbgTeams !== undefined ? dbgTeams[0] : homeIn;
	const away = dbgTeams !== undefined ? dbgTeams[1] : pickAway(home);
	const seed = newSeed();
	const state = createInitialState({ seed, teams: [getTeam(home), getTeam(away)] }, SIZE_PARAMS);
	const setup = buildSetup(state, home, away, HUMAN_IDX, "quick", undefined, COUNTRY_INFO[away].name);
	applyOutfit(setup, player, HUMAN_IDX, state);
	replaceSession(player, new MatchInstance([{ player, idx: HUMAN_IDX, setup }], state, seed));
}

function isRivalStage(stage: StageDef): boolean {
	return stage.enemy.size() === 1 && stage.enemy[0].kind === "rivalTeam";
}

/**
 * The players of a story start, leader first: [player] when solo, the whole party when the leader starts it. Returns
 * undefined (after telling the sender) when a party may not start. Members must be in this server and out of a match
 * (the leader himself may still be on a result screen, like a solo player starting the next stage).
 */
function storyRoster(player: Player): Player[] | undefined {
	const ids = getPartyMembers(player.UserId);
	if (ids.size() <= 1) return [player];
	if (getPartyLeader(player.UserId) !== player.UserId) {
		partyNotice(player, "只有隊長能選關");
		return undefined;
	}
	const roster: Player[] = [player];
	for (const uid of ids) {
		if (uid === player.UserId) continue;
		const member: Player | undefined = Players.GetPlayerByUserId(uid);
		if (member === undefined) {
			partyNotice(player, "有隊員不在這個伺服器");
			return undefined;
		}
		// 已打完（fulltime）的比賽不算「還在比賽中」，全隊才能直接按下一關
		const cur = sessions.get(member);
		if (member.GetAttribute("InMatch") === true && !(cur !== undefined && cur.state.match.phase === "fulltime")) {
			partyNotice(player, "有隊員還在比賽中");
			return undefined;
		}
		roster.push(member);
	}
	return roster;
}

function startStory(player: Player, raw: unknown): void {
	if (!typeIs(raw, "number")) return;
	const stageId = math.floor(raw);
	const profile = loadProfile(player);
	const country = profile.country;
	const starter = profile.starter;
	const lordClass = profile.lordClass;
	if (country === undefined || starter === undefined || lordClass === undefined || !isStarterFor(country, starter)) {
		warn(`[story] start ignored, no class or starter yet: ${player.Name}`);
		return;
	}
	const roster = storyRoster(player);
	if (roster === undefined) return;
	if (!isUnlocked(profile, stageId)) {
		warn(`[story] stage ${stageId} is locked for ${player.Name}`);
		return;
	}
	const stage = getStages(country, starter).find((st) => st.id === stageId);
	if (stage === undefined) return;
	if (stage.teamSize < roster.size()) {
		partyNotice(player, `這關人數不夠全隊上場（需要 ${roster.size()} 人以上的關卡）`);
		return;
	}

	// Every member needs a class and a starter (his lord is built from his own profile); the stage comes from the leader.
	const profiles: Profile[] = [];
	const lords: PartyLord[] = [];
	for (const member of roster) {
		const mp = member === player ? profile : loadProfile(member);
		const mClass = mp.lordClass;
		if (mClass === undefined || mp.starter === undefined) {
			partyNotice(player, `${member.DisplayName} 還沒選好職業或起始武將`);
			return;
		}
		profiles.push(mp);
		lords.push({ lord: lordDef(member.UserId, member.DisplayName, country, mp), lordClass: mClass });
	}
	const party = buildPartyTeam(profile, lords, stage.teamSize);
	const home = party.team;
	const away = buildEnemyTeam(stage, country);
	const seed = newSeed();
	const setupInput: MatchSetup = { seed, teams: [home, away], field: defaultFieldFor(stage.teamSize) };
	// Tutorial and goal-target stages have no clock: the match ends by its steps or by the goal target.
	if (stage.id === TUTORIAL_STAGE_ID || stage.goalTarget !== undefined) setupInput.halfSeconds = TUTORIAL_HALF_SECONDS;
	const state = createInitialState(setupInput, SIZE_PARAMS);

	// Dev hook (off unless attribute set): DebugStoryWin = true ends the stage at once as a 1-0 win.
	if (player.GetAttribute("DebugStoryWin") === true) {
		state.match.score[0] = 1;
		state.match.score[1] = 0;
		state.match.phase = "fulltime";
	}

	// Each lord is a human at his real slot in the home team (by class, see teamBuilder buildPartyTeam / lordSlot).
	// Every human gets his own Setup (his own humanIdx), but all Setups carry every lord's rank look, title and outfit.
	const awayLabel = isRivalStage(stage) ? COUNTRY_INFO[RIVAL[country]].name : "黃巾軍";
	const humans: MatchHuman[] = [];
	for (let i = 0; i < roster.size(); i++) {
		const setup = buildSetup(state, country, RIVAL[country], party.humanIdx[i], "story", stage.id, awayLabel);
		if (stage.goalTarget !== undefined) setup.goalTarget = stage.goalTarget;
		humans.push({ player: roster[i], idx: party.humanIdx[i], setup });
	}
	for (const h of humans) {
		for (let i = 0; i < roster.size(); i++) {
			// The lord's rank look and title (client): his SetupPlayer carries the level, rank tier and class.
			const mp = profiles[i];
			const lordSetup = h.setup.players.find((sp) => sp.idx === party.humanIdx[i]);
			if (lordSetup !== undefined) {
				lordSetup.lordLevel = mp.lordLevel;
				lordSetup.rankTier = rankFor(mp.lordLevel).tier;
				lordSetup.lordClass = lords[i].lordClass;
				lordSetup.look = resolveLook(mp);
			}
			applyOutfit(h.setup, roster[i], party.humanIdx[i], state);
		}
	}
	const inst = new MatchInstance(humans, state, seed, (done: MatchInstance) => {
		task.spawn(finishStory, done, stage);
	});
	for (const member of roster) replaceSession(member, inst);
	runningStories.add(inst);
	print(`[story] start ${player.Name} stage ${stage.id} teamSize ${stage.teamSize} humans ${roster.size()}`);
	print(
		`[story] lord loadout ${lordClass} ${effectiveWeapon(lordClass, profile.loadout.weapon)} ` +
			`${effectiveSpecial(lordClass, profile.loadout.special, profile.owned.specials)}`,
	);
}

/** Pays the rewards of a finished story match to every human still in it (each by his own progress). Yields (profile update). */
function finishStory(inst: MatchInstance, stage: StageDef): void {
	runningStories.delete(inst);
	const humans = inst.humanPlayers();
	const names = humans.map((p) => p.DisplayName);
	for (const player of humans) {
		settleStory(inst, stage, player, humans.size() > 1 ? names : undefined);
	}
}

/**
 * Settles one human of a finished story match. A member who has the stage unlocked gets the full settlement (first-win
 * clear, recruit); one who has not (a party helper) gets only the base xp and coins and the result is marked helper.
 * partyNames is set only for a party match.
 */
function settleStory(inst: MatchInstance, stage: StageDef, player: Player, partyNames: string[] | undefined): void {
	if (sessions.get(player) !== inst) return;
	const humanIdx = inst.humanIdxOf(player);
	if (humanIdx === undefined) return;
	const s = inst.state;
	const pk = s.match.pk;
	const sc = pk === undefined || s.match.score[0] !== s.match.score[1] ? s.match.score : pk.score;
	const humanTeam = humanIdx < s.teamSize ? 0 : 1;
	const won = sc[humanTeam] > sc[1 - humanTeam];

	const xp = won ? WIN_XP : LOSE_XP;
	const coins = won ? WIN_COINS : LOSE_COINS;
	const before = loadProfile(player);
	const owns = isUnlocked(before, stage.id);
	const levelBefore = before.lordLevel;
	const newRecruit =
		owns && won && stage.recruit !== undefined && !before.recruited.includes(stage.recruit) ? stage.recruit : undefined;

	const stats = inst.humanStats(player);
	let outfitLines: string[] = [];
	const after = updateProfile(player, (p) => {
		p.lordXp += xp;
		p.coins += coins;
		while (p.lordLevel < LORD_MAX_LEVEL && p.lordXp >= xpToNext(p.lordLevel)) {
			p.lordXp -= xpToNext(p.lordLevel);
			p.lordLevel += 1;
		}
		if (owns && won) {
			const key = clearedKey(stage.id);
			if (!p.cleared.includes(key)) p.cleared.push(key);
			if (newRecruit !== undefined && !p.recruited.includes(newRecruit)) p.recruited.push(newRecruit);
		}
		const progress = applyMatchProgress(p.outfits, {
			won,
			goals: stats.goals,
			specials: stats.specials,
			level: p.lordLevel,
			hasCleared: (id) => p.cleared.includes(clearedKey(id)),
		});
		outfitLines = progress.lines;
	});

	const tierBefore = rankFor(levelBefore).tier;
	const tierAfter = rankFor(after.lordLevel).tier;
	const result: StoryResult = {
		stageId: stage.id,
		won,
		xp,
		coins,
		levelBefore,
		levelAfter: after.lordLevel,
		recruited: newRecruit,
		chapterClear: owns && won && stage.id === LAST_STAGE_ID,
	};
	if (tierAfter > tierBefore) result.rankUp = { from: tierBefore, to: tierAfter };
	if (!owns) result.helper = true;
	if (partyNames !== undefined) result.partyNames = partyNames;
	if (outfitLines.size() > 0) result.outfitLines = outfitLines;
	remotes.StoryResult.FireClient(player, result);
	print(
		`[story] result ${player.Name} stage ${stage.id} ${won ? "win" : "loss"} score ${sc[0]}-${sc[1]} ` +
			`xp +${xp} coins +${coins} Lv ${levelBefore}->${after.lordLevel}` +
			(newRecruit !== undefined ? ` recruited ${newRecruit}` : "") +
			(owns ? "" : " helper") +
			(outfitLines.size() > 0 ? ` outfit ${outfitLines.join(" | ")}` : ""),
	);
}

/** True while this player's story match runs: the class and loadout cannot change then (the sim fixes the lord at kickoff). */
function storyRunning(player: Player): boolean {
	const current = sessions.get(player);
	return current !== undefined && runningStories.has(current);
}

/** Chooses the lord's class. Every choice grants and equips the class starter gear (chooseClassGear). Outside stories. */
function chooseClass(player: Player, rawClass: unknown): void {
	const lordClass = parseLordClass(rawClass);
	if (lordClass === undefined) {
		warn(`[profile] chooseClass rejected from ${player.Name}`);
		return;
	}
	if (storyRunning(player)) {
		warn(`[profile] chooseClass ignored, story match running: ${player.Name}`);
		return;
	}
	updateProfile(player, (p) => {
		chooseClassGear(p, lordClass);
	});
	print(`[profile] class chosen ${player.Name} ${lordClass}`);
}

/** Equips an owned item. slot weapon: a lord weapon. slot special: an owned special in the class pool. Outside stories. */
function equip(player: Player, rawSlot: unknown, rawId: unknown): void {
	if (!typeIs(rawId, "string")) {
		warn(`[profile] equip rejected from ${player.Name}`);
		return;
	}
	const id: string = rawId;
	if (storyRunning(player)) {
		warn(`[profile] equip ignored, story match running: ${player.Name}`);
		return;
	}
	const p = loadProfile(player);
	const cls = p.lordClass;
	if (cls === undefined) {
		warn(`[profile] equip ignored, no class yet: ${player.Name}`);
		return;
	}
	if (rawSlot === "weapon") {
		if (!isEquippableWeapon(id) || !p.owned.weapons.includes(id)) {
			warn(`[profile] equip weapon rejected ${player.Name} ${id}`);
			return;
		}
		updateProfile(player, (q) => {
			q.loadout.weapon = id;
		});
	} else if (rawSlot === "special") {
		if (!isEquippableSpecial(id) || !p.owned.specials.includes(id) || !classPool(cls).includes(id)) {
			warn(`[profile] equip special rejected ${player.Name} ${id}`);
			return;
		}
		updateProfile(player, (q) => {
			q.loadout.special = id;
		});
	} else {
		warn(`[profile] equip rejected from ${player.Name}`);
	}
}

/** Compatibility for the old weapon command: equips the lord weapon of that type (granted if not owned). */
function chooseWeapon(player: Player, rawWeapon: unknown): void {
	const weapon = parseLordWeapon(rawWeapon);
	if (weapon === undefined) {
		warn(`[profile] chooseWeapon rejected from ${player.Name}`);
		return;
	}
	if (storyRunning(player)) {
		warn(`[profile] chooseWeapon ignored, story match running: ${player.Name}`);
		return;
	}
	const id = `lord_${weapon}`;
	updateProfile(player, (p) => {
		if (!p.owned.weapons.includes(id)) p.owned.weapons.push(id);
		p.loadout.weapon = id;
	});
	print(`[profile] weapon chosen ${player.Name} ${id}`);
}

/** Picks a cosmetic part for one slot: an unlocked part of that slot, or "none". Outside stories. */
function cosmetic(player: Player, rawSlot: unknown, rawId: unknown): void {
	if (!isSlot(rawSlot) || !typeIs(rawId, "string")) {
		warn(`[profile] cosmetic rejected from ${player.Name}`);
		return;
	}
	const slot: Slot = rawSlot;
	const id: string = rawId;
	if (storyRunning(player)) {
		warn(`[profile] cosmetic ignored, story match running: ${player.Name}`);
		return;
	}
	const p = loadProfile(player);
	const tier = rankFor(p.lordLevel).tier;
	if (id !== "none" && (cosmeticDef(id)?.slot !== slot || !isCosmeticUnlocked(id, tier))) {
		warn(`[profile] cosmetic rejected ${player.Name} ${slot} ${id}`);
		return;
	}
	// A cosmetic part on a gear slot replaces the gear piece there.
	const pieceSlot = parseGearPieceSlot(slot);
	updateProfile(player, (q) => {
		if (q.cosmetics === undefined) q.cosmetics = { auto: true, picks: {} };
		q.cosmetics.picks[slot] = id;
		if (pieceSlot !== undefined && q.gear.pieces !== undefined) q.gear.pieces[pieceSlot] = undefined;
	});
}

/** "自動穿最新": auto on and every hand pick cleared, and no gear pieces worn. Outside stories. */
function cosmeticAuto(player: Player): void {
	if (storyRunning(player)) {
		warn(`[profile] cosmeticAuto ignored, story match running: ${player.Name}`);
		return;
	}
	updateProfile(player, (q) => {
		q.cosmetics = { auto: true, picks: {} };
		q.gear.pieces = {};
	});
}

/** Wears one collectible gear piece on a slot (id "none" takes that piece off). Owned or Studio only. Outside stories. */
function gearPiece(player: Player, rawSlot: unknown, rawId: unknown): void {
	const slot = parseGearPieceSlot(rawSlot);
	if (slot === undefined || !typeIs(rawId, "string")) {
		warn(`[profile] gearPiece rejected from ${player.Name}`);
		return;
	}
	const raw: string = rawId;
	if (storyRunning(player)) {
		warn(`[profile] gearPiece ignored, story match running: ${player.Name}`);
		return;
	}
	if (raw === "none") {
		updateProfile(player, (q) => {
			if (q.gear.pieces !== undefined) q.gear.pieces[slot] = undefined;
		});
		return;
	}
	const id = parseGearId(raw);
	if (id === undefined || !canWearGear(player, id)) {
		warn(`[profile] gearPiece rejected ${player.Name} ${slot} ${raw}`);
		return;
	}
	updateProfile(player, (q) => {
		if (q.gear.pieces === undefined) q.gear.pieces = {};
		q.gear.pieces[slot] = id;
	});
}

function chooseStarter(player: Player, rawCountry: unknown, rawStarter: unknown): void {
	const country = parseCountry(rawCountry);
	if (country === undefined || !typeIs(rawStarter, "string") || !isStarterFor(country, rawStarter)) {
		warn(`[story] chooseStarter rejected from ${player.Name}`);
		return;
	}
	const starter: string = rawStarter;
	const profile = loadProfile(player);
	if (profile.starter !== undefined) {
		warn(`[story] chooseStarter ignored, ${player.Name} already has a starter`);
		return;
	}
	if (profile.lordClass === undefined) {
		warn(`[story] chooseStarter ignored, ${player.Name} has no class yet`);
		return;
	}
	updateProfile(player, (p) => {
		p.country = country;
		p.starter = starter;
	});
	print(`[story] starter chosen ${player.Name} ${country} ${starter}`);
}

// Commands from the menu. "start" = quick match, "story" = story stage, "chooseStarter" = first story pick,
// "chooseClass" = lord class, "equip" = lord weapon / special, "chooseWeapon" = compatibility for the old weapon command.
remotes.Command.OnServerEvent.Connect((player, raw) => {
	if (!typeIs(raw, "table")) return;
	const r = raw as {
		cmd?: unknown;
		country?: unknown;
		stageId?: unknown;
		starter?: unknown;
		weapon?: unknown;
		lordClass?: unknown;
		slot?: unknown;
		id?: unknown;
	};
	if (r.cmd === "start") {
		const country = parseCountry(r.country);
		if (country === undefined) return;
		startQuick(player, country);
	} else if (r.cmd === "story") {
		startStory(player, r.stageId);
	} else if (r.cmd === "chooseStarter") {
		chooseStarter(player, r.country, r.starter);
	} else if (r.cmd === "chooseWeapon") {
		chooseWeapon(player, r.weapon);
	} else if (r.cmd === "chooseClass") {
		chooseClass(player, r.lordClass);
	} else if (r.cmd === "equip") {
		equip(player, r.slot, r.id);
	} else if (r.cmd === "cosmetic") {
		cosmetic(player, r.slot, r.id);
	} else if (r.cmd === "cosmeticAuto") {
		cosmeticAuto(player);
	} else if (r.cmd === "gearPiece") {
		gearPiece(player, r.slot, r.id);
	} else if (r.cmd === "leaveMatch") {
		leaveMatch(player);
	}
});

// Raw held buttons from each player go to that player's own match only.
remotes.Input.OnServerEvent.Connect((player, raw) => {
	const inst = sessions.get(player);
	if (inst === undefined) return;
	inst.setInput(player, raw);
});

Players.PlayerRemoving.Connect((player: Player) => {
	detachSession(player);
});

RunService.Heartbeat.Connect((dt: number) => {
	// A party match is in sessions once per member: step each instance only once per frame.
	const list: MatchInstance[] = [];
	sessions.forEach((inst) => {
		if (!list.includes(inst)) list.push(inst);
	});
	for (const inst of list) {
		inst.update(dt);
	}
});
