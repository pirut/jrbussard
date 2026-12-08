/* Finds logged by the Survey mod itself. When a player reaches a point, the
   mod sends POST /find with the point id, the player's name and the code it
   showed them; the code is checked here against SURVEY_CODE_KEY. Nobody types
   codes into the site. */
import { v } from 'convex/values';
import { internalMutation } from './_generated/server';
import { AGENT_RE, agentKey, codeTail, parsePersonal, sameCode } from './code';
import { declassify } from './content';
import { hit } from './limits';

export const log = internalMutation({
  args: { player: v.string(), code: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const name = args.player.trim();
    if (!AGENT_RE.test(name)) return { result: 'bad-player' as const };
    const key = process.env.SURVEY_CODE_KEY;
    if (!key || key.length < 16) return { result: 'not-ready' as const };
    const parsed = parsePersonal(args.code.slice(0, 64));
    if (!parsed) return { result: 'bad-code' as const };
    const akey = agentKey(name);
    await hit(ctx, `find:${akey}`, 30, 60_000, now);
    await hit(ctx, 'find:*', 1200, 60_000, now);
    const t = await ctx.db.query('discrepancies').withIndex('by_key', (q) => q.eq('key', parsed.sid.toLowerCase())).unique();
    if (!t || !sameCode(codeTail(key, t.sid, akey), parsed.tail)) {
      await hit(ctx, `find-miss:${akey}`, 10, 60_000, now);
      return { result: 'bad-code' as const };
    }
    const already = await ctx.db.query('finds').withIndex('by_key_agent', (q) => q.eq('key', t.key).eq('agent', akey)).unique();
    if (already) return { result: 'already' as const, id: t.sid, rank: already.rank };
    const rank = t.finds + 1;
    await ctx.db.insert('finds', { key: t.key, agent: akey, at: now, rank });
    await ctx.db.patch(t._id, { finds: rank, ...(rank === 1 ? { firstBy: akey, firstAt: now } : {}) });
    const a = await ctx.db.query('agents').withIndex('by_agent', (q) => q.eq('agent', akey)).unique();
    if (a) await ctx.db.patch(a._id, { finds: a.finds + 1 });
    else await ctx.db.insert('agents', { agent: akey, name, firstAt: now, finds: 1 });
    const opened = await declassify(ctx, name, now, t.key);
    let journal = 0;
    for (const slug of opened) {
      const d = await ctx.db.query('docs').withIndex('by_slug', (q) => q.eq('slug', slug)).unique();
      if (d?.kind === 'journal') journal++;
    }
    // opened: records and journal pages this find released; journal: how many of them are journal pages.
    return { result: 'logged' as const, id: t.sid, rank, opened: opened.length, journal };
  },
});
