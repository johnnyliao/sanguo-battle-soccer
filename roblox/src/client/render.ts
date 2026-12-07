// Client-side 3D renderer. Builds player / ball / zone instances from server snapshots and draws them
// about 100 ms behind the newest snapshot, interpolated by tick. Call update(dt) from RenderStepped.
import { Country, SetupPlayer, Setup, SimEventLite, SnapBall, SnapPlayer, Snapshot, STUDS_PER_PX, TICK_RATE, simToWorld } from "shared/net";
import { buildPitchLayer, colourOf } from "./world";
import { focusLord, setCameraPitch } from "./camera";
import { SPRITES, SpriteSheet, animFor } from "./sprites";
import { AvatarView, drawAvatar, getAvatarTemplate, makeAvatar, triggerAttack, triggerSpecial } from "./avatars";
import { MatchFx } from "./matchFx";
import * as sfx from "./sfx";
import { cheer } from "./worldCrowd";
import type { MatchCtx } from "./matchUtil";
import { initMatchWeapon, setMatchTrails, swingMatchWeapon } from "./matchWeapons";
import { makeStaminaBar, StaminaBar } from "./staminaBar";
import { applyLook } from "./rankGear";
import { createLookFx, type LookFx } from "./lookFx";
import { lookForTier } from "shared/cosmetics";
import { parseLordClass } from "shared/loadout";
import { rankByTier } from "shared/rank";
import { createOffscreenArrow, OffscreenArrow } from "./offscreenArrow";
import { equipInfernoArmor, releaseInfernoBody, stripLordForOutfit, syncInfernoBody } from "./infernoArmor";
import { createInfernoMatchFx, type InfernoMatchFx } from "./infernoPreviewFx";
import { createGaleFx } from "./galeFx";
import { handModeFor, weaponFor } from "./warlordWeapons";
import { createWeaponFx, hideNativeWeapon, type WeaponFx } from "./weaponFx";

/** Render this many ticks (100 ms at 60 Hz) behind the newest snapshot. */
const INTERP_DELAY_TICKS = 6;
/** Beyond this drift (ticks) the render clock jumps to its target instead of easing. */
const DRIFT_SNAP_TICKS = 12;
/** A player/ball moving more than this many sim px between snapshots is not lerped (teleport / kickoff reset). */
const SNAP_DIST_PX = 60;
/** Snapshots kept in the buffer. */
const MAX_BUFFER = 90;
/** Horizontal foot speed (studs/s) above which a sprite character plays its run animation. */
const SPRITE_MOVE_SPEED = 3;
/**
 * Sound culling window around the camera look-at point (studs, World X / Z). Roughly the view half-width on the
 * ground (~28) plus a ~12 stud margin, so sounds from just off screen still play.
 */
const AUDIBLE_HALF_X = 40;
const AUDIBLE_HALF_Z = 40;
/** Event types whose sound plays wherever they happen. */
const GLOBAL_SFX: Record<string, boolean> = { whistle: true, goal: true, pkKick: true, pkResult: true };
/** Event fields that name a player, in the order they are tried for an event position. */
const POS_IDX_KEYS = ["playerIdx", "attackerIdx", "victimIdx", "idx"];

const TEAM_COLOUR: Record<Country, number> = { shu: 0x2fa84f, wei: 0x2f6fd8, wu: 0xd83a2f };
const SIZE_HEIGHT: Record<string, number> = { S: 4.5, M: 5.5, L: 6.5 };
const BODY_W = 2.4;
const BODY_D = 1.6;
const HEAD_D = 1.6;
const BALL_R = 0.8;
const GK_SHADE = 0.65;
const HEAD_SHADE = 1.35;
const HUMAN_RING_COLOUR = 0xffd700;
const BALL_TRAIL_COLOUR = 0xffb020;
/** Seconds in hitstun after which a stunned player gets the orbiting stars. */
const STUN_STARS_AFTER = 0.45;
/** Weapon swing lengths (s) handed to the procedural weapon pose. */
const PUNCH_SWING = 0.15;
const TACKLE_SWING = 0.21;
const SPECIAL_SWING = 0.45;
/** Kickoff entrance: the camera pulls in on the lord for this many seconds. */
const ENTRANCE_FOCUS_SEC = 1.2;
const PATCH_OFFSETS: Vector3[] = [new Vector3(0.74, 0, 0), new Vector3(0, 0.74, 0), new Vector3(-0.3, -0.25, 0.66)];

const Workspace = game.GetService("Workspace");

