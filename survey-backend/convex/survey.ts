import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { AGENT_RE, agentKey, codeTail, parsePersonal, phraseHash, sameCode, tidyCode } from './code';
import { clearance, declassify, getConfig, isOpen, SEASON_DEFAULT } from './content';
import { hit } from './limits';

function codeKey(): string | null {
  const k = process.env.SURVEY_CODE_KEY;
  return k && k.length >= 16 ? k : null;
}

function checkAgent(name: string): string {
  const n = name.trim();
  if (!AGENT_RE.test(n)) {
    throw new ConvexError({ code: 'agent', message: 'Give your name as it appears in the game: 3 to 16 letters, digits or underscores.' });
  }
  return n;
}

/* The front page: totals, the newest logs and the broadcasts. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const all = await ctx.db.query('discrepancies').collect();
    const agents = await ctx.db.query('agents').collect();
    const recent = await ctx.db.query('finds').withIndex('by_at').order('desc').take(12);
    const bySid = new Map(all.map((d) => [d.key, d]));
    const names = new Map(agents.map((a) => [a.agent, a.name]));
    const tx = await ctx.db
      .query('transmissions')
      .withIndex('by_at', (q) => q.lte('at', now))
      .order('desc')
      .take(8);
    return {
      season: await getConfig(ctx, 'season', SEASON_DEFAULT),
      logged: all.filter((d) => d.finds > 0).length,
      released: all.filter((d) => d.released).length,
      agents: agents.length,
      recent: recent.map((f) => ({
        sid: bySid.get(f.key)?.sid ?? f.key,
        title: bySid.get(f.key)?.title ?? '',
        agent: names.get(f.agent) ?? f.agent,
        at: f.at,
        rank: f.rank,
      })),
      transmissions: tx.map((t) => ({ at: t.at, text: t.text })),
      board: agents
        .filter((a) => a.finds > 0)
        .sort((a, b) => b.finds - a.finds || a.firstAt - b.firstAt)
        .slice(0, 10)
        .map((a) => ({ name: a.name, finds: a.finds })),
    };
  },
});

/* Logged points with their places, and faint boxes for released ones nobody has found. */
export const map = query({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query('discrepancies').collect();
    const agents = await ctx.db.query('agents').collect();
    const names = new Map(agents.map((a) => [a.agent, a.name]));
    const found = all
      .filter((d) => d.finds > 0)
      .map((d) => ({
        sid: d.sid,
        title: d.title,
        season: d.season,
        lat: d.lat,
        lon: d.lon,
        finds: d.finds,
        firstBy: d.firstBy ? names.get(d.firstBy) ?? d.firstBy : null,
        firstAt: d.firstAt ?? null,
      }));
    const signals = all
      .filter((d) => d.finds === 0 && d.released && d.signalDeg > 0)
      .map((d) => {
        const s = d.signalDeg;
        // Snap to a grid so the box never centres on the point.
        const lat0 = Math.floor(d.lat / s) * s;
        const lon0 = Math.floor(d.lon / s) * s;
        return { lat0, lon0, size: s };
      });
    return { found, signals, unseen: all.filter((d) => d.finds === 0).length };
  },
});

/* The archive index. Locked files show their serial and how they open; hidden ones are not listed. */
export const archive = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const docs = await ctx.db.query('docs').collect();
    return docs
      .sort((a, b) => a.order - b.order || a.serial.localeCompare(b.serial))
      .filter((d) => !d.hidden || isOpen(d, now))
      .map((d) => {
        const open = isOpen(d, now);
        return {
          slug: open ? d.slug : null,
          serial: d.serial,
          title: open ? d.title : null,
          open,
          clearance: open ? null : clearance(d),
          declassifiedAt: d.declassifiedAt ?? (d.unlock.kind === 'date' && open ? d.unlock.at : null),
        };
      });
  },
});

export const doc = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const d = await ctx.db.query('docs').withIndex('by_slug', (q) => q.eq('slug', slug)).unique();
    if (!d || !isOpen(d, Date.now())) return null;
    return {
      slug: d.slug,
      serial: d.serial,
      title: d.title,
      body: d.body,
      declassifiedAt: d.declassifiedAt ?? null,
      declassifiedBy: d.declassifiedBy ?? null,
    };
  },
});

