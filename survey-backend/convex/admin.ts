/* Run from the command line only (`npx convex run admin:<name>`). Nothing here
   is reachable from a browser. */
import { v } from 'convex/values';
import { internalMutation, internalQuery } from './_generated/server';
import { agentKey, ID_RE, tidyCode } from './code';
import { declassify, setConfig } from './content';
import { anchorChain } from './entryFormat';

const unlock = v.union(
  v.object({ kind: v.literal('open') }),
  v.object({ kind: v.literal('find'), sid: v.string() }),
  v.object({ kind: v.literal('count'), n: v.number() }),
  v.object({ kind: v.literal('date'), at: v.number() }),
  v.object({ kind: v.literal('phrase'), hash: v.string() }),
);

/* Loads content from the private pack (see scripts/import.mjs). Rows are
   matched by id or slug; finds and declassifications are kept. The script
   sends big archives in several calls, then `prune` once. */
export const importContent = internalMutation({
  args: {
    season: v.optional(v.number()),
    discrepancies: v.array(
      v.object({
        sid: v.string(),
        season: v.number(),
        released: v.boolean(),
        entry: v.any(),
        lat: v.optional(v.number()),
        lon: v.optional(v.number()),
        anchor: v.optional(v.string()),
        title: v.string(),
        signalDeg: v.number(),
        staticCode: v.optional(v.string()),
      }),
    ),
    docs: v.array(
      v.object({
        slug: v.string(),
        serial: v.string(),
        title: v.string(),
        body: v.string(),
        order: v.number(),
        hidden: v.boolean(),
        unlisted: v.optional(v.boolean()),
        hint: v.optional(v.string()),
        kind: v.optional(v.literal('journal')),
        dated: v.optional(v.string()),
        minFinders: v.optional(v.number()),
        notBefore: v.optional(v.number()),
        unlock,
      }),
    ),
    transmissions: v.optional(v.array(v.object({ at: v.number(), text: v.string(), sid: v.optional(v.string()) }))),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    if (args.season !== undefined) await setConfig(ctx, 'season', args.season);
    const seen = new Set<string>();
    for (const d of args.discrepancies) {
      if (!ID_RE.test(d.sid)) throw new Error(`bad id ${d.sid}`);
      const key = d.sid.toLowerCase();
      if (seen.has(key)) throw new Error(`duplicate id ${d.sid} (ids are compared without case)`);
      seen.add(key);
      const old = await ctx.db.query('discrepancies').withIndex('by_key', (q) => q.eq('key', key)).unique();
      if (old?.origin === 'portal') {
        throw new Error(`${d.sid} was made in the operator portal; rename one of them or delete the portal entry first`);
      }
    }
    // Anchored points take their anchor's place on the map.
    const where = new Map<string, { lat?: number; lon?: number; anchor?: string }>();
    for (const d of await ctx.db.query('discrepancies').collect()) where.set(d.key, { lat: d.lat, lon: d.lon, anchor: d.anchorKey });
    for (const d of args.discrepancies) where.set(d.sid.toLowerCase(), { lat: d.lat, lon: d.lon, anchor: d.anchor?.toLowerCase() });
    const place = (key: string) => {
      const chain = anchorChain(key, (k) => (where.has(k) ? where.get(k)!.anchor : null));
      const root = where.get(chain[chain.length - 1])!;
      if (root.lat === undefined || root.lon === undefined) throw new Error(`${key} has no lat/lon and no anchor with one`);
      return { lat: root.lat, lon: root.lon };
    };
    for (const d of args.discrepancies) {
      const key = d.sid.toLowerCase();
      const { code: _drop, ...entry } = (d.entry ?? {}) as Record<string, unknown>;
      const row = {
        sid: d.sid,
        key,
        season: d.season,
        released: d.released,
        entry,
        ...place(key),
        anchorKey: d.anchor?.toLowerCase(),
        title: d.title,
        signalDeg: d.signalDeg,
        staticCode: d.staticCode ? tidyCode(d.staticCode) : undefined,
        origin: 'pack' as const,
        updatedAt: now,
      };
      const old = await ctx.db.query('discrepancies').withIndex('by_key', (q) => q.eq('key', key)).unique();
      if (old) await ctx.db.replace(old._id, { ...row, finds: old.finds, firstBy: old.firstBy, firstAt: old.firstAt, notes: old.notes });
      else await ctx.db.insert('discrepancies', { ...row, finds: 0 });
    }
    const slugs = new Set<string>();
    for (const d of args.docs) {
      if (slugs.has(d.slug)) throw new Error(`duplicate file ${d.slug}`);
      slugs.add(d.slug);
      const row = { ...d, phraseHash: d.unlock.kind === 'phrase' ? d.unlock.hash : undefined };
      const old = await ctx.db.query('docs').withIndex('by_slug', (q) => q.eq('slug', d.slug)).unique();
      // Keep a release that has happened. A release still waiting on a date is dropped and
      // earned again below, so a date taken out of the file stops holding the page.
      const kept = old?.declassifiedAt !== undefined && old.declassifiedAt <= now;
      if (old) await ctx.db.replace(old._id, { ...row, ...(kept ? { declassifiedAt: old.declassifiedAt, declassifiedBy: old.declassifiedBy } : {}) });
      else await ctx.db.insert('docs', row);
    }
    if (args.transmissions) {
      for (const t of await ctx.db.query('transmissions').collect()) await ctx.db.delete(t._id);
      for (const t of args.transmissions) await ctx.db.insert('transmissions', t);
    }
    // A file whose condition is already met (a find logged earlier) opens now.
    const opened: string[] = [];
    for (const d of await ctx.db.query('discrepancies').collect()) {
      if (d.finds > 0) opened.push(...(await declassify(ctx, 'the office', now, d.key)));
    }
    if (opened.length === 0) opened.push(...(await declassify(ctx, 'the office', now, null)));
    return { discrepancies: args.discrepancies.length, docs: args.docs.length, opened };
  },
});