interface PlayerView {
	model: Model;
	body: Part;
	head: Part;
	aura: Part;
	shadow: Part;
	ring: Part;
	glow: Highlight;
	bar: StaminaBar;
	height: number;
	fx: number;
	fz: number;
	/** Set only for characters that have a sprite sheet; the colour block is then hidden. */
	sprite: SpriteView | undefined;
	/** Set only for characters with a 3D avatar model; takes priority over the sprite. */
	avatar: AvatarView | undefined;
	/** Last drawn foot position (world studs) and sim action, read by the effect modules. */
	foot: Vector3;
	act: string;
	hitSince: number;
	stunned: boolean;
	trails: Trail[];
	trailsOn: boolean;
	trailUntil: number;
	charId: string;
	/** Sim mode of the special in use (see SetupPlayer.specialMode). */
	specialMode: string;
	team: number;
	/** Look effects (beast, orbit, foot, entrance, goal). Set only for a story lord with a look. */
	look: LookFx | undefined;
	/** Gear folder of the full outfit body (SetupPlayer.outfit). */
	gear: Folder | undefined;
	/** Outfit armour FX (inferno: dragon-head flames, cape and feet fire; gale: wind). Set only for a lord wearing one of those outfits. */
	infernoFx: InfernoMatchFx | undefined;
	/** Outfit weapon (blade attack or spear thrust, weapon fire). Set for a lord whose outfit has a weapon. */
	weaponFx: WeaponFx | undefined;
}

interface SpriteView {
	sheet: SpriteSheet;
	scale: number; // studs per sheet px
	anchor: Part;
	bill: BillboardGui;
	img: ImageLabel;
	shown: string; // image asset currently on the label
	animName: string;
	animStart: number; // os.clock() when animName started
	lastFoot: Vector3 | undefined;
	lastClock: number;
}

interface BallView {
	part: Part;
	patches: Part[];
	shadow: Part;
	trail: Trail;
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

function distPx(a: SnapBall | SnapPlayer, b: SnapBall | SnapPlayer): number {
	const dx = a.x - b.x;
	const dy = a.y - b.y;
	const dz = a.z - b.z;
	return math.sqrt(dx * dx + dy * dy + dz * dz);
}

function auraColour(sp: string): Color3 {
	if (sp === "rampage") return colourOf(0xff3b30);
	if (sp === "sail") return colourOf(0x4fc3f7);
	if (sp === "ride") return colourOf(0x8d6e63);
	return colourOf(0xffd700);
}

function makePart(parent: Instance, name: string, shape: Enum.PartType, size: Vector3, colour: Color3, transparency: number): Part {
	const p = new Instance("Part");
	p.Name = name;
	p.Shape = shape;
	p.Anchored = true;
	p.CanCollide = false;
	p.CanQuery = false;
	p.CanTouch = false;
	p.Size = size;
	p.Color = colour;
	p.Transparency = transparency;
	p.Parent = parent;
	return p;
}

/** Flat ground disc (cylinder laid down: its axis is X, rotated to Y). */
function groundCF(x: number, y: number, z: number): CFrame {
	return new CFrame(x, y, z).mul(CFrame.Angles(0, 0, math.pi / 2));
}

/** Invisible anchor part plus a camera-facing BillboardGui showing the sheet's current cell. */
function makeSprite(model: Model, sheet: SpriteSheet): SpriteView {
	const scale = STUDS_PER_PX * sheet.displayHeight / sheet.frameH;
	const anchor = makePart(model, "SpriteAnchor", Enum.PartType.Block, new Vector3(0.2, 0.2, 0.2), colourOf(0x000000), 1);

	const bill = new Instance("BillboardGui");
	bill.Name = "SpriteBillboard";
	bill.Size = new UDim2(sheet.frameW * scale, 0, sheet.frameH * scale, 0);
	bill.AlwaysOnTop = false;
	bill.LightInfluence = 0;
	bill.MaxDistance = 1000;
	bill.Adornee = anchor;
	bill.Parent = anchor;

	const img = new Instance("ImageLabel");
	img.Size = UDim2.fromScale(1, 1);
	img.BackgroundTransparency = 1;
	img.ScaleType = Enum.ScaleType.Stretch;
	img.Image = sheet.image;
	img.ImageRectSize = new Vector2(sheet.frameW, sheet.frameH);
	img.Parent = bill;

	return { sheet, scale, anchor, bill, img, shown: sheet.image, animName: "", animStart: 0, lastFoot: undefined, lastClock: 0 };
}

/** Positions the sprite at the foot point, picks the mirrored sheet by facing, and advances the animation frame. */
function drawSprite(sp: SpriteView, foot: Vector3, fx: number, act: string, spMode: string, now: number): void {
	let moving = false;
	const last = sp.lastFoot;
	if (last !== undefined) {
		const dt = now - sp.lastClock;
		if (dt > 0) {
			const dx = foot.X - last.X;
			const dz = foot.Z - last.Z;
			moving = math.sqrt(dx * dx + dz * dz) / dt > SPRITE_MOVE_SPEED;
		}
	}
	sp.lastFoot = foot;
	sp.lastClock = now;

	const sheet = sp.sheet;
	const flipped = fx < 0;
	const image = flipped ? sheet.imageFlip : sheet.image;
	const ax = flipped ? sheet.frameW - sheet.anchorX : sheet.anchorX;
	if (sp.shown !== image) {
		sp.img.Image = image;
		sp.shown = image;
	}
	sp.anchor.CFrame = new CFrame(foot);
	sp.bill.StudsOffset = new Vector3((sheet.frameW / 2 - ax) * sp.scale, (sheet.anchorY - sheet.frameH / 2) * sp.scale, 0);

	let name = animFor(act, spMode, moving);
	let def = sheet.anims[name];
	if (def === undefined) {
		name = "idle";
		def = sheet.anims[name];
	}
	if (name !== sp.animName) {
		sp.animName = name;
		sp.animStart = now;
	}
	const n = def.frames.size();
	const raw = math.floor((now - sp.animStart) * def.fps);
	const k = def.loop ? raw % n : math.min(raw, n - 1);
	const idx = def.frames[k];
	sp.img.ImageRectOffset = new Vector2((idx % sheet.cols) * sheet.frameW, math.floor(idx / sheet.cols) * sheet.frameH);
}

export class Renderer {
	private actors: Instance;
	private setup: Setup | undefined;
	private buffer: Snapshot[] = [];
	private renderTick = 0;
	private clockReady = false;
	private players: PlayerView[] = [];
	private ball: BallView | undefined;
	private mfx: MatchFx;
	private evq: { tick: number; events: SimEventLite[] }[] = [];
	private focusX = 0;
	private focusZ = 26;
	/** Latest snapshot's side swap (second half: the teams have switched ends). */
	private swapped = false;
	private ballSpin = 0;
	private lastBallPos = new Vector3(0, 0, 0);
	private arrow: OffscreenArrow | undefined;
	/** The kickoff entrance plays once per match (the first kickoff whistle). */
	private entranceDone = false;

