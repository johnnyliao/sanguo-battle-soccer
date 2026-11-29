const ReplicatedStorage = game.GetService("ReplicatedStorage");

function part(avatar: Model, name: string): BasePart | undefined {
	const child = avatar.FindFirstChild(name);
	return child?.IsA("BasePart") ? child : undefined;
}

function stripScripts(clone: BasePart): void {
	for (const child of clone.GetChildren()) {
		if (
			child.IsA("Script") || child.IsA("LocalScript") || child.IsA("ModuleScript") ||
			child.IsA("Weld") || child.IsA("WeldConstraint") || child.IsA("Motor6D")
		) {
			child.Destroy();
		}
	}
}

function fitTemplate(template: MeshPart, avatar: Model, gear: Folder): void {
	const bodyName = template.GetAttribute("Body");
	if (!typeIs(bodyName, "string")) return;
	const body = part(avatar, bodyName);
	if (body === undefined) return;

	const offsetAttr = template.GetAttribute("Offset");
	const offset = typeIs(offsetAttr, "Vector3") ? offsetAttr : Vector3.zero;
	const rotAttr = template.GetAttribute("Rot");
	const rot = typeIs(rotAttr, "Vector3") ? rotAttr : Vector3.zero;
	const scaleAttr = template.GetAttribute("Scale");

	const clone = template.Clone();
	stripScripts(clone);
	clone.Anchored = false;
	clone.CanCollide = false;
	clone.CanTouch = false;
	clone.CanQuery = false;
	clone.Massless = true;
	clone.CastShadow = true;
	if (typeIs(scaleAttr, "Vector3")) clone.Size = scaleAttr.mul(body.Size);

	const relative = new CFrame(offset.mul(body.Size)).mul(
		CFrame.Angles(math.rad(rot.X), math.rad(rot.Y), math.rad(rot.Z)),
	);
	clone.CFrame = body.CFrame.mul(relative);
	const weld = new Instance("Weld");
	weld.Part0 = body;
	weld.Part1 = clone;
	weld.C0 = relative;
	weld.Parent = clone;
	clone.Name = `InfernoMesh_${template.Name}`;
	clone.Parent = gear;
}

export function equipInfernoArmor(avatar: Model, gear: Folder): void {
	const meshes = ReplicatedStorage.FindFirstChild("LookMeshes");
	const set = meshes?.FindFirstChild("inferno_set");
	if (set === undefined) {
		warn("[烈火戰神] 找不到 LookMeshes.inferno_set");
		return;
	}
	for (const descendant of set.GetDescendants()) {
		if (descendant.IsA("MeshPart")) fitTemplate(descendant, avatar, gear);
	}
	equipInfernoBody(avatar, gear);
}

/**
 * Full armoured body: a clone of the AI-generated R15 rig (LookMeshes.inferno_body, skinned, AnimationConstraint joints)
 * replaces the lord's visible body. Each frame `syncInfernoBody` copies the lord's root and mirrors its playing animation
 * tracks, so the armour bends with the pose instead of rigid shells clipping at the joints.
 */
interface BodyLink {
	body: Model;
	root: BasePart;
	lordRoot: BasePart;
	lordAnimator: Animator;
	animator: Animator;
	tracks: Map<string, AnimationTrack>;
	rootLift: number;
	hidden: { part: BasePart; previous: number }[];
}
const bodies = new Map<Folder, BodyLink>();

