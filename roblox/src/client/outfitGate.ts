/** Client side of the battle-outfit ownership gate: the same rule as the server's canWearOutfit (match.server.ts). */
const RunService = game.GetService("RunService");
const Players = game.GetService("Players");

/**
 * True in Studio, or in a user-owned place when the local player is the place owner. Only decides which UI to show;
 * the server (SetOutfit remote) still makes the real decision.
 */
export function canPickOutfit(): boolean {
	if (RunService.IsStudio()) return true;
	return game.CreatorType === Enum.CreatorType.User && Players.LocalPlayer.UserId === game.CreatorId;
}