	constructor() {
		sfx.preload();
		let folder = Workspace.FindFirstChild("Actors");
		if (folder === undefined) {
			const created = new Instance("Folder");
			created.Name = "Actors";
			created.Parent = Workspace;
			folder = created;
		}
		this.actors = folder;
		this.mfx = new MatchFx(this.makeCtx());
	}

	/** Live view of the players for the effect modules. */
	private makeCtx(): MatchCtx {
		const none = new Vector3(0, 0, 0);
		return {
			foot: (i) => this.players[i]?.foot ?? none,
			facing: (i) => {
				const v = this.players[i];
				return v === undefined ? new Vector3(1, 0, 0) : new Vector3(v.fx, 0, v.fz);
			},
			chest: (i) => (this.players[i]?.foot ?? none).add(new Vector3(0, 4.6, 0)),
			model: (i) => this.players[i]?.model,
			hand: (i) => {
				const v = this.players[i];
				if (v === undefined) return none;
				const hand = v.avatar?.model.FindFirstChild("RightHand");
				if (hand !== undefined && hand.IsA("BasePart")) return hand.Position;
				return v.foot.add(new Vector3(v.fx * 1.5, 5.5, v.fz * 1.5));
			},
			charOf: (i) => this.players[i]?.charId ?? "",
			specialOf: (i) => this.players[i]?.specialMode ?? "",
			teamOf: (i) => this.players[i]?.team ?? -1,
			actOf: (i) => this.players[i]?.act ?? "normal",
			stunned: (i) => this.players[i]?.stunned ?? false,
			footOffset: (i) => this.players[i]?.avatar?.footOffset ?? 3,
			trails: (i, dur) => {
				const v = this.players[i];
				if (v === undefined || v.trails.size() === 0) return;
				v.trailUntil = math.max(v.trailUntil, os.clock() + dur);
			},
			focusX: () => this.focusX,
			focusZ: () => this.focusZ,
			humanIdx: () => this.setup?.humanIdx ?? -1,
			count: () => this.players.size(),
		};
	}

	/** (Re)creates the 10 player actors and the ball. Old actors are removed. */
	onSetup(s: Setup): void {
		// Pitch size and centring come first: buildPitchLayer sets the sim offset that simToWorld applies to every position below.
		buildPitchLayer(s.field, s.teamSize);
		setCameraPitch(s.field, s.teamSize);
		// Give the lord back his visible parts before the old actors go (releaseInfernoBody also destroys the outfit body).
		for (const old of this.players) {
			if (old?.gear !== undefined) releaseInfernoBody(old.gear);
			old?.infernoFx?.destroy();
			old?.weaponFx?.destroy();
		}
		this.actors.ClearAllChildren();
		this.arrow?.destroy();
		this.arrow = createOffscreenArrow();
		this.setup = s;
		this.swapped = false;
		this.entranceDone = false;
		this.buffer = [];
		this.clockReady = false;
		this.players = [];
		for (const p of s.players) {
			this.players[p.idx] = this.makePlayer(p, s);
		}
		this.ball = this.makeBall();
		this.evq = [];
		this.mfx.reset();
		// Camera starts at the pitch centre until the first snapshot places the ball.
		const centre = simToWorld(s.field.w / 2, s.field.d / 2, 0);
		this.focusX = centre.X;
		this.focusZ = centre.Z;
	}

