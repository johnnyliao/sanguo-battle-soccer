// Ball indicator: when the ball is off-screen, a gold arrow at the screen edge points toward it, with the distance in
// metres beside it. Same edge-band idea as offscreenArrow.ts (that one points at the human player). Only shown while
// main.client.ts reports a live match; the renderer also hides it during PK, full time and the showroom.
const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");
const UserInputService = game.GetService("UserInputService");

/** Studs to metres for the distance label. */
const METRES_PER_STUD = 0.28;
/** HUD sizes are authored for this viewport height; short phone screens scale down to MIN_SCALE. */
const REF_HEIGHT = 720;
const MIN_SCALE = 0.7;
/** Inset rectangle the arrow stays in (px at REF_HEIGHT). Top clears the scoreboard, bottom the touch buttons. */
const MARGIN_SIDE = 70;
const MARGIN_TOP = 120;
const MARGIN_BOTTOM = 60;
const MARGIN_BOTTOM_TOUCH = 170;
const ARROW_PX = 40;
const GAP_PX = 8;
const LABEL_W = 120;
const LABEL_H = 30;
const LABEL_TEXT_PX = 22;
const LABEL_EDGE_PAD = 4;
const GOLD = Color3.fromRGB(255, 210, 58);
const WHITE = Color3.fromRGB(255, 255, 255);
const BLACK = Color3.fromRGB(0, 0, 0);

interface IndicatorParts {
	gui: ScreenGui;
	arrow: Frame;
	label: TextLabel;
}

let parts: IndicatorParts | undefined;
let shownMetres = -1;

/** One bar of the arrow; position and size are fractions of the arrow's box. */
function addBar(parent: Frame, x: number, y: number, length: number, rot: number, color: Color3, z: number, grow: number): void {
	const bar = new Instance("Frame");
	bar.AnchorPoint = new Vector2(0.5, 0.5);
	bar.Position = UDim2.fromScale(x, y);
	bar.Size = UDim2.fromScale(length + grow, 0.18 + grow);
	bar.Rotation = rot;
	bar.BackgroundColor3 = color;
	bar.BorderSizePixel = 0;
	bar.ZIndex = z;
	bar.Active = false;
	bar.Parent = parent;
}

function ensureParts(): IndicatorParts {
	if (parts !== undefined) return parts;
	const playerGui = Players.LocalPlayer.WaitForChild("PlayerGui") as PlayerGui;
	const gui = new Instance("ScreenGui");
	gui.Name = "BallIndicator";
	gui.IgnoreGuiInset = true;
	gui.ResetOnSpawn = false;
	gui.DisplayOrder = 5;
	gui.Enabled = false;
	gui.Parent = playerGui;

	const arrow = new Instance("Frame");
	arrow.Name = "Arrow";
	arrow.BackgroundTransparency = 1;
	arrow.AnchorPoint = new Vector2(0.5, 0.5);
	arrow.Active = false;
	// Drawn from bars (pointing right), not a glyph: the fonts lack arrow symbols. Black bars below give the outline.
	for (const [color, z, grow] of [[BLACK, 1, 0.12], [GOLD, 2, 0]] as Array<[Color3, number, number]>) {
		addBar(arrow, 0.48, 0.5, 0.86, 0, color, z, grow);
		addBar(arrow, 0.725, 0.275, 0.76, 45, color, z, grow);
		addBar(arrow, 0.725, 0.725, 0.76, -45, color, z, grow);
	}
	arrow.Parent = gui;

	const label = new Instance("TextLabel");
	label.Name = "Distance";
	label.BackgroundTransparency = 1;
	label.AnchorPoint = new Vector2(0.5, 0.5);
	label.Font = Enum.Font.GothamBold;
	label.Text = "";
	label.TextColor3 = WHITE;
	label.TextStrokeTransparency = 0.2;
	label.TextStrokeColor3 = BLACK;
	label.Active = false;
	label.Parent = gui;

	parts = { gui, arrow, label };
	return parts;
}

