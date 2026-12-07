import { COSMETICS, lookForTier, SLOT_NAME, SLOTS, type LookMap, type Slot } from "shared/cosmetics";
import { LORD_CLASS_INFO, type LordClass } from "shared/game/data";
import { LORD_CLASSES } from "shared/loadout";
import { getRemotes } from "shared/net";
import type { OutfitId } from "shared/outfits";
import { getProfileRemotes, type Profile } from "shared/profileTypes";
import { RANKS, rankByTier } from "shared/rank";
import { canPickOutfit } from "./outfitGate";
import { PART_ICON } from "./artIds";
import type { AttackVariant } from "./bladeAttack";
import { createGearTuner } from "./gearTuner";
import { button, frame, GOLD, text } from "./hud";
import { createPreviewStage, type Outfit } from "./previewStage";

const Input = game.GetService("UserInputService");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

const PANEL = Color3.fromRGB(21, 27, 38);
const BUTTON = Color3.fromRGB(49, 60, 79);
const SELECTED = Color3.fromRGB(121, 79, 32);
const POINTER = Enum.UserInputType;

interface Fit {
	id: string;
	depth: number;
	offsetY: number;
}

function fitFor(id: string | undefined): Fit | undefined {
	if (id === undefined) return undefined;
	const template = ReplicatedStorage.FindFirstChild("LookMeshes")?.FindFirstChild(id);
	if (template === undefined || !template.IsA("Model")) return undefined;
	const depth = template.GetAttribute("FitDepth");
	const offsetY = template.GetAttribute("FitOffsetY");
	return {
		id,
		depth: typeIs(depth, "number") ? depth : string.sub(id, 1, 6) === "chest_" ? 1.04 : 1.2,
		offsetY: typeIs(offsetY, "number") ? offsetY : string.sub(id, 1, 9) === "shoulder_" ? 0.38 : 0,
	};
}

function action(parent: Instance, title: string, size: UDim2, position: UDim2, onClick: () => void): TextButton {
	const control = button(parent, title, size, position, BUTTON);
	control.Activated.Connect(onClick);
	return control;
}