	/** Pushes a snapshot into the interpolation buffer. */
	onSnapshot(s: Snapshot): void {
		this.buffer.push(s);
		this.swapped = s.swapped;
		if (s.events.size() > 0) {
			this.evq.push({ tick: s.tick, events: s.events });
			while (this.evq.size() > 120) this.evq.shift();
		}
		while (this.buffer.size() > MAX_BUFFER) {
			this.buffer.shift();
		}
	}

	/** Interpolates the buffered snapshots and applies them to the instances. Call every frame. */
	update(dt: number): void {
		const n = this.buffer.size();
		if (this.setup === undefined || n === 0) return;
		const latest = this.buffer[n - 1];
		const target = latest.tick - INTERP_DELAY_TICKS;
		if (!this.clockReady) {
			this.renderTick = target;
			this.clockReady = true;
		}
		this.renderTick += dt * TICK_RATE;
		const drift = this.renderTick - target;
		if (drift > DRIFT_SNAP_TICKS || drift < -DRIFT_SNAP_TICKS) {
			this.renderTick = target;
		} else {
			this.renderTick += (target - this.renderTick) * math.min(1, dt * 2);
		}
		this.renderTick = math.max(this.buffer[0].tick, math.min(latest.tick, this.renderTick));
		while (this.buffer.size() > 2 && this.buffer[1].tick <= this.renderTick) {
			this.buffer.shift();
		}

		const showroom = Workspace.GetAttribute("ShowroomActive") === true;
		if (!showroom) this.flushEvents();
		const [a, b, t] = this.segment(this.renderTick);
		const cur = t < 0.5 ? a : b;
		this.drawPlayers(a, b, t, dt);
		this.drawBall(a, b, t);
		this.updateArrow(cur.phase, showroom);
		if (!showroom) this.mfx.frame(dt, cur.zones, this.lastBallPos, cur.ball.special);
	}

	/** Off-screen arrow to the human (hidden during the shootout, full time and the showroom). */
	private updateArrow(phase: string, showroom: boolean): void {
		if (this.arrow === undefined) return;
		const hv = this.players[this.setup?.humanIdx ?? -1];
		const hidden = showroom || phase === "pk" || phase === "fulltime";
		this.arrow.update(!hidden && hv !== undefined ? hv.foot.add(new Vector3(0, 4, 0)) : undefined);
	}

	/** Applies the sim events of every snapshot the render clock has reached. */
	private flushEvents(): void {
		while (this.evq.size() > 0 && this.evq[0].tick <= this.renderTick) {
			const q = this.evq.shift();
			if (q === undefined) break;
			for (const e of q.events) {
				const [ok, err] = pcall(() => this.applyEvent(e));
				if (!ok) warn(`[render] event ${e.type}: ${tostring(err)}`);
			}
		}
	}

	/** World position (studs) of a sim event: its x/y, else the first player it names. Undefined = no position. */
	private eventWorldPos(e: SimEventLite): Vector3 | undefined {
		const ex = e["x"];
		const ey = e["y"];
		if (typeIs(ex, "number") && typeIs(ey, "number")) return simToWorld(ex, ey, 0);
		for (const key of POS_IDX_KEYS) {
			const i = e[key];
			if (typeIs(i, "number")) {
				const v = this.players[math.floor(i)];
				if (v !== undefined) return v.foot;
			}
		}
		return undefined;
	}

	/** Global events always sound; positional ones only inside the audible window around the camera look-at point. */
	private isAudible(e: SimEventLite): boolean {
		if (GLOBAL_SFX[e.type] === true) return true;
		const pos = this.eventWorldPos(e);
		if (pos === undefined) return true;
		const dx = math.abs(pos.X - this.getFocusX());
		const dz = math.abs(pos.Z - this.getFocusZ());
		return dx <= AUDIBLE_HALF_X && dz <= AUDIBLE_HALF_Z;
	}

	private applyEvent(e: SimEventLite): void {
		if (this.isAudible(e)) sfx.onEvent(e, (i) => this.players[i]?.charId);
		if (e.type === "goal" || (e.type === "pkResult" && e["outcome"] === "goal")) cheer(3);
		const t = e.type;
		const idx = (e["playerIdx"] as number | undefined) ?? -1;
		const pv = idx >= 0 ? this.players[idx] : undefined;
		const av = pv?.avatar;
		if (t === "special") pv?.look?.special();
		if (t === "whistle" && e["reason"] === "kickoff" && !this.entranceDone) {
			this.entranceDone = true;
			this.startEntrance();
		}
		if (t === "goal") this.lordGoal(e);
		if (pv !== undefined && av !== undefined) {
			if (t === "attack" || t === "slashSwing") {
				// Blade: the slash replaces the native punch / tackle clip and weapon swing. Spear: the thrust is added on top of the native clip.
				pv.weaponFx?.attack();
				if (pv.weaponFx?.kind !== "blade" && pv.weaponFx?.kind !== "fan") {
					const tackle = t === "attack" && (e["kind"] as string | undefined) === "tackle";
					triggerAttack(av);
					swingMatchWeapon(av.model, tackle ? TACKLE_SWING : PUNCH_SWING);
					pv.trailUntil = math.max(pv.trailUntil, os.clock() + (tackle ? TACKLE_SWING : PUNCH_SWING) + 0.12);
				}
			} else if (t === "special") {
				triggerSpecial(av);
				// Blade lord: his own special FX (the whirl's blade fire); the native weapon is never swung for him.
				pv.weaponFx?.special?.(pv.specialMode);
				// Spear / glaive / axes / hammer: one scripted swing at the start of the special (Zhao Yun's thrust, the war cry chop...).
				if (pv.weaponFx?.kind !== "blade" && pv.weaponFx?.kind !== "fan") {
					swingMatchWeapon(av.model, SPECIAL_SWING);
					pv.trailUntil = math.max(pv.trailUntil, os.clock() + SPECIAL_SWING + 0.15);
				}
			}
		}
		this.mfx.onEvent(e);
	}

