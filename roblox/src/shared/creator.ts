// The creator's own Roblox account(s). The server gives them every item at each load (server/profile.ts applyCreatorGrant), so
// anything added to the item tables later is theirs too. UserIds come from the engine, so a client cannot claim to be one.
const CREATOR_USER_IDS: number[] = [9485349596];

export function isCreator(player: Player): boolean {
	return CREATOR_USER_IDS.includes(player.UserId);
}