export function openLookPreview(playerGui: PlayerGui, onClose: () => void): (() => void) | undefined {
	if (!canPickOutfit() || Workspace.GetAttribute("ShowroomActive") === true) return undefined;

	const stage = createPreviewStage();
	const gui = new Instance("ScreenGui");
	gui.Name = "LookPreviewGui";
	gui.DisplayOrder = 50;
	gui.ResetOnSpawn = false;
	gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
	gui.Parent = playerGui;

	const hidden = new Map<ScreenGui, boolean>();
	const hide = (child: Instance): void => {
		if (child === gui || !child.IsA("ScreenGui") || hidden.has(child)) return;
		hidden.set(child, child.Enabled);
		child.Enabled = false;
	};
	const connections = [playerGui.ChildAdded.Connect((child) => {
		// Entrance effects create their own temporary banner after the preview opens.
		if (child.Name !== "LookFxBanner") hide(child);
	})];
	playerGui.GetChildren().forEach(hide);
	let closed = false;
	const close = (): void => {
		if (closed) return;
		closed = true;
		connections.forEach((connection) => connection.Disconnect());
		gearTuner.destroy();
		stage.destroy();
		gui.Destroy();
		for (const [screen, enabled] of hidden) {
			if (screen.Parent !== undefined) screen.Enabled = enabled;
		}
		onClose();
	};

	let slot: Slot = "helmet";
	let tier = 1;
	let lordClass: LordClass = LORD_CLASSES[0];
	let look = lookForTier(tier);
	let fit: Fit | undefined;
	let outfit: Outfit = "none";
	let running = false;
	let pointer: InputObject | undefined;
	let drag: ((x: number) => void) | undefined;
	// Ownership from the profile. An outfit you do not own still previews; only 穿上出戰 needs ownership. Studio owns all.
	let ownedOutfits: OutfitId[] = [];
	const ownsOutfit = (id: Outfit): boolean => {
		if (RunService.IsStudio() || id === "none") return true;
		return ownedOutfits.includes(id);
	};

	const startDrag = (input: InputObject, update: (x: number) => void): void => {
		if (pointer !== undefined || (input.UserInputType !== POINTER.MouseButton1 && input.UserInputType !== POINTER.Touch)) return;
		pointer = input;
		drag = update;
	};
	connections.push(Input.InputChanged.Connect((input) => {
		if (input === pointer || (pointer?.UserInputType === POINTER.MouseButton1 && input.UserInputType === POINTER.MouseMovement)) {
			drag?.(input.Position.X);
		}
	}));
	connections.push(Input.InputEnded.Connect((input) => {
		if (input !== pointer) return;
		pointer = undefined;
		drag = undefined;
	}));
	connections.push(Input.WindowFocusReleased.Connect(() => {
		pointer = undefined;
		drag = undefined;
	}));

	const dragArea = frame(gui, UDim2.fromScale(0.66, 0.8), UDim2.fromScale(0, 0.08), PANEL, 1);
	dragArea.Active = true;
	dragArea.InputBegan.Connect((input) => {
		let lastX = input.Position.X;
		startDrag(input, (x) => {
			stage.rotate(x - lastX);
			lastX = x;
		});
	});
	dragArea.InputChanged.Connect((input) => {
		if (input.UserInputType === POINTER.MouseWheel) stage.zoom(input.Position.Z);
	});

	const titleBar = frame(gui, UDim2.fromScale(0.65, 0.08), UDim2.fromScale(0, 0), PANEL, 0.1);
	const title = text(titleBar, "外觀試衣間", UDim2.fromScale(0.2, 0.66), UDim2.fromScale(0.02, 0.15));
	title.TextColor3 = GOLD;
	// Outfit toggles are mutually exclusive: pressing the active one returns to the original look.
	const toggleOutfit = (id: Outfit): void => {
		pointer = undefined;
		drag = undefined;
		outfit = outfit === id ? "none" : id;
		stage.setOutfit(outfit);
		refreshMode();
	};
	// Three preset buttons share the title row (the title is narrower so the row fits).
	const infernoButton = action(titleBar, "烈火戰神", UDim2.fromScale(0.13, 0.66), UDim2.fromScale(0.23, 0.15), () => toggleOutfit("inferno"));
	infernoButton.Name = "InfernoPreset";
	infernoButton.TextColor3 = GOLD;
	const lightningButton = action(titleBar, "閃電將軍", UDim2.fromScale(0.13, 0.66), UDim2.fromScale(0.37, 0.15), () => toggleOutfit("lightning"));
	lightningButton.Name = "LightningPreset";
	lightningButton.TextColor3 = GOLD;
	const galeButton = action(titleBar, "虎風將軍", UDim2.fromScale(0.13, 0.66), UDim2.fromScale(0.51, 0.15), () => toggleOutfit("gale"));
	galeButton.Name = "GalePreset";
	galeButton.TextColor3 = GOLD;
	// QA hook (Studio MCP can't click GUI): gui:SetAttribute("DebugOutfit", "lightning"|"inferno"|"gale"|"none"), ("DebugView", "front"|"side"|"back").
	gui.GetAttributeChangedSignal("DebugOutfit").Connect(() => {
		const id = gui.GetAttribute("DebugOutfit");
		if (id === "none" || id === "inferno" || id === "lightning" || id === "gale") {
			outfit = id;
			stage.setOutfit(outfit);
			refreshMode();
		}
	});
	gui.GetAttributeChangedSignal("DebugView").Connect(() => {
		const view = gui.GetAttribute("DebugView");
		if (view === "front" || view === "side" || view === "back") stage.setView(view);
	});
	// QA hook: gui:SetAttribute("DebugWeapon", "dragon_blade"|"thunder_spear"|"tiger_fan") swaps the weapon on the current outfit ("" or anything else = the outfit's own weapon).
	gui.GetAttributeChangedSignal("DebugWeapon").Connect(() => {
		const id = gui.GetAttribute("DebugWeapon");
		stage.setWeapon(typeIs(id, "string") && id !== "" ? id : undefined);
	});
	// QA hook: any change to ("DebugRefit") re-fits the current outfit gear from its templates.
	gui.GetAttributeChangedSignal("DebugRefit").Connect(() => {
		if (outfit === "none") return;
		const current = outfit;
		stage.refitOutfit();
		// Refit clears the gear that the outfit FX holds (helmet, shoulders), so re-equip to rebuild the FX.
		stage.setOutfit("none");
		stage.setOutfit(current);
	});
	action(titleBar, "離開（F8）", UDim2.fromScale(0.19, 0.66), UDim2.fromScale(0.79, 0.15), close);

	// Battle outfit: 穿上出戰 sends the previewed outfit ("none" takes it off) to the server (player attribute Outfit, session only).
	const OUTFIT_NAME: Record<Outfit, string> = { none: "無", inferno: "烈火將軍", lightning: "閃電將軍", gale: "虎風將軍" };
	const savedOutfit = game.GetService("Players").LocalPlayer.GetAttribute("Outfit");
	const equippedLabel = text(gui, `出戰外裝：${savedOutfit === "inferno" || savedOutfit === "lightning" || savedOutfit === "gale" ? OUTFIT_NAME[savedOutfit] : "無"}`, UDim2.fromScale(0.4, 0.04), UDim2.fromScale(0.01, 0.09));
	equippedLabel.TextColor3 = GOLD;
	equippedLabel.Name = "EquippedOutfit";
	const equip = (id: Outfit): void => {
		if (!ownsOutfit(id)) return;
		getRemotes().SetOutfit.FireServer(id);
		equippedLabel.Text = `出戰外裝：${OUTFIT_NAME[id]}`;
	};
	const equipButton = action(titleBar, "穿上出戰", UDim2.fromScale(0.12, 0.66), UDim2.fromScale(0.66, 0.15), () => equip(outfit));
	equipButton.Name = "EquipOutfit";
	equipButton.TextColor3 = GOLD;
	const unownedHint = text(gui, "預覽中，未擁有（可在營帳套裝頁取得）", UDim2.fromScale(0.4, 0.035), UDim2.fromScale(0.01, 0.135));
	unownedHint.TextColor3 = GOLD;
	unownedHint.Name = "UnownedHint";
	unownedHint.Visible = false;
	// QA hook: gui:SetAttribute("DebugEquip", "lightning"|"inferno"|"gale"|"none") equips that outfit for battle without clicking.
	gui.GetAttributeChangedSignal("DebugEquip").Connect(() => {
		const id = gui.GetAttribute("DebugEquip");
		if (id === "none" || id === "inferno" || id === "lightning" || id === "gale") equip(id);
	});

	const controls = frame(gui, UDim2.fromScale(0.65, 0.12), UDim2.fromScale(0, 0.88), PANEL, 0.1);
	const control = (index: number, label: string, callback: () => void): TextButton =>
		action(controls, label, UDim2.fromScale(0.1, 0.54), UDim2.fromScale(0.01 + index * 0.109, 0.08), callback);
	control(0, "正面", () => stage.setView("front"));
	control(1, "側面", () => stage.setView("side"));
	control(2, "背面", () => stage.setView("back"));
	control(3, "拉近", () => stage.zoom(1));
	control(4, "拉遠", () => stage.zoom(-1));
	const run = control(5, "跑步", () => {
		running = !running;
		stage.setRunning(running);
		run.Text = running ? "停下" : "跑步";
	});
	// QA hook: gui:SetAttribute("DebugRun", true|false) sets running the same way the 跑步 button does.
	gui.GetAttributeChangedSignal("DebugRun").Connect(() => {
		const value = gui.GetAttribute("DebugRun");
		if (!typeIs(value, "boolean")) return;
		running = value;
		stage.setRunning(running);
		run.Text = running ? "停下" : "跑步";
	});
	const entrance = control(6, "進場", () => { if (outfit !== "none" || look.entrance !== undefined) stage.play("entrance"); });
	const goal = control(7, "進球", () => { if (outfit !== "none" || look.goal !== undefined) stage.play("goal"); });
	control(8, "普攻", () => { if (outfit !== "none") stage.play("attack"); });
	// QA hooks: gui:SetAttribute("DebugPlay", "attack"|"entrance"|"goal") plays that effect (set to "" first to repeat the same one);
	// ("DebugAttackPhase", 0..1) freezes the attack animation at that phase, a negative number resumes it.
	gui.GetAttributeChangedSignal("DebugPlay").Connect(() => {
		const effect = gui.GetAttribute("DebugPlay");
		if (effect === "attack" || effect === "entrance" || effect === "goal") stage.play(effect);
	});
	// 招式 button above 普攻: cycles the attack keyframe animation A -> B -> C. QA hook: ("DebugAttackAnim", "A"|"B"|"C").
	const VARIANTS: AttackVariant[] = ["A", "B", "C"];
	let variantIndex = 1;
	const variantButton = action(gui, "招式 B", UDim2.fromScale(0.065, 0.045), UDim2.fromScale(0.573, 0.83), () => {
		variantIndex = (variantIndex + 1) % VARIANTS.size();
		setVariant(VARIANTS[variantIndex]);
	});
	variantButton.Name = "AttackVariant";
	function setVariant(variant: AttackVariant): void {
		variantIndex = VARIANTS.indexOf(variant);
		stage.attackVariant(variant);
		variantButton.Text = `招式 ${variant}`;
	}
	gui.GetAttributeChangedSignal("DebugAttackAnim").Connect(() => {
		const variant = gui.GetAttribute("DebugAttackAnim");
		if (variant === "A" || variant === "B" || variant === "C") setVariant(variant);
	});
	gui.GetAttributeChangedSignal("DebugAttackPhase").Connect(() => {
		const phase = gui.GetAttribute("DebugAttackPhase");
		stage.freezeAttack(typeIs(phase, "number") && phase >= 0 ? phase : undefined);
	});
	text(controls, "拖曳旋轉 · 滾輪縮放", UDim2.fromScale(0.98, 0.26), UDim2.fromScale(0.01, 0.68));
	// Outfit-only fitting panel on the right side (sidebar is hidden in outfit mode).
	const gearTuner = createGearTuner(gui, stage);

	const sidebar = frame(gui, UDim2.fromScale(0.34, 1), UDim2.fromScale(0.66, 0), PANEL, 0.03);
	const classButtons = LORD_CLASSES.map((cls, index) => action(sidebar, LORD_CLASS_INFO[cls].name,
		UDim2.fromScale(0.30, 0.055), UDim2.fromScale(0.025 + index * 0.325, 0.02), () => {
			lordClass = cls;
			refreshLook();
		}));
	const tierLabel = text(sidebar, "", UDim2.fromScale(0.52, 0.05), UDim2.fromScale(0.145, 0.09));
	tierLabel.TextColor3 = GOLD;
	const changeTier = (delta: number): void => {
		tier = math.clamp(tier + delta, 1, RANKS.size());
		look = lookForTier(tier);
		refreshParts(true);
	};
	action(sidebar, "−", UDim2.fromScale(0.12, 0.05), UDim2.fromScale(0.025, 0.09), () => changeTier(-1));
	action(sidebar, "＋", UDim2.fromScale(0.12, 0.05), UDim2.fromScale(0.665, 0.09), () => changeTier(1));
	action(sidebar, "隨機搭配", UDim2.fromScale(0.17, 0.05), UDim2.fromScale(0.805, 0.09), () => {
		look = {};
		for (const target of SLOTS) {
			const parts = COSMETICS.filter((part) => part.slot === target);
			look[target] = parts[math.random(0, parts.size())]?.id;
		}
		refreshParts(true);
	});

	const tabs = SLOTS.map((target, index) => action(sidebar, SLOT_NAME[target], UDim2.fromScale(0.18, 0.049),
		UDim2.fromScale(0.025 + (index % 5) * 0.195, 0.16 + math.floor(index / 5) * 0.058), () => {
			slot = target;
			refreshParts(true);
		}));
	const list = new Instance("ScrollingFrame");
	list.Position = UDim2.fromScale(0.025, 0.28);
	list.BackgroundTransparency = 1;
	list.BorderSizePixel = 0;
	list.CanvasSize = new UDim2();
	list.AutomaticCanvasSize = Enum.AutomaticSize.Y;
	list.ScrollingDirection = Enum.ScrollingDirection.Y;
	list.ScrollBarThickness = 5;
	list.Parent = sidebar;
	const layout = new Instance("UIListLayout");
	layout.Padding = new UDim(0, 5);
	layout.SortOrder = Enum.SortOrder.LayoutOrder;
	layout.Parent = list;
	const rows: { button: TextButton; id?: string }[] = [];
	let shownSlot: Slot | undefined;

	const fitPanel = frame(sidebar, UDim2.fromScale(0.95, 0.25), UDim2.fromScale(0.025, 0.74), PANEL, 0);
	const slider = (key: "depth" | "offsetY", label: string, top: number, min: number, max: number): ((value: number) => void) => {
		const caption = text(fitPanel, "", UDim2.fromScale(1, 0.16), UDim2.fromScale(0, top));
		const track = frame(fitPanel, UDim2.fromScale(0.9, 0.13), UDim2.fromScale(0.05, top + 0.17), BUTTON, 0);
		track.Active = true;
		const thumb = frame(track, UDim2.fromScale(0.04, 1), new UDim2(), GOLD, 0);
		thumb.AnchorPoint = new Vector2(0.5, 0);
		const showValue = (value: number): void => {
			caption.Text = `${label}  ${string.format("%.2f", value)}`;
			thumb.Position = UDim2.fromScale(math.clamp((value - min) / (max - min), 0, 1), 0);
		};
		track.InputBegan.Connect((input) => {
			if (fit === undefined) return;
			const editing = fit;
			const update = (x: number): void => {
				if (fit !== editing || track.AbsoluteSize.X <= 0) return;
				const ratio = math.clamp((x - track.AbsolutePosition.X) / track.AbsoluteSize.X, 0, 1);
				const value = math.round((min + ratio * (max - min)) * 100) / 100;
				if (editing[key] === value) return;
				editing[key] = value;
				showValue(value);
				stage.setLook(look, lordClass, { ...editing });
			};
			startDrag(input, update);
			if (pointer === input) update(input.Position.X);
		});
		return showValue;
	};
	const showDepth = slider("depth", "厚度 FitDepth", 0.01, 0.25, 3);
	const showOffset = slider("offsetY", "高度 FitOffsetY", 0.34, -1, 1.5);
	const copy = action(fitPanel, "複製數值至輸出", UDim2.fromScale(0.9, 0.23), UDim2.fromScale(0.05, 0.72), () => {
		if (fit === undefined) return;
		print(`local model = game.ReplicatedStorage.LookMeshes:FindFirstChild("${fit.id}")\nmodel:SetAttribute("FitDepth", ${fit.depth})\nmodel:SetAttribute("FitOffsetY", ${fit.offsetY})`);
		copy.Text = "已印到輸出視窗";
	});

	function refreshLook(): void {
		LORD_CLASSES.forEach((cls, index) => classButtons[index].BackgroundColor3 = lordClass === cls ? SELECTED : BUTTON);
		refreshMode();
		stage.setLook(look, lordClass, fit !== undefined ? { ...fit } : undefined);
	}

	function refreshMode(): void {
		const armored = outfit !== "none";
		const width = armored ? 1 : 0.65;
		sidebar.Visible = !armored;
		gearTuner.setVisible(armored && RunService.IsStudio()); // dev tuning tool: Studio only
		titleBar.Size = UDim2.fromScale(width, 0.08);
		controls.Size = UDim2.fromScale(width, 0.12);
		dragArea.Size = UDim2.fromScale(armored ? 1 : 0.66, 0.8);
		unownedHint.Visible = !ownsOutfit(outfit);
		title.Text = outfit === "inferno" ? "烈火戰神" : outfit === "lightning" ? "閃電將軍" : outfit === "gale" ? "虎風將軍" : "外觀試衣間";
		infernoButton.Text = outfit === "inferno" ? "返回原搭配" : "烈火戰神";
		infernoButton.BackgroundColor3 = outfit === "inferno" ? SELECTED : BUTTON;
		lightningButton.Text = outfit === "lightning" ? "返回原搭配" : "閃電將軍";
		lightningButton.BackgroundColor3 = outfit === "lightning" ? SELECTED : BUTTON;
		galeButton.Text = outfit === "gale" ? "返回原搭配" : "虎風將軍";
		galeButton.BackgroundColor3 = outfit === "gale" ? SELECTED : BUTTON;
		entrance.BackgroundTransparency = armored || look.entrance !== undefined ? 0.15 : 0.65;
		goal.BackgroundTransparency = armored || look.goal !== undefined ? 0.15 : 0.65;
	}

	function refreshParts(resetScroll: boolean): void {
		const currentId = look[slot];
		if (fit?.id !== currentId) fit = fitFor(currentId);
		fitPanel.Visible = fit !== undefined;
		list.Size = UDim2.fromScale(0.95, fit === undefined ? 0.7 : 0.45);
		if (fit !== undefined) {
			showDepth(fit.depth);
			showOffset(fit.offsetY);
			copy.Text = "複製數值至輸出";
		}
		tierLabel.Text = `階級 ${tier} · ${rankByTier(tier).name}`;
		SLOTS.forEach((target, index) => tabs[index].BackgroundColor3 = target === slot ? SELECTED : BUTTON);
		if (shownSlot !== slot) {
			shownSlot = slot;
			rows.forEach((row) => row.button.Destroy());
			rows.clear();
			const addRow = (label: string, id?: string): void => {
				const row = action(list, "", new UDim2(1, -8, 0, 42), new UDim2(), () => {
					look = { ...look, [slot]: id };
					refreshParts(false);
				});
				row.LayoutOrder = rows.size();
				rows.push({ button: row, id });
				const icon = id !== undefined ? PART_ICON[id] : undefined;
				if (icon !== undefined) {
					const image = new Instance("ImageLabel");
					image.BackgroundTransparency = 1;
					image.Image = icon;
					image.Size = UDim2.fromOffset(36, 36);
					image.Position = UDim2.fromOffset(5, 3);
					image.Parent = row;
				}
				const caption = text(row, label, new UDim2(1, -52, 0, 27), UDim2.fromOffset(46, 7));
				caption.TextXAlignment = Enum.TextXAlignment.Left;
			};
			addRow("不穿");
			for (const cosmetic of COSMETICS) {
				if (cosmetic.slot === slot) addRow(cosmetic.name, cosmetic.id);
			}
		}
		rows.forEach((row) => row.button.BackgroundColor3 = currentId === row.id ? SELECTED : BUTTON);
		if (resetScroll) list.CanvasPosition = Vector2.zero;
		refreshLook();
	}

	// Ownership: read the profile once, then follow ProfileChanged (a purchase or an unlock while the preview is open).
	const profileRemotes = getProfileRemotes();
	const applyProfile = (p: Profile): void => {
		ownedOutfits = p.outfits.owned;
		if (!closed) refreshMode();
	};
	connections.push(profileRemotes.ProfileChanged.OnClientEvent.Connect((p: unknown) => applyProfile(p as Profile)));
	task.spawn(() => {
		const [ok, result] = pcall(() => profileRemotes.GetProfile.InvokeServer());
		if (ok && !closed) applyProfile(result as Profile);
	});

	refreshParts(true);
	return close;
}
