import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { AGENT_RE, agentKey, phraseHash } from './code';
import { clearance, getConfig, isOpen, SEASON_DEFAULT, setConfig } from './content';
import { hit } from './limits';

// The first search box belongs to a site already shipped in the pack. Keep
// its coordinates off the remote list. Only the public map and count use this.
function onCaseMap(d: { released: boolean; origin?: string; season: number; sid: string; signalDeg: number }) {
  return d.released || (d.origin === 'pack' && d.season === 1 && d.sid === '001' && d.signalDeg > 0);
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
    // Dated notices from their time; notices tied to a case from its first find.
    const tx: { at: number; text: string }[] = [];
    for (const t of await ctx.db.query('transmissions').collect()) {
      if (t.sid !== undefined) {
        const d = bySid.get(t.sid.toLowerCase());
        if (d && d.finds > 0 && d.firstAt !== undefined) tx.push({ at: d.firstAt, text: t.text });
      } else if (t.at <= now) tx.push({ at: t.at, text: t.text });
    }
    tx.sort((a, b) => b.at - a.at);
    tx.splice(8);
    return {
      season: await getConfig(ctx, 'season', SEASON_DEFAULT),
      logged: all.filter((d) => d.finds > 0).length,
      released: all.filter(onCaseMap).length,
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
      .filter((d) => d.finds === 0 && onCaseMap(d) && d.signalDeg > 0)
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

/* The archive index. Locked files show their serial and how they open; hidden ones are not listed until they
   open, and unlisted ones never are (they are found only by their address). */
export const archive = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const docs = (await ctx.db.query('docs').collect()).filter((d) => d.kind !== 'journal');
    return docs
      .sort((a, b) => a.order - b.order || a.serial.localeCompare(b.serial))
      .filter((d) => !d.unlisted && (!d.hidden || isOpen(d, now)))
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

/* The field journal: every page in order. A shut page shows only its number and
   what opens it, so the trail is visible but not readable ahead. */
export const journal = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const pages = (await ctx.db.query('docs').collect()).filter((d) => d.kind === 'journal');
    return pages
      .sort((a, b) => a.order - b.order || a.serial.localeCompare(b.serial))
      .map((d) => {
        const open = isOpen(d, now);
        return open
          ? {
              serial: d.serial,
              open: true as const,
              title: d.title,
              dated: d.dated ?? null,
              body: d.body,
              openedAt: d.declassifiedAt ?? null,
              openedBy: d.declassifiedBy ?? null,
            }
          : { serial: d.serial, open: false as const, clearance: clearance(d) };
      });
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
/* A release phrase from the Records page. Codes are never typed in: the
   Survey mod logs finds itself (POST /find, see finds.ts). */
export const phrase = mutation({
  args: { phrase: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const input = args.phrase.trim().slice(0, 200);
    if (!input) throw new ConvexError({ code: 'empty', message: 'Enter a phrase.' });
    await hit(ctx, 'phrase:*', 120, 60_000, now);
    const doc = await ctx.db
      .query('docs')
      .withIndex('by_phrase', (q) => q.eq('phraseHash', phraseHash(input)))
      .first();
    if (!doc) {
      await hit(ctx, 'phrase-miss:*', 60, 60_000, now);
      return { result: 'unknown' as const };
    }
    const first = doc.declassifiedAt === undefined;
    if (first) await ctx.db.patch(doc._id, { declassifiedAt: now, declassifiedBy: 'a participant' });
    return { result: 'phrase' as const, slug: doc.slug, serial: doc.serial, title: doc.title, first };
  },
});

/* The public contact form. Read (and answered) in the operator console. */
export const contact = mutation({
  args: {
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    player: v.optional(v.string()),
    subject: v.string(),
    body: v.string(),
    trap: v.optional(v.string()),
  },
  handler: async (ctx, a) => {
    const now = Date.now();
    // A hidden field people never fill in; bots do. Pretend it worked.
    if (a.trap) return { ok: true, ref: 'IN-000000' };
    const subject = a.subject.trim();
    const body = a.body.trim();
    if (subject.length < 3 || subject.length > 150) throw new ConvexError({ code: 'subject', message: 'Give a subject of 3 to 150 characters.' });
    if (body.length < 10 || body.length > 5000) throw new ConvexError({ code: 'body', message: 'Write 10 to 5,000 characters.' });
    const email = a.email?.trim() || undefined;
    if (email && (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      throw new ConvexError({ code: 'email', message: 'That email address doesn’t look right.' });
    }
    const player = a.player?.trim() || undefined;
    if (player && !AGENT_RE.test(player)) throw new ConvexError({ code: 'player', message: 'Player names are 3 to 16 letters, digits or underscores.' });
    await hit(ctx, 'contact:*', 30, 60_000, now);
    await hit(ctx, `contact:${(email ?? player ?? 'anon').toLowerCase()}`, 3, 10 * 60_000, now);
    const seq = (await getConfig<number>(ctx, 'inquirySeq', 0)) + 1;
    await setConfig(ctx, 'inquirySeq', seq);
    const ref = `IN-${String(seq).padStart(6, '0')}`;
    await ctx.db.insert('inquiries', {
      ref,
      at: now,
      name: a.name?.trim().slice(0, 100) || undefined,
      email,
      player,
      subject,
      body,
      status: 'new',
    });
    return { ok: true, ref };
  },
});