	/** Kickoff entrance of the local lord: the camera pulls in on him and his entrance parts play. */
	private startEntrance(): void {
		const hv = this.players[this.setup?.humanIdx ?? -1];
		if (hv === undefined || (hv.look === undefined && hv.infernoFx === undefined && hv.weaponFx === undefined)) return;
		focusLord(ENTRANCE_FOCUS_SEC);
		hv.look?.entrance();
		hv.infernoFx?.entrance();
		hv.weaponFx?.entrance();
	}

	/** A goal by the local lord's team: the lord's goal effects. The dragon flies from his end of the pitch to the other. */
	private lordGoal(e: SimEventLite): void {
		const s = this.setup;
		const hv = this.players[s?.humanIdx ?? -1];
		if (s === undefined || hv === undefined || (hv.look === undefined && hv.infernoFx === undefined && hv.weaponFx === undefined) || e["team"] !== hv.team) return;
		const dir = this.getAttackDirX();
		const fromX = dir > 0 ? 0 : s.field.w;
		const toX = dir > 0 ? s.field.w : 0;
		hv.look?.goal(simToWorld(fromX, s.field.d / 2, 0), simToWorld(toX, s.field.d / 2, 0));
		hv.infernoFx?.goal();
		hv.weaponFx?.goal();
	}

	/** Local player's drawn foot position (world studs), or undefined when he has no character on the pitch. */
	getHumanFoot(): Vector3 | undefined {
		const hv = this.players[this.setup?.humanIdx ?? -1];
		return hv === undefined ? undefined : hv.foot;
	}

	/**
	 * World X direction (+1 / -1) the local player's team attacks this half. Team 0 attacks +X until the side swap
	 * (sim field.ts attackDir), team 1 the other way; the swap flag comes from the latest snapshot.
	 */
	getAttackDirX(): number {
		const s = this.setup;
		if (s === undefined) return 1;
		const me = s.players.find((p) => p.idx === s.humanIdx);
		if (me === undefined) return 1;
		const dir = me.team === 0 ? 1 : -1;
		return this.swapped ? -dir : dir;
	}

	/** Interpolated ball world X (studs), used by the camera. */
	getFocusX(): number {
		const dv = this.debugFocus();
		return dv !== undefined ? dv.foot.X : this.focusX;
	}

	/** Dev hook (off unless Workspace attribute DebugCamFocusIdx is set): follow that player instead of the ball. */
	private debugFocus(): PlayerView | undefined {
		const idx = game.GetService("Workspace").GetAttribute("DebugCamFocusIdx");
		if (!typeIs(idx, "number")) return undefined;
		return this.players[math.floor(idx)];
	}

	/** Interpolated ball world Z (studs), used by the camera. */
	getFocusZ(): number {
		const dv = this.debugFocus();
		return dv !== undefined ? dv.foot.Z : this.focusZ;
	}

	private segment(rt: number): [Snapshot, Snapshot, number] {
		const buf = this.buffer;
		const last = buf.size() - 1;
		if (rt <= buf[0].tick) return [buf[0], buf[0], 0];
		if (rt >= buf[last].tick) return [buf[last], buf[last], 0];
		for (let i = 0; i < last; i++) {
			const b = buf[i + 1];
			if (b.tick >= rt) {
				const a = buf[i];
				const span = b.tick - a.tick;
				return [a, b, span > 0 ? (rt - a.tick) / span : 0];
			}
		}
		return [buf[last], buf[last], 0];
	}

