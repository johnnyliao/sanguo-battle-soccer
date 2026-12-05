// 組隊 UI（客戶端）：鄰近玩家頭上的「邀請組隊」提示、頂部的邀請卡、左側的隊伍面板、頂部的提示訊息。
// 隊伍狀態由伺服器擁有；這裡只顯示伺服器傳來的資料，並送出 PartyCommand。
import { getPartyRemotes, type PartyCommandMsg, type PartyInviteView, type PartyMemberView, type PartyUpdateMsg } from "shared/partyNet";
import { ART5 } from "./artIds";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const TweenService = game.GetService("TweenService");
const Workspace = game.GetService("Workspace");

const GOLD = Color3.fromRGB(240, 190, 80);
const DARK = Color3.fromRGB(26, 22, 30);
const ROW = Color3.fromRGB(40, 36, 48);
const MY_ROW = Color3.fromRGB(96, 74, 30);
const TEXT = Color3.fromRGB(255, 245, 225);
const SUBTEXT = Color3.fromRGB(200, 190, 170);
const GREEN = Color3.fromRGB(0x3a, 0x8a, 0x4a);
const GREY = Color3.fromRGB(90, 90, 100);
const RED = Color3.fromRGB(150, 40, 24);

const MAX_PARTY = 5;
const PANEL_W = 220;
const CARD_W = 340;
const CARD_H = 92;
const TOAST_W = 420;
const TOAST_MAX = 3;
const TOAST_SECONDS = 3;
const TOAST_FADE = 0.6;
/** 視窗高度低於這個值就縮小 UI（手機橫向）。 */
const BASE_VIEW_H = 720;
const MIN_UI_SCALE = 0.6;
const PROMPT_DISTANCE = 12;
/** 等角色的 HumanoidRootPart 出現的秒數。 */
const ROOT_WAIT = 10;

function corner(parent: GuiObject, radius: number): void {
	const c = new Instance("UICorner");
	c.CornerRadius = new UDim(0, radius);
	c.Parent = parent;
}

function gold(parent: GuiObject, thickness: number): void {
	const s = new Instance("UIStroke");
	s.Color = GOLD;
	s.Thickness = thickness;
	s.Parent = parent;
}

/** 底板：有美術圖就用圖（放在最前面，文字加在後面會蓋在圖上），否則深色底＋金框。 */
function decorate(frame: Frame, art: string): void {
	corner(frame, 8);
	if (art !== "") {
		frame.BackgroundTransparency = 1;
		const img = new Instance("ImageLabel");
		img.Name = "Bg";
		img.BackgroundTransparency = 1;
		img.Size = UDim2.fromScale(1, 1);
		img.ScaleType = Enum.ScaleType.Stretch;
		img.Image = art;
		img.Parent = frame;
	} else {
		frame.BackgroundColor3 = DARK;
		frame.BackgroundTransparency = 0.1;
		gold(frame, 2);
	}
}

function makeLabel(parent: Instance, text: string, size: UDim2, pos: UDim2, textSize: number, color: Color3 = TEXT): TextLabel {
	const l = new Instance("TextLabel");
	l.BackgroundTransparency = 1;
	l.Size = size;
	l.Position = pos;
	l.Font = Enum.Font.GothamBold;
	l.TextSize = textSize;
	l.TextColor3 = color;
	l.TextXAlignment = Enum.TextXAlignment.Left;
	l.TextTruncate = Enum.TextTruncate.AtEnd;
	l.Text = text;
	l.Parent = parent;
	return l;
}

function makeButton(parent: Instance, text: string, size: UDim2, pos: UDim2, color: Color3, onClick: () => void): TextButton {
	const b = new Instance("TextButton");
	b.Size = size;
	b.Position = pos;
	b.BackgroundColor3 = color;
	b.Font = Enum.Font.GothamBold;
	b.TextSize = 14;
	b.TextColor3 = TEXT;
	b.Text = text;
	b.AutoButtonColor = true;
	corner(b, 6);
	b.Activated.Connect(onClick);
	b.Parent = parent;
	return b;
}

interface InviteEntry {
	card: Frame;
	countdown: TextLabel;
	deadline: number;
}