/**
 * Per frame, after the camera is updated. ballPos = the ball's world position (studs), selfPos = the local player's
 * drawn foot position (studs); the distance is the horizontal (XZ) gap between them.
 */
export function updateBallIndicator(ballPos: Vector3, selfPos: Vector3): void {
	const cam = Workspace.CurrentCamera;
	if (cam === undefined) {
		hideBallIndicator();
		return;
	}
	const p = ensureParts();

	const vs = cam.ViewportSize;
	const W = vs.X;
	const H = vs.Y;
	const k = math.clamp(H / REF_HEIGHT, MIN_SCALE, 1);
	const [sp] = cam.WorldToViewportPoint(ballPos);
	const inFront = sp.Z > 0;
	if (inFront && sp.X >= 0 && sp.X <= W && sp.Y >= 0 && sp.Y <= H) {
		hideBallIndicator();
		return;
	}

	// Direction from the screen centre toward the ball. Behind the camera the projection is mirrored, so flip it.
	const cx = W / 2;
	const cy = H / 2;
	let dx = sp.X - cx;
	let dy = sp.Y - cy;
	if (!inFront) {
		dx = -dx;
		dy = -dy;
	}
	let len = math.sqrt(dx * dx + dy * dy);
	if (len < 1e-6) {
		dx = 0;
		dy = -1;
		len = 1;
	}
	dx /= len;
	dy /= len;

	// Walk from the centre along the direction until the first edge of the inset rectangle.
	const bottom = (UserInputService.TouchEnabled ? MARGIN_BOTTOM_TOUCH : MARGIN_BOTTOM) * k;
	const minX = MARGIN_SIDE * k;
	const maxX = W - minX;
	const minY = MARGIN_TOP * k;
	const maxY = H - bottom;
	let t = math.huge;
	if (dx > 0) t = math.min(t, (maxX - cx) / dx);
	else if (dx < 0) t = math.min(t, (minX - cx) / dx);
	if (dy > 0) t = math.min(t, (maxY - cy) / dy);
	else if (dy < 0) t = math.min(t, (minY - cy) / dy);
	const ex = cx + dx * t;
	const ey = cy + dy * t;

	// The arrow points right at 0; Roblox rotation is clockwise in degrees, which matches atan2 on a y-down screen.
	const arrowPx = ARROW_PX * k;
	p.arrow.Size = UDim2.fromOffset(arrowPx, arrowPx);
	p.arrow.Rotation = math.deg(math.atan2(dy, dx));
	p.arrow.Position = UDim2.fromOffset(ex, ey);

	// Distance: horizontal gap in studs, converted to metres. Text is only written when the number changes.
	const ddx = ballPos.X - selfPos.X;
	const ddz = ballPos.Z - selfPos.Z;
	const metres = math.floor(math.sqrt(ddx * ddx + ddz * ddz) * METRES_PER_STUD + 0.5);
	if (metres !== shownMetres) {
		shownMetres = metres;
		p.label.Text = `${metres} 公尺`;
	}

	// Label sits on the screen-centre side of the arrow, unrotated, clamped to stay fully on-screen.
	const lw = LABEL_W * k;
	const lh = LABEL_H * k;
	p.label.Size = UDim2.fromOffset(lw, lh);
	p.label.TextSize = math.floor(LABEL_TEXT_PX * k);
	const reach = (ARROW_PX * k) / 2 + GAP_PX * k + math.abs(dx) * (lw / 2) + math.abs(dy) * (lh / 2);
	const lx = math.clamp(ex - dx * reach, lw / 2 + LABEL_EDGE_PAD, W - lw / 2 - LABEL_EDGE_PAD);
	const ly = math.clamp(ey - dy * reach, lh / 2 + LABEL_EDGE_PAD, H - lh / 2 - LABEL_EDGE_PAD);
	p.label.Position = UDim2.fromOffset(lx, ly);

	p.gui.Enabled = true;
}

/** Hides the indicator (lobby, menus, PK, full time, leaving a match). Cheap to call every frame. */
export function hideBallIndicator(): void {
	if (parts !== undefined) parts.gui.Enabled = false;
}
