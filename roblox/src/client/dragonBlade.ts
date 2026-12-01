/** Dragon flame broadsword (LookMeshes.inferno_weapon) held in the inferno outfit's right hand. */
const ReplicatedStorage = game.GetService("ReplicatedStorage");

function vectorAttr(source: Instance, name: string, fallback: Vector3): Vector3 {
	const value = source.GetAttribute(name);
	return typeIs(value, "Vector3") ? value : fallback;
}

/** Removes the component of `vector` along the unit vector `axis`, then normalises. */
function orthogonal(vector: Vector3, axis: Vector3): Vector3 {
	return vector.sub(axis.mul(vector.Dot(axis))).Unit;
}

/**
 * Clones the blade into `gear`, welded to InfernoHandRight so it follows the animated hand. Returns the blade (so
 * the caller can hang effects on it) or undefined when the template or the hand is missing.
 *
 * Template attributes (fractions of Size in part-local space): GripOffset, BladeDir (unit, grip to tip), EdgeDir (unit,
 * toward the cutting edge), BladeStart, BladeEnd. Tunables read on every equip: HoldOffset (studs, hand-local, default
 * (0,-0.05,0)) and HoldRot (degrees, extra rotation around the grip, default (0,0,0)).
 *
 * Hand-local axes assumption: the hand hangs along -Y and "forward" is -Z. The blade points forward and slightly down
 * (0,-0.35,-1) with its edge down; if it looks off in Studio, tune HoldOffset / HoldRot on the template.
 */
export function attachDragonBlade(gear: Instance): BasePart | undefined {
	const template = ReplicatedStorage.FindFirstChild("LookMeshes")?.FindFirstChild("inferno_weapon");
	const hand = gear.FindFirstChild("InfernoHandRight", true);
	if (template === undefined || !template.IsA("BasePart") || hand === undefined || !hand.IsA("BasePart")) return undefined;

	const blade = template.Clone();
	blade.Name = "InfernoDragonBlade";
	blade.ClearAllChildren();
	blade.Anchored = false;
	blade.Massless = true;
	blade.CanCollide = false;
	blade.CanQuery = false;
	blade.CanTouch = false;

	// Grip frame in blade-local space: origin at the grip centre, axes (blade direction, edge direction, their cross).
	const grip = blade.Size.mul(vectorAttr(template, "GripOffset", new Vector3(0.3458, -0.3466, 0)));
	const bladeDir = vectorAttr(template, "BladeDir", new Vector3(-0.8184, 0.5747, -0.0003)).Unit;
	const edgeDir = orthogonal(vectorAttr(template, "EdgeDir", new Vector3(-0.5746, -0.8183, 0.0138)), bladeDir);
	const gripFrame = CFrame.fromMatrix(grip, bladeDir, edgeDir, bladeDir.Cross(edgeDir));

	// Hold frame in hand-local space: blade forward and slightly down, edge down, then HoldRot around the grip.
	const holdDir = new Vector3(0, -0.35, -1).Unit;
	const holdEdge = orthogonal(new Vector3(0, -1, 0), holdDir);
	const holdOffset = vectorAttr(template, "HoldOffset", new Vector3(0, -0.05, 0));
	const holdRot = vectorAttr(template, "HoldRot", Vector3.zero);
	const holdFrame = CFrame.fromMatrix(holdOffset, holdDir, holdEdge, holdDir.Cross(holdEdge))
		.mul(CFrame.Angles(math.rad(holdRot.X), math.rad(holdRot.Y), math.rad(holdRot.Z)));

	blade.CFrame = hand.CFrame.mul(holdFrame).mul(gripFrame.Inverse());
	const weld = new Instance("Weld");
	weld.Name = "InfernoBladeWeld";
	weld.Part0 = hand;
	weld.Part1 = blade;
	weld.C0 = holdFrame;
	weld.C1 = gripFrame;
	weld.Parent = blade;
	blade.Parent = gear;
	return blade;
}