/* One agent's ledger. Names are public in the game, so this is too. */
export const agent = query({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const key = agentKey(name);
    const row = await ctx.db.query('agents').withIndex('by_agent', (q) => q.eq('agent', key)).unique();
    if (!row) return null;
    const finds = await ctx.db.query('finds').withIndex('by_agent', (q) => q.eq('agent', key)).collect();
    const out = [];
    for (const f of finds) {
      const d = await ctx.db.query('discrepancies').withIndex('by_key', (q) => q.eq('key', f.key)).unique();
      out.push({ sid: d?.sid ?? f.key, title: d?.title ?? '', at: f.at, rank: f.rank });
    }
    return { name: row.name, since: row.firstAt, finds: out };
  },
});

/* Files a code or speaks a phrase. */
export const file = mutation({
  args: { agent: v.string(), code: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const name = checkAgent(args.agent);
    const akey = agentKey(name);
    const input = args.code.trim().slice(0, 200);
    if (!input) throw new ConvexError({ code: 'empty', message: 'Nothing to file.' });
    await hit(ctx, `file:${akey}`, 12, 60_000, now);
    await hit(ctx, 'file:*', 600, 60_000, now);

    // A personal code, or a fixed one.
    let target = null;
    const parsed = parsePersonal(input);
    const key = codeKey();
    if (parsed && key) {
      const d = await ctx.db
        .query('discrepancies')
        .withIndex('by_key', (q) => q.eq('key', parsed.sid.toLowerCase()))
        .unique();
      if (d && sameCode(codeTail(key, d.sid, akey), parsed.tail)) target = d;
    }
    if (!target) {
      target = await ctx.db
        .query('discrepancies')
        .withIndex('by_static_code', (q) => q.eq('staticCode', tidyCode(input)))
        .first();
    }

    if (target) {
      const t = target;
      const already = await ctx.db
        .query('finds')
        .withIndex('by_key_agent', (q) => q.eq('key', t.key).eq('agent', akey))
        .unique();
      if (already) {
        return { result: 'already' as const, sid: t.sid, title: t.title, rank: already.rank, opened: [] as string[] };
      }
      const rank = t.finds + 1;
      await ctx.db.insert('finds', { key: t.key, agent: akey, at: now, rank });
      await ctx.db.patch(t._id, {
        finds: rank,
        ...(rank === 1 ? { firstBy: akey, firstAt: now } : {}),
      });
      const a = await ctx.db.query('agents').withIndex('by_agent', (q) => q.eq('agent', akey)).unique();
      if (a) await ctx.db.patch(a._id, { finds: a.finds + 1 });
      else await ctx.db.insert('agents', { agent: akey, name, firstAt: now, finds: 1 });
      const opened = await declassify(ctx, name, now, t.key);
      return { result: 'filed' as const, sid: t.sid, title: t.title, rank, opened };
    }

    // A phrase.
    const doc = await ctx.db
      .query('docs')
      .withIndex('by_phrase', (q) => q.eq('phraseHash', phraseHash(input)))
      .first();
    if (doc) {
      const first = doc.declassifiedAt === undefined;
      if (first) await ctx.db.patch(doc._id, { declassifiedAt: now, declassifiedBy: name });
      return { result: 'phrase' as const, slug: doc.slug, serial: doc.serial, title: doc.title, first, opened: first ? [doc.slug] : [] };
    }

    await hit(ctx, `miss:${akey}`, 6, 60_000, now);
    return { result: 'unknown' as const };
  },
});

/* A field report: from the site's form, or from Bug Courier in the game. */
export const report = mutation({
  args: {
    title: v.string(),
    body: v.string(),
    agent: v.optional(v.string()),
    contact: v.optional(v.string()),
    source: v.optional(v.string()),
    // Left empty by people; filled by bots that fill every field.
    website: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    if (args.website) return { ok: true };
    const title = args.title.trim().slice(0, 200);
    const body = args.body.trim().slice(0, 20_000);
    if (!title && !body) throw new ConvexError({ code: 'empty', message: 'The report is empty.' });
    const agent = args.agent?.trim() ? checkAgent(args.agent) : undefined;
    await hit(ctx, 'report:*', 30, 60_000, now);
    if (agent) await hit(ctx, `report:${agentKey(agent)}`, 5, 600_000, now);
    const source = args.source === 'bugcourier' ? 'bugcourier' : 'web';
    await ctx.db.insert('reports', {
      at: now,
      title: title || '(untitled)',
      body,
      agent,
      contact: args.contact?.trim().slice(0, 200) || undefined,
      source,
      status: 'new',
    });
    return { ok: true };
  },
});
