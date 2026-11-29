import { COSMETICS, lookForTier, SLOT_NAME, SLOTS, type LookMap, type Slot } from "shared/cosmetics";
import { LORD_CLASS_INFO, type LordClass } from "shared/game/data";
import { LORD_CLASSES } from "shared/loadout";
import { RANKS, rankByTier } from "shared/rank";
import { PART_ICON } from "./artIds";
import { button, frame, GOLD, text } from "./hud";
import { createPreviewStage } from "./previewStage";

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
	if (!RunService.IsStudio() || Workspace.GetAttribute("ShowroomActive") === true) return undefined;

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
	let inferno = false;
	let running = false;
	let pointer: InputObject | undefined;
	let drag: ((x: number) => void) | undefined;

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
	const title = text(titleBar, "外觀試衣間", UDim2.fromScale(0.27, 0.66), UDim2.fromScale(0.02, 0.15));
	title.TextColor3 = GOLD;
	const infernoButton = action(titleBar, "烈火戰神", UDim2.fromScale(0.24, 0.66), UDim2.fromScale(0.38, 0.15), () => {
		pointer = undefined;
		drag = undefined;
		inferno = !inferno;
		stage.setInferno(inferno);
		refreshMode();
	});
	infernoButton.Name = "InfernoPreset";
	infernoButton.TextColor3 = GOLD;
	action(titleBar, "離開（F8）", UDim2.fromScale(0.19, 0.66), UDim2.fromScale(0.79, 0.15), close);

	const controls = frame(gui, UDim2.fromScale(0.65, 0.12), UDim2.fromScale(0, 0.88), PANEL, 0.1);
	const control = (index: number, label: string, callback: () => void): TextButton =>
		action(controls, label, UDim2.fromScale(0.114, 0.54), UDim2.fromScale(0.012 + index * 0.123, 0.08), callback);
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
	const entrance = control(6, "進場", () => { if (inferno || look.entrance !== undefined) stage.play("entrance"); });
	const goal = control(7, "進球", () => { if (inferno || look.goal !== undefined) stage.play("goal"); });
	text(controls, "拖曳旋轉 · 滾輪縮放", UDim2.fromScale(0.98, 0.26), UDim2.fromScale(0.01, 0.68));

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
		const width = inferno ? 1 : 0.65;
		sidebar.Visible = !inferno;
		titleBar.Size = UDim2.fromScale(width, 0.08);
		controls.Size = UDim2.fromScale(width, 0.12);
		dragArea.Size = UDim2.fromScale(inferno ? 1 : 0.66, 0.8);
		title.Text = inferno ? "烈火戰神" : "外觀試衣間";
		infernoButton.Text = inferno ? "返回原搭配" : "烈火戰神";
		infernoButton.BackgroundColor3 = inferno ? SELECTED : BUTTON;
		entrance.BackgroundTransparency = inferno || look.entrance !== undefined ? 0.15 : 0.65;
		goal.BackgroundTransparency = inferno || look.goal !== undefined ? 0.15 : 0.65;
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

	refreshParts(true);
	return close;
}
