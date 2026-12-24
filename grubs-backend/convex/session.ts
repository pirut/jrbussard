/* Sign-in state. The password itself is checked in passwords.ts (Node). */
import { v } from 'convex/values';
import { internalMutation, internalQuery, mutation, query } from './_generated/server';
import { findSession, jrMutation } from './lib';
import { sha256 } from './crypto';

export const SESSION_MS = 60 * 24 * 3600_000;
const WINDOW_MS = 15 * 60_000;
export const MAX_PER_CLIENT = 8;
export const MAX_OVERALL = 120;
const MAX_DEVICES = 20;

/* Safe for anyone: whether a password exists, and whether this token works. */
export const check = query({
  args: { token: v.optional(v.string()) },
  returns: v.union(v.literal('unset'), v.literal('out'), v.literal('in')),
  handler: async (ctx, { token }) => {
    if (!(await ctx.db.query('password').first())) return 'unset';
    return token && (await findSession(ctx, token)) ? 'in' : 'out';
  },
});

export const signOut = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, { token }) => {
    const s = await findSession(ctx, token);
    if (s) await ctx.db.delete(s._id);
    return null;
  },
});

export const signOutEverywhere = jrMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    for (const s of await ctx.db.query('sessions').collect()) await ctx.db.delete(s._id);
    return null;
  },
});

/* Count the try BEFORE the password is checked, so many at once cannot slip
   past. A browser that signed in before has its own allowance and is outside
   the overall limit: a stranger hammering the box cannot lock JR out of it. */
export const reserveTry = internalMutation({
  args: { ip: v.union(v.string(), v.null()), device: v.optional(v.string()) },
  handler: async (ctx, { ip, device }) => {
    const now = Date.now();
    const deviceHash = device ? await sha256(device) : null;
    const known = deviceHash && (await ctx.db.query('devices').withIndex('by_device', (q) => q.eq('deviceHash', deviceHash)).unique());
    const wanted: [string, number][] = known
      ? [[`device:${deviceHash}`, MAX_PER_CLIENT]]
      : [...(ip ? [[`ip:${await sha256(ip)}`, MAX_PER_CLIENT] as [string, number]] : []), ['all', MAX_OVERALL]];
    const rows = [];
    for (const [key, max] of wanted) {
      const row = await ctx.db.query('limits').withIndex('by_key', (q) => q.eq('key', key)).unique();
      if (row && row.resetAt > now && row.count >= max) return { ok: false as const, waitMs: row.resetAt - now, keys: [] };
      rows.push({ key, row });
    }
    for (const { key, row } of rows) {
      if (!row) await ctx.db.insert('limits', { key, count: 1, resetAt: now + WINDOW_MS });
      else if (row.resetAt <= now) await ctx.db.patch(row._id, { count: 1, resetAt: now + WINDOW_MS });
      else await ctx.db.patch(row._id, { count: row.count + 1 });
    }
    return { ok: true as const, waitMs: 0, keys: rows.map((r) => r.key) };
  },
});

export const readPassword = internalQuery({ args: {}, handler: (ctx) => ctx.db.query('password').first() });

export const open = internalMutation({
  args: { passwordId: v.id('password'), tokenHash: v.string(), deviceHash: v.string(), keys: v.array(v.string()) },
  handler: async (ctx, a) => {
    // The password was replaced while this one was being checked.
    if (!(await ctx.db.get(a.passwordId))) return false;
    for (const key of a.keys) {
      const row = await ctx.db.query('limits').withIndex('by_key', (q) => q.eq('key', key)).unique();
      if (!row) continue;
      if (key === 'all') await ctx.db.patch(row._id, { count: Math.max(0, row.count - 1) });
      else await ctx.db.delete(row._id);
    }
    const now = Date.now();
    await ctx.db.insert('sessions', { tokenHash: a.tokenHash, createdAt: now, expiresAt: now + SESSION_MS });
    await ctx.db.insert('devices', { deviceHash: a.deviceHash, at: now });
    const devices = await ctx.db.query('devices').withIndex('by_at').order('desc').collect();
    for (const d of devices.slice(MAX_DEVICES)) await ctx.db.delete(d._id);
    return true;
  },
});

export const storePassword = internalMutation({
  args: { salt: v.string(), hash: v.string(), n: v.number(), r: v.number(), p: v.number() },
  handler: async (ctx, a) => {
    for (const t of ['password', 'sessions', 'devices', 'limits'] as const) for (const row of await ctx.db.query(t).collect()) await ctx.db.delete(row._id);
    await ctx.db.insert('password', { ...a, setAt: Date.now() });
  },
});

export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    for (const s of await ctx.db.query('sessions').withIndex('by_expiry', (q) => q.lt('expiresAt', now)).take(500)) await ctx.db.delete(s._id);
    for (const l of await ctx.db.query('limits').withIndex('by_reset', (q) => q.lt('resetAt', now)).take(500)) await ctx.db.delete(l._id);
  },
});