	private drawPlayers(a: Snapshot, b: Snapshot, t: number, dt: number): void {
		const now = os.clock();
		const useB = t >= 0.5;
		for (let i = 0; i < this.players.size(); i++) {
			const v = this.players[i];
			const pa = a.players[i];
			const pb = b.players[i];
			if (v === undefined || pa === undefined || pb === undefined) continue;
			const cur = useB ? pb : pa;
			const snapped = distPx(pa, pb) > SNAP_DIST_PX;

			let x = cur.x;
			let y = cur.y;
			let z = cur.z;
			let st = cur.st;
			if (!snapped) {
				x = lerp(pa.x, pb.x, t);
				y = lerp(pa.y, pb.y, t);
				z = lerp(pa.z, pb.z, t);
				st = lerp(pa.st, pb.st, t);
				const fx = lerp(pa.fx, pb.fx, t);
				const fy = lerp(pa.fy, pb.fy, t);
				if (fx * fx + fy * fy > 1e-6) {
					const len = math.sqrt(fx * fx + fy * fy);
					v.fx = fx / len;
					v.fz = fy / len;
				}
			} else if (cur.fx * cur.fx + cur.fy * cur.fy > 1e-6) {
				const len = math.sqrt(cur.fx * cur.fx + cur.fy * cur.fy);
				v.fx = cur.fx / len;
				v.fz = cur.fy / len;
			}

			const foot = simToWorld(x, y, z);
			const act = cur.a;
			const av = v.avatar;
			v.foot = foot;
			v.act = act;
			v.look?.frame(dt, foot, new Vector3(v.fx, 0, v.fz));
			if (act === "hitstun") {
				if (v.hitSince < 0) v.hitSince = now;
			} else {
				v.hitSince = -1;
			}
			const stunned = act === "hitstun" && v.hitSince >= 0 && now - v.hitSince > STUN_STARS_AFTER;
			if (stunned && !v.stunned) this.mfx.stars(i);
			v.stunned = stunned;
			if (v.trails.size() > 0) {
				const on = now < v.trailUntil;
				if (on !== v.trailsOn) {
					v.trailsOn = on;
					setMatchTrails(v.trails, on);
				}
			}
			// The sword whirl spins the model (yaw override from the lord effects); the sim facing (v.fx / v.fz) stays as is.
			const spin = this.mfx.spin(i);
			const dirV = spin === 0 ? new Vector3(v.fx, 0, v.fz) : CFrame.Angles(0, spin, 0).VectorToWorldSpace(new Vector3(v.fx, 0, v.fz));
			if (av !== undefined) {
				const mo = this.mfx.mount(i, foot, new Vector3(v.fx, 0, v.fz), cur.sp);
				drawAvatar(av, foot, dirV.X, dirV.Z, act, now, mo?.cf, mo?.pose);
				// The lord is posed by Animator tracks (drawAvatar), so mirroring them onto the outfit body is enough.
				if (v.gear !== undefined) syncInfernoBody(v.gear);
				v.infernoFx?.frame(dt, foot, dirV, av.moving);
				v.weaponFx?.frame(dt, av.moving);
				v.head.CFrame = new CFrame(foot.add(new Vector3(0, v.height + 0.2, 0)));
				v.aura.CFrame = new CFrame(foot.add(new Vector3(0, v.height / 2, 0)));
			} else {
				const lying = act === "down";
				let lean = 0;
				if (act === "punch" || act === "tackle") lean = -0.35;
				else if (act === "dive") lean = -1.2;
				const shake = act === "hitstun" || act === "fear" ? math.sin(now * 40) * 0.35 : 0;

				const base = CFrame.lookAt(foot, foot.add(dirV)).mul(new CFrame(shake, 0, 0));
				const bodyLen = v.height - 1.8;
				const bodyCF = lying
					? base.mul(new CFrame(0, 0.8, 0)).mul(CFrame.Angles(math.pi / 2, 0, 0))
					: base.mul(CFrame.Angles(lean, 0, 0)).mul(new CFrame(0, 0.6 + bodyLen / 2, 0));
				v.body.CFrame = bodyCF;
				const spr = v.sprite;
				if (spr !== undefined) {
					v.head.CFrame = new CFrame(foot.add(new Vector3(0, spr.sheet.anchorY * spr.scale, 0)));
					drawSprite(spr, foot, v.fx, act, cur.sp, now);
				} else {
					v.head.CFrame = bodyCF.mul(new CFrame(0, bodyLen / 2 + 0.4, 0));
				}
				v.aura.CFrame = bodyCF;
			}
			const showAura = cur.sp !== "" && (av === undefined || cur.sp === "rampage");
			v.aura.Transparency = showAura ? (av === undefined ? 0.6 : 0.78) : 1;
			v.aura.Color = auraColour(cur.sp);
			v.glow.Enabled = cur.inv;
			v.shadow.CFrame = groundCF(foot.X, 0.08, foot.Z);
			v.ring.CFrame = groundCF(foot.X, 0.12, foot.Z);

			v.bar.update(st, dt);
		}
	}