/* Removes discrepancies and files that are no longer in the pack. Their finds
   stay in the ledger. Entries made in the operator portal are left alone. */
export const prune = internalMutation({
  args: { sids: v.array(v.string()), slugs: v.array(v.string()) },
  handler: async (ctx, args) => {
    const sids = new Set(args.sids.map((s) => s.toLowerCase()));
    const slugs = new Set(args.slugs);
    const removed: string[] = [];
    for (const d of await ctx.db.query('discrepancies').collect()) {
      if (d.origin !== 'portal' && !sids.has(d.key)) { await ctx.db.delete(d._id); removed.push(d.sid); }
    }
    for (const d of await ctx.db.query('docs').collect()) {
      if (!slugs.has(d.slug)) { await ctx.db.delete(d._id); removed.push(d.slug); }
    }
    return removed;
  },
});

export const reports = internalQuery({
  args: { status: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, { status, limit }) => {
    return await ctx.db
      .query('reports')
      .withIndex('by_status', (q) => q.eq('status', status ?? 'new'))
      .order('desc')
      .take(limit ?? 50);
  },
});

export const setReportStatus = internalMutation({
  args: { id: v.id('reports'), status: v.string() },
  handler: async (ctx, { id, status }) => {
    await ctx.db.patch(id, { status });
  },
});

/* Lets a player log a discrepancy again (a mistaken or abusive find). */
export const forgetFind = internalMutation({
  args: { agent: v.string(), sid: v.string() },
  handler: async (ctx, { agent, sid }) => {
    const akey = agentKey(agent);
    const key = sid.toLowerCase();
    const f = await ctx.db.query('finds').withIndex('by_key_agent', (q) => q.eq('key', key).eq('agent', akey)).unique();
    if (!f) return false;
    await ctx.db.delete(f._id);
    const d = await ctx.db.query('discrepancies').withIndex('by_key', (q) => q.eq('key', key)).unique();
    if (d) {
      const rest = await ctx.db.query('finds').withIndex('by_key_agent', (q) => q.eq('key', key)).collect();
      rest.sort((a, b) => a.at - b.at);
      for (let i = 0; i < rest.length; i++) if (rest[i].rank !== i + 1) await ctx.db.patch(rest[i]._id, { rank: i + 1 });
      await ctx.db.patch(d._id, { finds: rest.length, firstBy: rest[0]?.agent, firstAt: rest[0]?.at });
    }
    const a = await ctx.db.query('agents').withIndex('by_agent', (q) => q.eq('agent', akey)).unique();
    if (a) await ctx.db.patch(a._id, { finds: Math.max(0, a.finds - 1) });
    return true;
  },
});

/* Who has logged what, for the operator. */
export const overview = internalQuery({
  args: {},
  handler: async (ctx) => {
    const ds = await ctx.db.query('discrepancies').collect();
    const docs = await ctx.db.query('docs').collect();
    return {
      discrepancies: ds.map((d) => ({ sid: d.sid, released: d.released, finds: d.finds, firstBy: d.firstBy ?? null })),
      docs: docs.map((d) => ({ slug: d.slug, unlock: d.unlock.kind, open: d.declassifiedAt !== undefined })),
      newReports: (await ctx.db.query('reports').withIndex('by_status', (q) => q.eq('status', 'new')).collect()).length,
    };
  },
});

/* The public list, without codes. Used by http.ts and the tests. */
export const list = internalQuery({
  args: {},
  handler: async (ctx) => {
    const ds = await ctx.db.query('discrepancies').collect();
    const season = (await ctx.db.query('config').withIndex('by_name', (q) => q.eq('name', 'season')).unique())?.value ?? 1;
    return {
      format: 1,
      season,
      generated: new Date().toISOString(),
      discrepancies: ds
        .filter((d) => d.released)
        .sort((a, b) => a.sid.localeCompare(b.sid))
        .map((d) => {
          const { code: _c, ...entry } = (d.entry ?? {}) as Record<string, unknown>;
          return entry;
        }),
    };
  },
});

/* Wipes play: every find, participant and release, so the register starts empty
   (for clearing playtest finds before launch). Content, reports, messages and
   portal entries stay. Run by hand: npx convex run admin:resetProgress '{"confirm":"reset"}' */
export const resetProgress = internalMutation({
  args: { confirm: v.literal('reset') },
  handler: async (ctx) => {
    let finds = 0;
    let agents = 0;
    for (const f of await ctx.db.query('finds').collect()) { await ctx.db.delete(f._id); finds++; }
    for (const a of await ctx.db.query('agents').collect()) { await ctx.db.delete(a._id); agents++; }
    for (const d of await ctx.db.query('discrepancies').collect()) {
      await ctx.db.patch(d._id, { finds: 0, firstBy: undefined, firstAt: undefined });
    }
    for (const d of await ctx.db.query('docs').collect()) {
      if (d.declassifiedAt !== undefined) await ctx.db.patch(d._id, { declassifiedAt: undefined, declassifiedBy: undefined });
    }
    return { finds, agents };
  },
});
