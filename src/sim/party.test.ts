import { describe, expect, it } from 'vitest';
import {
  INVITE_TTL,
  PARTY_MAX,
  accept,
  decline,
  expireInvites,
  invite,
  kick,
  leave,
  newPartyState,
  partyOf,
  type PartyState,
} from './party';

/** 讓 uid 1 組隊、邀請並讓 2..n 加入，回傳狀態（now 固定為 0）。 */
function partyOfSize(n: number): PartyState {
  const s = newPartyState();
  for (let uid = 2; uid <= n; uid++) {
    expect(invite(s, 1, uid, 0)).toEqual({ ok: true });
    expect(accept(s, uid, 1, 0)).toEqual({ ok: true });
  }
  return s;
}

describe('party', () => {
  it('invite + accept 成功加入隊伍', () => {
    const s = newPartyState();
    expect(invite(s, 1, 2, 0)).toEqual({ ok: true });
    expect(partyOf(s, 1)?.members).toEqual([1]);
    expect(accept(s, 2, 1, 5)).toEqual({ ok: true });
    const p = partyOf(s, 2);
    expect(p?.leader).toBe(1);
    expect(p?.members).toEqual([1, 2]);
    expect(partyOf(s, 1)).toBe(p);
    expect(s.invites).toEqual([]);
  });

  it('不能邀請自己', () => {
    const s = newPartyState();
    expect(invite(s, 1, 1, 0)).toEqual({ ok: false, err: 'self' });
  });

  it('對方已在隊伍中則 busy', () => {
    const s = partyOfSize(2);
    expect(invite(s, 3, 2, 0)).toEqual({ ok: false, err: 'busy' });
    expect(invite(s, 2, 1, 0)).toEqual({ ok: false, err: 'busy' });
  });

  it('非隊長不能邀請 (not_leader)', () => {
    const s = partyOfSize(3);
    expect(invite(s, 2, 4, 0)).toEqual({ ok: false, err: 'not_leader' });
  });

  it('滿 5 人後邀請與接受都回 full', () => {
    const s = partyOfSize(PARTY_MAX);
    expect(invite(s, 1, 6, 0)).toEqual({ ok: false, err: 'full' });

    const t = newPartyState();
    expect(invite(t, 1, 9, 0)).toEqual({ ok: true });
    for (let uid = 2; uid <= PARTY_MAX; uid++) {
      expect(invite(t, 1, uid, 0)).toEqual({ ok: true });
      expect(accept(t, uid, 1, 0)).toEqual({ ok: true });
    }
    expect(accept(t, 9, 1, 0)).toEqual({ ok: false, err: 'full' });
  });

  it('過期邀請 accept 回 expired 並移除', () => {
    const s = newPartyState();
    expect(invite(s, 1, 2, 0)).toEqual({ ok: true });
    expect(accept(s, 2, 1, INVITE_TTL)).toEqual({ ok: false, err: 'expired' });
    expect(s.invites).toEqual([]);
    expect(partyOf(s, 2)).toBeUndefined();
  });

  it('拒絕邀請後移除；再拒絕回 no_invite', () => {
    const s = newPartyState();
    invite(s, 1, 2, 0);
    expect(decline(s, 2, 1)).toEqual({ ok: true });
    expect(s.invites).toEqual([]);
    expect(decline(s, 2, 1)).toEqual({ ok: false, err: 'no_invite' });
    expect(accept(s, 2, 1, 0)).toEqual({ ok: false, err: 'no_invite' });
  });

  it('重複邀請會刷新過期時間', () => {
    const s = newPartyState();
    invite(s, 1, 2, 0);
    invite(s, 1, 2, 20);
    expect(s.invites.length).toBe(1);
    expect(s.invites[0].expires).toBe(20 + INVITE_TTL);
    expect(accept(s, 2, 1, INVITE_TTL + 1)).toEqual({ ok: true });
  });

  it('隊長離開：由最早加入的隊員接任', () => {
    const s = partyOfSize(4);
    expect(leave(s, 1)).toEqual({ ok: true });
    const p = partyOf(s, 2);
    expect(p?.leader).toBe(2);
    expect(p?.members).toEqual([2, 3, 4]);
  });

  it('剩 2 人時有人離開則解散隊伍', () => {
    const s = partyOfSize(2);
    expect(leave(s, 2)).toEqual({ ok: true });
    expect(partyOf(s, 1)).toBeUndefined();
    expect(s.parties).toEqual([]);
  });

  it('隊伍解散時一併移除待處理邀請', () => {
    const s = partyOfSize(2);
    expect(invite(s, 1, 3, 0)).toEqual({ ok: true });
    expect(leave(s, 2)).toEqual({ ok: true });
    expect(s.invites).toEqual([]);
  });

  it('離開者發出的邀請會被移除', () => {
    const s = partyOfSize(3);
    expect(invite(s, 2, 4, 0)).toEqual({ ok: false, err: 'not_leader' });
    // 隊長 1 發出的邀請在 1 離開時被移除
    expect(invite(s, 1, 5, 0)).toEqual({ ok: true });
    expect(leave(s, 1)).toEqual({ ok: true });
    expect(s.invites.some((inv) => inv.from === 1)).toBe(false);
  });

  it('未在隊伍中離開回 not_in_party', () => {
    const s = newPartyState();
    expect(leave(s, 1)).toEqual({ ok: false, err: 'not_in_party' });
  });

  it('kick：非隊長 not_leader、踢自己或非隊員 not_member、成功踢除', () => {
    const s = partyOfSize(3);
    expect(kick(s, 2, 3)).toEqual({ ok: false, err: 'not_leader' });
    expect(kick(s, 1, 1)).toEqual({ ok: false, err: 'not_member' });
    expect(kick(s, 1, 9)).toEqual({ ok: false, err: 'not_member' });
    expect(kick(s, 1, 3)).toEqual({ ok: true });
    expect(partyOf(s, 3)).toBeUndefined();
    expect(partyOf(s, 2)?.members).toEqual([1, 2]);
  });

  it('kick 剩 1 人時解散隊伍', () => {
    const s = partyOfSize(2);
    expect(kick(s, 1, 2)).toEqual({ ok: true });
    expect(s.parties).toEqual([]);
  });

  it('expireInvites 移除過期邀請並清掉無人加入的隊伍', () => {
    const s = newPartyState();
    invite(s, 1, 2, 0);
    invite(s, 3, 4, 10);
    const removed = expireInvites(s, INVITE_TTL);
    expect(removed.map((inv) => inv.to)).toEqual([2]);
    expect(s.invites.map((inv) => inv.to)).toEqual([4]);
    expect(partyOf(s, 1)).toBeUndefined();
    expect(partyOf(s, 3)).toBeDefined();
    expect(expireInvites(s, INVITE_TTL + 10)).toHaveLength(1);
    expect(s.parties).toEqual([]);
    expect(s.invites).toEqual([]);
  });

  it('expireInvites 不動已有成員的隊伍', () => {
    const s = partyOfSize(2);
    expect(expireInvites(s, 1000)).toEqual([]);
    expect(partyOf(s, 1)?.members).toEqual([1, 2]);
  });

  it('接受邀請會清掉同一對象的其他邀請', () => {
    const s = newPartyState();
    invite(s, 1, 5, 0);
    invite(s, 3, 5, 0);
    expect(s.invites.length).toBe(2);
    expect(accept(s, 5, 1, 1)).toEqual({ ok: true });
    expect(s.invites).toEqual([]);
    expect(accept(s, 5, 3, 1)).toEqual({ ok: false, err: 'no_invite' });
  });
});
