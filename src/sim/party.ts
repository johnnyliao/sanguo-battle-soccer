/**
 * 組隊狀態機（純邏輯，不讀時鐘）。時間 now 由呼叫端以秒傳入。
 * 玩家以數字 userId 識別；隊伍成員依加入順序排列，隊長也在 members 內。
 */

import { len } from './num';

/** 每隊最多人數。 */
export const PARTY_MAX = 5;
/** 邀請有效秒數。 */
export const INVITE_TTL = 30;

export interface Party {
  id: number;
  leader: number;
  /** 依加入順序，隊長也在內。 */
  members: number[];
}

export interface Invite {
  from: number;
  to: number;
  partyId: number;
  /** 過期時間（秒）；expires <= now 即過期。 */
  expires: number;
}

export interface PartyState {
  parties: Party[];
  invites: Invite[];
  nextId: number;
}

export type PartyErr =
  | 'self'
  | 'busy'
  | 'not_leader'
  | 'full'
  | 'no_invite'
  | 'expired'
  | 'not_member'
  | 'not_in_party';

export type PartyResult = { ok: true } | { ok: false; err: PartyErr };

export function newPartyState(): PartyState {
  return { parties: [], invites: [], nextId: 1 };
}

function hasMember(p: Party, uid: number): boolean {
  return p.members.some((m) => m === uid);
}

/** 玩家所在的隊伍（單人隊伍也算，例如剛發出邀請的隊長）。 */
export function partyOf(s: PartyState, uid: number): Party | undefined {
  for (const p of s.parties) {
    if (hasMember(p, uid)) return p;
  }
  return undefined;
}

/** 依物件身分移除邀請（Roblox 端不支援 splice）。 */
function removeInvite(s: PartyState, inv: Invite): void {
  s.invites = s.invites.filter((x) => x !== inv);
}

function findInviteIndex(s: PartyState, from: number, to: number): number {
  for (let i = 0; i < len(s.invites); i++) {
    const inv = s.invites[i];
    if (inv.from === from && inv.to === to) return i;
  }
  return -1;
}

/** 解散隊伍：移除隊伍本身與其上的所有待處理邀請。 */
function disband(s: PartyState, party: Party): void {
  s.parties = s.parties.filter((p) => p !== party);
  s.invites = s.invites.filter((inv) => inv.partyId !== party.id);
}

/** 把 uid 從隊伍移除：丟掉他發出的邀請，隊長離開則轉給最早加入者，剩 1 人以下則解散。 */
function removeMember(s: PartyState, party: Party, uid: number): void {
  s.invites = s.invites.filter((inv) => inv.from !== uid);
  party.members = party.members.filter((m) => m !== uid);
  if (len(party.members) <= 1) {
    disband(s, party);
    return;
  }
  if (party.leader === uid) party.leader = party.members[0];
}

/** from 邀請 to 入隊。若 from 尚無隊伍，會先建立以 from 為隊長的隊伍。 */
export function invite(s: PartyState, from: number, to: number, now: number): PartyResult {
  if (from === to) return { ok: false, err: 'self' };
  if (partyOf(s, to) !== undefined) return { ok: false, err: 'busy' };

  let party = partyOf(s, from);
  if (party !== undefined) {
    if (party.leader !== from) return { ok: false, err: 'not_leader' };
    if (len(party.members) >= PARTY_MAX) return { ok: false, err: 'full' };
  } else {
    party = { id: s.nextId, leader: from, members: [from] };
    s.parties.push(party);
    s.nextId += 1;
  }

  const existing = findInviteIndex(s, from, to);
  if (existing >= 0) {
    s.invites[existing].expires = now + INVITE_TTL;
  } else {
    s.invites.push({ from, to, partyId: party.id, expires: now + INVITE_TTL });
  }
  return { ok: true };
}

/** to 接受 from 的邀請並加入 from 的隊伍。 */
export function accept(s: PartyState, to: number, from: number, now: number): PartyResult {
  const idx = findInviteIndex(s, from, to);
  if (idx < 0) return { ok: false, err: 'no_invite' };
  const inv = s.invites[idx];
  if (inv.expires <= now) {
    removeInvite(s, inv);
    return { ok: false, err: 'expired' };
  }
  if (partyOf(s, to) !== undefined) return { ok: false, err: 'busy' };

  const party = partyOf(s, from);
  if (party === undefined || party.id !== inv.partyId || party.leader !== from) {
    removeInvite(s, inv);
    return { ok: false, err: 'no_invite' };
  }
  if (len(party.members) >= PARTY_MAX) return { ok: false, err: 'full' };

  party.members.push(to);
  s.invites = s.invites.filter((x) => x.to !== to);
  return { ok: true };
}

/** to 拒絕 from 的邀請。 */
export function decline(s: PartyState, to: number, from: number): PartyResult {
  const idx = findInviteIndex(s, from, to);
  if (idx < 0) return { ok: false, err: 'no_invite' };
  removeInvite(s, s.invites[idx]);
  return { ok: true };
}

/** uid 離開自己的隊伍。 */
export function leave(s: PartyState, uid: number): PartyResult {
  const party = partyOf(s, uid);
  if (party === undefined) return { ok: false, err: 'not_in_party' };
  removeMember(s, party, uid);
  return { ok: true };
}

/** 隊長踢除隊員 target。 */
export function kick(s: PartyState, leader: number, target: number): PartyResult {
  const party = partyOf(s, leader);
  if (party === undefined || party.leader !== leader) return { ok: false, err: 'not_leader' };
  if (target === leader || !hasMember(party, target)) return { ok: false, err: 'not_member' };
  removeMember(s, party, target);
  return { ok: true };
}

/**
 * 移除過期邀請（expires <= now），並清掉只剩隊長且沒有待處理邀請的隊伍。
 * 回傳被移除的過期邀請。
 */
export function expireInvites(s: PartyState, now: number): Invite[] {
  const expired = s.invites.filter((inv) => inv.expires <= now);
  s.invites = s.invites.filter((inv) => inv.expires > now);
  const stale = s.parties.filter(
    (p) => len(p.members) <= 1 && !s.invites.some((inv) => inv.partyId === p.id),
  );
  for (const p of stale) disband(s, p);
  return expired;
}