	private drawBall(a: Snapshot, b: Snapshot, t: number): void {
		const bv = this.ball;
		if (bv === undefined) return;
		const cur = t < 0.5 ? a.ball : b.ball;
		const pa = a.ball;
		const pb = b.ball;
		let pos: Vector3;
		if (distPx(pa, pb) > SNAP_DIST_PX) {
			pos = simToWorld(cur.x, cur.y, cur.z);
		} else {
			pos = simToWorld(lerp(pa.x, pb.x, t), lerp(pa.y, pb.y, t), lerp(pa.z, pb.z, t));
		}
		const moved = pos.sub(this.lastBallPos).Magnitude;
		this.lastBallPos = pos;
		this.ballSpin += moved / BALL_R;

		const centre = new CFrame(pos.X, pos.Y + BALL_R, pos.Z).mul(CFrame.Angles(0, this.ballSpin, 0));
		bv.part.CFrame = centre;
		for (let i = 0; i < bv.patches.size(); i++) {
			bv.patches[i].CFrame = centre.mul(new CFrame(PATCH_OFFSETS[i]));
		}
		bv.shadow.CFrame = groundCF(pos.X, 0.08, pos.Z);
		bv.trail.Enabled = cur.special !== "";
		this.focusX = pos.X;
		this.focusZ = pos.Z;
	}

	private makePlayer(p: SetupPlayer, s: Setup): PlayerView {
		const country: Country = p.team === 0 ? s.home : s.away;
		const hex = TEAM_COLOUR[country];
		const gk = p.role === "GK";
		// 3D avatars share one base height (8.8 studs); body size only nudges it (S -7%, L +7%). Build differences come from the models.
		const AVATAR_SIZE_MUL: Record<string, number> = { S: 0.93, M: 1, L: 1.07 };
		const height = getAvatarTemplate(p.charId) !== undefined ? 8.8 * (AVATAR_SIZE_MUL[p.size] ?? 1) : SIZE_HEIGHT[p.size] ?? 5.5;
		const bodyLen = height - 1.8;
		const human = p.idx === s.humanIdx;

		const model = new Instance("Model");
		model.Name = `Player${p.idx}`;
		const body = makePart(model, "Body", Enum.PartType.Block, new Vector3(BODY_W, bodyLen, BODY_D), colourOf(hex, gk ? GK_SHADE : 1), 0);
		const head = makePart(model, "Head", Enum.PartType.Ball, new Vector3(HEAD_D, HEAD_D, HEAD_D), colourOf(hex, HEAD_SHADE), 0);
		const aura = makePart(model, "Aura", Enum.PartType.Ball, new Vector3(3.4, 3.4, 3.4), colourOf(0xffd700), 1);
		const shadow = makePart(model, "Shadow", Enum.PartType.Cylinder, new Vector3(0.1, 2.6, 2.6), colourOf(0x000000), 0.5);
		const ring = makePart(model, "Ring", Enum.PartType.Cylinder, new Vector3(0.12, 3.6, 3.6), colourOf(HUMAN_RING_COLOUR), human ? 0.3 : 1);

		let avatar: AvatarView | undefined;
		let look: LookFx | undefined;
		let gear: Folder | undefined;
		let infernoFx: InfernoMatchFx | undefined;
		let weaponFx: WeaponFx | undefined;
		const template = getAvatarTemplate(p.charId);
		if (template !== undefined) {
			avatar = makeAvatar(template, model, height, p.charId, colourOf(hex), p.weapon);
			// The lord's cosmetic gear (applied after makeAvatar scaled the model, so the parts are sized to the body). Without
			// a look (older server) the rank tier's latest parts are worn.
			const gearClass = p.lordClass !== undefined ? parseLordClass(p.lordClass) : undefined;
			const wear = p.look ?? (p.rankTier !== undefined ? lookForTier(p.rankTier) : undefined);
			if (p.outfit !== undefined) {
				// Full outfit replaces the rank gear: no cosmetic parts or look FX.
				if (gearClass !== undefined) applyLook(avatar.model, {}, gearClass);
				stripLordForOutfit(avatar.model);
				gear = new Instance("Folder");
				gear.Name = "OutfitGear";
				gear.Parent = model;
				equipInfernoArmor(avatar.model, gear, p.outfit, handModeFor(p.outfit));
				if (p.outfit === "inferno") infernoFx = createInfernoMatchFx(avatar.model, gear, this.actors);
				else if (p.outfit === "gale") infernoFx = createGaleFx(avatar.model, gear, this.actors);
				// The outfit's weapon (blade, spear or fan) with its pose and FX; it stands in for the lord's own, which is hidden.
				const weapon = weaponFor(p.outfit);
				if (weapon !== undefined) {
					// A blade or fan replaces the native punch / tackle clip.
					if (weapon.kind === "blade" || weapon.kind === "fan") avatar.noAttackClip = true;
					hideNativeWeapon(avatar.model);
					// Non-blade weapons keep the native attack clip (it plays on every attack), so the fan does not load its own cast clip.
					weaponFx = createWeaponFx(weapon, avatar.model, gear, this.actors, true);
				}
			} else if (wear !== undefined && gearClass !== undefined) {
				applyLook(avatar.model, wear, gearClass);
				look = createLookFx(avatar.model, wear, gearClass, human, p.name, height);
			}
			body.Transparency = 1;
			head.Transparency = 1;
			ring.Color = colourOf(human ? HUMAN_RING_COLOUR : hex);
			ring.Transparency = human ? 0.3 : 0.4;
		}

		let trails: Trail[] = [];
		// The blade lord's native weapon is hidden by its FX, so it gets no weapon trails.
		if (avatar !== undefined && weaponFx?.kind !== "blade" && weaponFx?.kind !== "fan") trails = initMatchWeapon(avatar.model, p.charId, avatar.root, p.weapon);

		const sheet = SPRITES[p.charId];
		let sprite: SpriteView | undefined;
		if (avatar === undefined && sheet !== undefined) {
			body.Transparency = 1;
			head.Transparency = 1;
			sprite = makeSprite(model, sheet);
		}

		const glow = new Instance("Highlight");
		glow.Name = "Glow";
		glow.FillColor = colourOf(0xffd700);
		glow.OutlineColor = colourOf(0xffd700);
		glow.FillTransparency = 0.6;
		glow.OutlineTransparency = 0;
		glow.Enabled = false;
		glow.Adornee = model;
		glow.Parent = model;

		// The lord (story) shows his rank and level over the head, with his player name in small type underneath.
		const rank = p.rankTier !== undefined ? rankByTier(p.rankTier) : undefined;
		const tag = new Instance("BillboardGui");
		tag.Name = "Tag";
		tag.Size = UDim2.fromOffset(130, rank !== undefined ? 52 : 40);
		tag.StudsOffset = new Vector3(0, 1.4, 0);
		tag.AlwaysOnTop = true;
		tag.Adornee = head;
		tag.Parent = head;

		const name = new Instance("TextLabel");
		name.Size = UDim2.fromOffset(130, 18);
		name.BackgroundTransparency = 1;
		name.Font = Enum.Font.GothamBlack;
		name.TextSize = 14;
		name.TextStrokeTransparency = 0;
		if (rank !== undefined) {
			name.Text = `${rank.name} Lv.${p.lordLevel ?? 1}`;
			name.TextColor3 = colourOf(0xffd700);
			name.TextStrokeColor3 = colourOf(0x000000);
		} else {
			name.Text = p.name;
			name.TextColor3 = colourOf(0xffffff);
			name.TextStrokeColor3 = colourOf(hex, 0.3);
		}
		name.Parent = tag;
		if (rank !== undefined) {
			const sub = new Instance("TextLabel");
			sub.Size = UDim2.fromOffset(130, 12);
			sub.Position = UDim2.fromOffset(0, 18);
			sub.BackgroundTransparency = 1;
			sub.Text = p.name;
			sub.TextColor3 = colourOf(0xffffff);
			sub.TextStrokeTransparency = 0;
			sub.TextStrokeColor3 = colourOf(0x000000);
			sub.Font = Enum.Font.GothamBold;
			sub.TextSize = 10;
			sub.Parent = tag;
		}

		const bar = makeStaminaBar(tag, colourOf(hex));
		bar.root.Visible = p.team === 0;
		if (rank !== undefined) bar.root.Position = new UDim2(0.5, 0, 0, 32);

		model.PrimaryPart = body;
		model.Parent = this.actors;
		return {
			model,
			body,
			head,
			aura,
			shadow,
			ring,
			glow,
			bar,
			height,
			fx: 1,
			fz: 0,
			sprite,
			avatar,
			foot: new Vector3(0, 0, 0),
			act: "normal",
			hitSince: -1,
			stunned: false,
			trails,
			trailsOn: false,
			trailUntil: 0,
			charId: p.charId,
			specialMode: p.specialMode ?? "",
			team: p.team,
			look,
			gear,
			infernoFx,
			weaponFx,
		};
	}