export function equipInfernoBody(avatar: Model, gear: Folder): void {
	const template = ReplicatedStorage.FindFirstChild("LookMeshes")?.FindFirstChild("inferno_body");
	const humanoid = avatar.FindFirstChildOfClass("Humanoid");
	const lordAnimator = humanoid?.FindFirstChildOfClass("Animator");
	const lordRoot = part(avatar, "HumanoidRootPart");
	const head = part(avatar, "Head");
	if (!template?.IsA("Model") || humanoid === undefined || lordAnimator === undefined || lordRoot === undefined || head === undefined) {
		warn("[烈火戰神] 找不到 LookMeshes.inferno_body 或主公骨架");
		return;
	}
	const templateHeight = template.GetAttribute("Height");
	const templateRootToFoot = template.GetAttribute("RootToFoot");
	if (!typeIs(templateHeight, "number") || !typeIs(templateRootToFoot, "number")) return;
	const lordRootToFoot = humanoid.HipHeight + lordRoot.Size.Y / 2;
	const lordHeight = head.Position.Y + head.Size.Y / 2 - (lordRoot.Position.Y - lordRootToFoot);
	const k = lordHeight / templateHeight;
	const body = template.Clone();
	body.Name = "InfernoBody";
	body.ScaleTo(k);
	// Keep the rig's own Humanoid (+ HumanoidRigDescription) so Roblox retargets the lord's standard R15 clips onto
	// this R15+ rig (clavicles, chest bone, A-pose mesh). An AnimationController plays them raw and the arms flail.
	const bodyHumanoid = body.FindFirstChildOfClass("Humanoid");
	const animatorHost: Instance = bodyHumanoid ?? new Instance("AnimationController", body);
	const animator = animatorHost.FindFirstChildOfClass("Animator") ?? new Instance("Animator");
	animator.Parent = animatorHost;
	const root = body.FindFirstChild("HumanoidRootPart");
	if (!root?.IsA("BasePart")) {
		body.Destroy();
		return;
	}
	const hidden: { part: BasePart; previous: number }[] = [];
	// Keep the lord's own blocky hands (dyed black by the preview base) instead of the oversized AI gauntlets:
	// better proportions, and weapons grip the native R15 hands.
	// A black copy of the lord's hand is welded to the armour's wrist joint (rig attachments aligned).
	for (const side of ["Left", "Right"]) {
		const gauntlet = body.FindFirstChild(`${side}Hand`);
		const forearm = body.FindFirstChild(`${side}LowerArm`);
		const lordHand = avatar.FindFirstChild(`${side}Hand`);
		if (!gauntlet?.IsA("BasePart") || !forearm?.IsA("BasePart") || !lordHand?.IsA("BasePart")) continue;
		gauntlet.Transparency = 1;
		// Anchor to the forearm's wrist joint: the AI gauntlet's own wrist point sits inside its oversized glove.
		const bodyWrist = forearm.FindFirstChild(`${side}WristRigAttachment`);
		const lordWrist = lordHand.FindFirstChild(`${side}WristRigAttachment`);
		const hand = lordHand.Clone();
		hand.ClearAllChildren();
		hand.Name = `InfernoHand${side}`;
		hand.Color = Color3.fromRGB(18, 16, 18);
		hand.Material = Enum.Material.Metal;
		hand.Anchored = false;
		hand.CanCollide = false;
		hand.CanQuery = false;
		hand.CanTouch = false;
		hand.Massless = true;
		hand.LocalTransparencyModifier = 0;
		// Tunables on the template: HandScale (number) shrinks the hand; HandOffset (Vector3, studs in wrist space,
		// X mirrored for the left hand) nudges it out of the gauntlet cuff.
		const scaleAttr = template.GetAttribute("HandScale");
		const handScale = typeIs(scaleAttr, "number") ? scaleAttr : 0.75;
		const offsetAttr = template.GetAttribute("HandOffset");
		const nudge = (typeIs(offsetAttr, "Vector3") ? offsetAttr : new Vector3(0, -0.18, 0.07)).mul(k);
		const mirrored = side === "Left" ? new Vector3(-nudge.X, nudge.Y, nudge.Z) : nudge;
		hand.Size = lordHand.Size.mul(handScale);
		const wristInHand = lordWrist?.IsA("Attachment")
			? new CFrame(lordWrist.Position.mul(handScale)).mul(lordWrist.CFrame.Rotation)
			: new CFrame();
		const offset = bodyWrist?.IsA("Attachment")
			? bodyWrist.CFrame.mul(new CFrame(mirrored)).mul(wristInHand.Inverse())
			: new CFrame();
		hand.CFrame = forearm.CFrame.mul(offset);
		const weld = new Instance("Weld");
		weld.Part0 = forearm;
		weld.Part1 = hand;
		weld.C0 = offset;
		weld.Parent = hand;
		hand.Parent = body;
	}
	for (const child of avatar.GetChildren()) {
		if (child.IsA("BasePart") && child !== lordRoot) {
			hidden.push({ part: child, previous: child.LocalTransparencyModifier });
			child.LocalTransparencyModifier = 1;
		}
	}
	const link: BodyLink = {
		body, root, lordRoot, lordAnimator, animator, tracks: new Map(), hidden,
		rootLift: templateRootToFoot * k - lordRootToFoot,
	};
	root.CFrame = lordRoot.CFrame.mul(new CFrame(0, link.rootLift, 0));
	body.Parent = gear;
	bodies.set(gear, link);
	syncInfernoBody(gear);
}

export function syncInfernoBody(gear: Folder): void {
	const link = bodies.get(gear);
	if (link === undefined) return;
	link.root.CFrame = link.lordRoot.CFrame.mul(new CFrame(0, link.rootLift, 0));
	const live = new Set<string>();
	for (const track of link.lordAnimator.GetPlayingAnimationTracks()) {
		const id = track.Animation?.AnimationId;
		if (id === undefined || track.Animation === undefined) continue;
		live.add(id);
		let mirror = link.tracks.get(id);
		if (mirror === undefined) {
			mirror = link.animator.LoadAnimation(track.Animation);
			link.tracks.set(id, mirror);
		}
		if (!mirror.IsPlaying) mirror.Play(0, 1, 0);
		mirror.AdjustSpeed(0);
		mirror.TimePosition = track.TimePosition;
		mirror.AdjustWeight(math.max(track.WeightCurrent, 0.001), 0);
	}
	for (const [id, mirror] of link.tracks) {
		if (!live.has(id) && mirror.IsPlaying) mirror.Stop(0);
	}
}

export function releaseInfernoBody(gear: Folder): void {
	const link = bodies.get(gear);
	if (link === undefined) return;
	bodies.delete(gear);
	for (const entry of link.hidden) entry.part.LocalTransparencyModifier = entry.previous;
	link.body.Destroy();
}

export function refitInfernoArmor(avatar: Model, gear: Folder): void {
	releaseInfernoBody(gear);
	gear.ClearAllChildren();
	equipInfernoArmor(avatar, gear);
}