/** 啟動組隊 UI：只在大廳功能開啟時由 main.client.ts 呼叫。 */
export function startPartyUi(): void {
	const player = Players.LocalPlayer;
	const playerGui = player.WaitForChild("PlayerGui") as PlayerGui;

	// 伺服器的遠端事件在 task.spawn 裡等待，送出函式於連線後才換成真的。
	let send: (msg: PartyCommandMsg) => void = () => {};
	let members: PartyMemberView[] = [];

	const gui = new Instance("ScreenGui");
	gui.Name = "PartyUi";
	gui.ResetOnSpawn = false;
	// 在 HUD（10）、動作列（12）、教學（15）之上，全螢幕選單（20）之下。
	gui.DisplayOrder = 18;
	gui.Parent = playerGui;

	const scales: UIScale[] = [];
	const addScale = (parent: GuiObject): void => {
		const u = new Instance("UIScale");
		u.Parent = parent;
		scales.push(u);
	};

	// 左側隊伍面板：垂直置中；內容放在 body，重建時只清 body 裡的元件，底板圖保留。
	const panel = new Instance("Frame");
	panel.Name = "PartyRoster";
	panel.AnchorPoint = new Vector2(0, 0.5);
	panel.Position = new UDim2(0, 12, 0.5, 0);
	panel.Size = UDim2.fromOffset(PANEL_W, 0);
	panel.AutomaticSize = Enum.AutomaticSize.Y;
	panel.Visible = false;
	decorate(panel, ART5.party_panel);
	panel.Parent = gui;
	addScale(panel);

	const body = new Instance("Frame");
	body.BackgroundTransparency = 1;
	body.Size = new UDim2(1, 0, 0, 0);
	body.AutomaticSize = Enum.AutomaticSize.Y;
	body.Parent = panel;
	const bodyLayout = new Instance("UIListLayout");
	bodyLayout.SortOrder = Enum.SortOrder.LayoutOrder;
	bodyLayout.Padding = new UDim(0, 4);
	bodyLayout.Parent = body;
	const bodyPad = new Instance("UIPadding");
	bodyPad.PaddingLeft = new UDim(0, 8);
	bodyPad.PaddingRight = new UDim(0, 8);
	bodyPad.PaddingTop = new UDim(0, 8);
	bodyPad.PaddingBottom = new UDim(0, 8);
	bodyPad.Parent = body;

	// 頂部堆疊容器：提示訊息在上，邀請卡在下。
	const stack = (name: string, y: number, width: number, gap: number): Frame => {
		const f = new Instance("Frame");
		f.Name = name;
		f.BackgroundTransparency = 1;
		f.AnchorPoint = new Vector2(0.5, 0);
		f.Position = new UDim2(0.5, 0, 0, y);
		f.Size = UDim2.fromOffset(width, 0);
		f.AutomaticSize = Enum.AutomaticSize.Y;
		const l = new Instance("UIListLayout");
		l.SortOrder = Enum.SortOrder.LayoutOrder;
		l.HorizontalAlignment = Enum.HorizontalAlignment.Center;
		l.Padding = new UDim(0, gap);
		l.Parent = f;
		f.Parent = gui;
		addScale(f);
		return f;
	};
	const toastBox = stack("Toasts", 8, TOAST_W, 4);
	const cardBox = stack("Invites", 110, CARD_W, 8);

	// 依視窗高度縮放（手機橫向較小）。
	const applyScale = (): void => {
		const cam = Workspace.CurrentCamera;
		const viewH = cam === undefined ? BASE_VIEW_H : cam.ViewportSize.Y;
		const s = math.clamp(viewH / BASE_VIEW_H, MIN_UI_SCALE, 1);
		for (const u of scales) u.Scale = s;
	};
	const bindCamera = (): void => {
		const cam = Workspace.CurrentCamera;
		if (cam !== undefined) cam.GetPropertyChangedSignal("ViewportSize").Connect(applyScale);
		applyScale();
	};
	bindCamera();
	Workspace.GetPropertyChangedSignal("CurrentCamera").Connect(bindCamera);

	const inMatch = (): boolean => player.GetAttribute("InMatch") === true;
	const inParty = (uid: number): boolean => members.some((m) => m.userId === uid);

	// ── 提示訊息（頂部，最多 3 則，3 秒後淡出）──
	let toastSeq = 0;
	let toasts: TextLabel[] = [];
	const removeToast = (t: TextLabel): void => {
		toasts = toasts.filter((x) => x !== t);
		t.Destroy();
	};
	const showToast = (text: string): void => {
		if (toasts.size() >= TOAST_MAX) removeToast(toasts[0]);
		const t = new Instance("TextLabel");
		t.Size = UDim2.fromOffset(TOAST_W, 28);
		t.BackgroundColor3 = DARK;
		t.BackgroundTransparency = 0.2;
		t.Font = Enum.Font.GothamBold;
		t.TextSize = 18;
		t.TextColor3 = TEXT;
		t.Text = text;
		corner(t, 6);
		toastSeq += 1;
		t.LayoutOrder = toastSeq;
		t.Parent = toastBox;
		toasts.push(t);
		task.delay(TOAST_SECONDS - TOAST_FADE, () => {
			if (t.Parent === undefined) return;
			TweenService.Create(t, new TweenInfo(TOAST_FADE), { BackgroundTransparency: 1, TextTransparency: 1 }).Play();
		});
		task.delay(TOAST_SECONDS, () => removeToast(t));
	};

	// ── 邀請卡（頂部，堆疊）──
	const invites = new Map<number, InviteEntry>();
	let cardSeq = 0;
	const removeInvite = (from: number): void => {
		const e = invites.get(from);
		if (e === undefined) return;
		e.card.Destroy();
		invites.delete(from);
	};
	const createInvite = (inv: PartyInviteView, now: number): void => {
		const from = inv.from;
		const card = new Instance("Frame");
		card.Name = `Invite_${from}`;
		card.Size = UDim2.fromOffset(CARD_W, CARD_H);
		decorate(card, ART5.party_invite);
		cardSeq += 1;
		card.LayoutOrder = cardSeq;
		card.Parent = cardBox;
		addScale(card);

		makeLabel(card, `${inv.fromName} 邀請你組隊`, new UDim2(1, -24, 0, 22), UDim2.fromOffset(12, 8), 18);
		const countdown = makeLabel(card, `${math.ceil(inv.expiresIn)} 秒後失效`, new UDim2(1, -24, 0, 18), UDim2.fromOffset(12, 32), 14, SUBTEXT);
		makeButton(card, "接受", new UDim2(0.5, -18, 0, 24), new UDim2(0, 12, 1, -32), GREEN, () => {
			send({ op: "accept", target: from });
		});
		makeButton(card, "拒絕", new UDim2(0.5, -18, 0, 24), new UDim2(0.5, 6, 1, -32), GREY, () => {
			send({ op: "decline", target: from });
		});
		invites.set(from, { card, countdown, deadline: now + inv.expiresIn });
	};
	const applyInvites = (list: PartyInviteView[]): void => {
		const now = os.clock();
		const alive = new Set<number>();
		for (const inv of list) {
			alive.add(inv.from);
			const e = invites.get(inv.from);
			if (e !== undefined) {
				// 伺服器給的是剩餘秒數，以它為準重新計時。
				e.deadline = now + inv.expiresIn;
			} else {
				createInvite(inv, now);
			}
		}
		const gone: number[] = [];
		for (const [from] of invites) {
			if (!alive.has(from)) gone.push(from);
		}
		for (const from of gone) removeInvite(from);
	};
	// 本地倒數：歸零就移除卡片。
	RunService.Heartbeat.Connect(() => {
		const now = os.clock();
		const expired: number[] = [];
		for (const [from, e] of invites) {
			const left = e.deadline - now;
			if (left <= 0) expired.push(from);
			else e.countdown.Text = `${math.ceil(left)} 秒後失效`;
		}
		for (const from of expired) removeInvite(from);
	});

	// ── 隊伍面板 ──
	const refreshRoster = (): void => {
		for (const c of body.GetChildren()) {
			if (c.IsA("GuiObject")) c.Destroy();
		}
		const show = members.size() > 0 && !inMatch();
		panel.Visible = show;
		if (!show) return;

		const uid = player.UserId;
		const iAmLeader = members.some((m) => m.userId === uid && m.isLeader);
		const title = makeLabel(body, `隊伍 (${members.size()}/${MAX_PARTY})`, new UDim2(1, 0, 0, 24), UDim2.fromOffset(0, 0), 18, GOLD);
		title.LayoutOrder = 0;

		members.forEach((m, i) => {
			const row = new Instance("Frame");
			row.Name = "Row";
			row.Size = new UDim2(1, 0, 0, 40);
			row.BackgroundColor3 = m.userId === uid ? MY_ROW : ROW;
			row.BackgroundTransparency = 0.2;
			corner(row, 6);
			row.LayoutOrder = i + 1;
			row.Parent = body;

			if (m.isLeader) {
				if (ART5.party_leader !== "") {
					const icon = new Instance("ImageLabel");
					icon.BackgroundTransparency = 1;
					icon.Size = UDim2.fromOffset(18, 18);
					icon.Position = UDim2.fromOffset(6, 11);
					icon.Image = ART5.party_leader;
					icon.Parent = row;
				} else {
					makeLabel(row, "★", UDim2.fromOffset(20, 24), UDim2.fromOffset(4, 8), 18, GOLD);
				}
			}
			const cls = m.className !== undefined ? ` ${m.className}` : "";
			makeLabel(row, m.name, new UDim2(1, -124, 0, 18), UDim2.fromOffset(30, 4), 16);
			makeLabel(row, `Lv.${m.level}${cls}`, new UDim2(1, -124, 0, 14), UDim2.fromOffset(30, 22), 12, SUBTEXT);

			if (m.userId === uid) {
				makeButton(row, "離隊", UDim2.fromOffset(56, 22), new UDim2(1, -62, 0.5, -11), RED, () => {
					send({ op: "leave" });
				});
			} else if (iAmLeader) {
				const target = m.userId;
				makeButton(row, "踢", UDim2.fromOffset(40, 22), new UDim2(1, -46, 0.5, -11), GREY, () => {
					send({ op: "kick", target });
				});
			}
		});
	};

	// ── 鄰近玩家的「邀請組隊」提示（本地 ProximityPrompt，掛在對方的 HumanoidRootPart）──
	const prompts = new Map<number, ProximityPrompt>();
	const syncPrompts = (): void => {
		for (const [uid, p] of prompts) {
			p.Enabled = !inMatch() && !inParty(uid);
		}
	};
	const dropPrompt = (uid: number): void => {
		const p = prompts.get(uid);
		if (p === undefined) return;
		p.Destroy();
		prompts.delete(uid);
	};
	const attachPrompt = (other: Player): void => {
		const uid = other.UserId;
		dropPrompt(uid);
		const ch = other.Character;
		if (ch === undefined) return;
		task.spawn(() => {
			const hrp = ch.WaitForChild("HumanoidRootPart", ROOT_WAIT) as BasePart | undefined;
			if (hrp === undefined || other.Character !== ch) return;
			dropPrompt(uid);
			const prompt = new Instance("ProximityPrompt");
			prompt.ActionText = "邀請組隊";
			prompt.ObjectText = other.DisplayName;
			prompt.MaxActivationDistance = PROMPT_DISTANCE;
			prompt.RequiresLineOfSight = false;
			prompt.KeyboardKeyCode = Enum.KeyCode.F;
			prompt.Triggered.Connect(() => {
				if (inMatch()) return;
				send({ op: "invite", target: uid });
			});
			prompt.Parent = hrp;
			prompts.set(uid, prompt);
			prompt.Enabled = !inMatch() && !inParty(uid);
		});
	};
	const watch = (p: Player): void => {
		if (p === player) return;
		p.CharacterAdded.Connect(() => attachPrompt(p));
		p.CharacterRemoving.Connect(() => dropPrompt(p.UserId));
		attachPrompt(p);
	};
	for (const p of Players.GetPlayers()) watch(p);
	Players.PlayerAdded.Connect(watch);
	Players.PlayerRemoving.Connect((p) => dropPrompt(p.UserId));

	player.GetAttributeChangedSignal("InMatch").Connect(() => {
		refreshRoster();
		syncPrompts();
	});

	// ── 連線遠端事件（等伺服器建立後才接）──
	task.spawn(() => {
		const remotes = getPartyRemotes();
		send = (msg: PartyCommandMsg) => remotes.PartyCommand.FireServer(msg);
		remotes.PartyUpdate.OnClientEvent.Connect((raw: unknown) => {
			const msg = raw as PartyUpdateMsg;
			members = msg.members;
			applyInvites(msg.invites);
			refreshRoster();
			syncPrompts();
		});
		remotes.PartyNotice.OnClientEvent.Connect((text: unknown) => {
			showToast(text as string);
		});
	});
}