	private makeBall(): BallView {
		const part = makePart(this.actors, "Ball", Enum.PartType.Ball, new Vector3(BALL_R * 2, BALL_R * 2, BALL_R * 2), colourOf(0xf4f4f4), 0);
		const patches: Part[] = [];
		for (let i = 0; i < PATCH_OFFSETS.size(); i++) {
			patches.push(makePart(this.actors, `BallPatch${i}`, Enum.PartType.Ball, new Vector3(0.5, 0.5, 0.5), colourOf(0x222222), 0));
		}
		const shadow = makePart(this.actors, "BallShadow", Enum.PartType.Cylinder, new Vector3(0.1, 1.6, 1.6), colourOf(0x000000), 0.5);

		const a0 = new Instance("Attachment");
		a0.Position = new Vector3(0, 0.5, 0);
		a0.Parent = part;
		const a1 = new Instance("Attachment");
		a1.Position = new Vector3(0, -0.5, 0);
		a1.Parent = part;
		const trail = new Instance("Trail");
		trail.Attachment0 = a0;
		trail.Attachment1 = a1;
		trail.Lifetime = 0.3;
		trail.Color = new ColorSequence(colourOf(BALL_TRAIL_COLOUR));
		trail.Transparency = new NumberSequence(0.2);
		trail.Enabled = false;
		trail.Parent = part;

		this.lastBallPos = new Vector3(0, 0, 0);
		return { part, patches, shadow, trail };
	}
}
