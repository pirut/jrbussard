/* The operator portal at /survey/admin. Every function here checks the
   caller first: signed in through Clerk (auth.config.ts) with a verified
   email listed in SURVEY_ADMIN_EMAILS. Nothing is hidden by obscurity; a
   visitor who finds the page gets "Sign in" and nothing else.

   The portal writes discrepancies with origin "portal". Released ones go out
   in /survey/list.json, which the Survey mod fetches every 30 minutes and
   builds when a player comes near. Pack entries (origin "pack") are shown
   read-only: the pack import owns them. */
import { ConvexError, v } from 'convex/values';
import { mutation, query, QueryCtx } from './_generated/server';
import type { Doc } from './_generated/dataModel';
import { personalCode } from './code';
import { ANCHOR_Y, anchorChain, checkEntry, EntryError, yExtent } from './entryFormat';

function adminEmails(): string[] {
  return (process.env.SURVEY_ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

async function operatorStatus(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return { signedIn: false, allowed: false } as const;
  const email = identity.email?.toLowerCase();
  // Clerk's claims arrive as emailVerified; other JWT providers may keep email_verified.
  const verified = identity.emailVerified === true || (identity as Record<string, unknown>).email_verified === true;
  const allowed = Boolean(email) && verified && adminEmails().includes(email!);
  return { signedIn: true, allowed, email: email ?? null } as const;
}

async function requireOperator(ctx: QueryCtx): Promise<string> {
  const s = await operatorStatus(ctx);
  if (!s.signedIn) throw new ConvexError({ code: 'unauthenticated', message: 'Sign in first.' });
  if (!s.allowed) throw new ConvexError({ code: 'forbidden', message: 'This account is not an operator.' });
  return s.email!;
}

function refuse(message: string): never {
  throw new ConvexError({ code: 'invalid', message });
}

async function byKey(ctx: QueryCtx, key: string) {
  return await ctx.db.query('discrepancies').withIndex('by_key', (q) => q.eq('key', key.toLowerCase())).unique();
}

function row(d: Doc<'discrepancies'>) {
  return {
    sid: d.sid,
    key: d.key,
    origin: d.origin ?? 'pack',
    released: d.released,
    title: d.title,
    season: d.season,
    lat: d.lat,
    lon: d.lon,
    anchor: d.anchorKey ?? null,
    signalDeg: d.signalDeg,
    entry: d.entry,
    notes: d.notes ?? '',
    finds: d.finds,
    firstBy: d.firstBy ?? null,
    firstAt: d.firstAt ?? null,
    updatedAt: d.updatedAt ?? d._creationTime,
    updatedBy: d.updatedBy ?? null,
  };
}

/* Never throws, so the page can show the right sign-in state. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const s = await operatorStatus(ctx);
    return { ...s, codeKey: Boolean(process.env.SURVEY_CODE_KEY && process.env.SURVEY_CODE_KEY.length >= 16) };
  },
});

export const entries = query({
  args: {},
  handler: async (ctx) => {
    await requireOperator(ctx);
    const all = await ctx.db.query('discrepancies').collect();
    return all.sort((a, b) => a.sid.localeCompare(b.sid, 'en', { numeric: true })).map(row);
  },
});

/* Creates or replaces a portal entry. `entry` is the mod's point format
   (without `code`); `title` and `signalDeg` are the site's own fields. */
export const save = mutation({
  args: {
    entry: v.any(),
    title: v.string(),
    signalDeg: v.number(),
    notes: v.optional(v.string()),
    /* Set when editing, so a typo in the id can't overwrite another entry. */
    editing: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const by = await requireOperator(ctx);
    let checked;
    try {
      checked = checkEntry(args.entry);
    } catch (e) {
      if (e instanceof EntryError) refuse(e.message);
      throw e;
    }
    const key = checked.sid.toLowerCase();
    const title = args.title.trim();
    if (!title || title.length > 120) refuse('Give it a title of up to 120 characters.');
    if (!(args.signalDeg >= 0 && args.signalDeg <= 30)) refuse('The map box must be 0 to 30 degrees.');
    if ((args.notes ?? '').length > 5000) refuse('Notes are limited to 5,000 characters.');
    if (args.editing !== undefined && args.editing.toLowerCase() !== key) {
      refuse('The id of a saved entry can’t change. Make a new entry instead, then delete this one.');
    }
    const old = await byKey(ctx, key);
    if (old && args.editing === undefined) refuse(`There is already a point ${old.sid}.`);
    if (old && (old.origin ?? 'pack') !== 'portal') refuse(`${old.sid} comes from the pack. Change it there and import again.`);
    if (!old && args.editing !== undefined) refuse(`${args.editing} no longer exists.`);

    let lat = checked.lat;
    let lon = checked.lon;
    if (checked.anchor !== undefined) {
      const rows = new Map<string, Doc<'discrepancies'>>();
      for (const d of await ctx.db.query('discrepancies').collect()) rows.set(d.key, d);
      let chain: string[];
      try {
        chain = anchorChain(key, (k) => (k === key ? checked.anchor : rows.has(k) ? rows.get(k)!.anchorKey : null));
      } catch (e) {
        if (e instanceof EntryError) refuse(e.message);
        throw e;
      }
      const anchor = rows.get(checked.anchor.toLowerCase())!;
      // Height relative to the root point's base, through every anchor_offset on the way.
      let dy = 0;
      for (const k of chain.slice(0, -1)) {
        const e = (k === key ? checked.entry : rows.get(k)!.entry) as Record<string, unknown>;
        const off = e.anchor_offset;
        if (Array.isArray(off)) dy += Number(off[1]) || 0;
      }
      const [lo, hi] = yExtent(checked.entry);
      const root = rows.get(chain[chain.length - 1])!;
      if (dy + lo < ANCHOR_Y[0] || dy + hi > ANCHOR_Y[1]) {
        refuse(
          `This build reaches y ${dy + lo} to ${dy + hi} from ${root.sid}'s base. Keep anchored builds between ${ANCHOR_Y[0]} and +${ANCHOR_Y[1]}: Earth only loads 96 blocks above and below a player.`,
        );
      }
      checked.entry.anchor = anchor.sid;
      if (lat === undefined) {
        const root = rows.get(chain[chain.length - 1])!;
        lat = root.lat;
        lon = root.lon;
      }
      if (old?.released && anchor.origin === 'portal' && !anchor.released) {
        refuse(`Release ${anchor.sid} first: players can't build a point inside one they don't have.`);
      }
    }
    const season = typeof checked.entry.season === 'number' ? (checked.entry.season as number) : 1;
    const doc = {
      sid: checked.sid,
      key,
      season,
      released: old?.released ?? false,
      entry: checked.entry,
      lat: lat!,
      lon: lon!,
      title,
      signalDeg: args.signalDeg,
      origin: 'portal' as const,
      anchorKey: checked.anchor?.toLowerCase(),
      notes: args.notes?.trim() || undefined,
      updatedAt: Date.now(),
      updatedBy: by,
    };
    if (old) await ctx.db.replace(old._id, { ...doc, finds: old.finds, firstBy: old.firstBy, firstAt: old.firstAt, staticCode: old.staticCode });
    else await ctx.db.insert('discrepancies', { ...doc, finds: 0 });
    // Anchored children follow their anchor on the map.
    await moveChildren(ctx, key, lat!, lon!);
    return { sid: checked.sid, entry: checked.entry };
  },
});

async function moveChildren(ctx: any, key: string, lat: number, lon: number, depth = 0) {
  if (depth > 16) return;
  for (const d of await ctx.db.query('discrepancies').collect()) {
    if (d.anchorKey === key && (d.entry?.lat === undefined || d.entry?.lat === null)) {
      if (d.lat !== lat || d.lon !== lon) await ctx.db.patch(d._id, { lat, lon });
      await moveChildren(ctx, d.key, lat, lon, depth + 1);
    }
  }
}

/* Puts an entry in the public list (or takes it out). The mod picks the list
   up within 30 minutes; a point already built in a world stays built. */
export const setReleased = mutation({
  args: { sid: v.string(), released: v.boolean() },
  handler: async (ctx, { sid, released }) => {
    const by = await requireOperator(ctx);
    const d = await byKey(ctx, sid);
    if (!d) refuse(`There is no point ${sid}.`);
    if ((d.origin ?? 'pack') !== 'portal') refuse(`${d.sid} comes from the pack; its release is set in web.json.`);
    if (released && d.anchorKey) {
      const a = await byKey(ctx, d.anchorKey);
      if (a && a.origin === 'portal' && !a.released) refuse(`Release ${a.sid} first: ${d.sid} is built inside it.`);
    }
    if (!released) {
      const kids = (await ctx.db.query('discrepancies').collect()).filter((k) => k.anchorKey === d.key && k.released && k.origin === 'portal');
      if (kids.length) refuse(`Withdraw ${kids.map((k) => k.sid).join(', ')} first: built inside ${d.sid}.`);
    }
    await ctx.db.patch(d._id, { released, updatedAt: Date.now(), updatedBy: by });
    return released;
  },
});

export const remove = mutation({
  args: { sid: v.string() },
  handler: async (ctx, { sid }) => {
    await requireOperator(ctx);
    const d = await byKey(ctx, sid);
    if (!d) return false;
    if ((d.origin ?? 'pack') !== 'portal') refuse(`${d.sid} comes from the pack. Remove it there.`);
    if (d.released) refuse(`Withdraw ${d.sid} from the list before deleting it.`);
    const kids = (await ctx.db.query('discrepancies').collect()).filter((k) => k.anchorKey === d.key);
    if (kids.length) refuse(`${kids.map((k) => k.sid).join(', ')} ${kids.length === 1 ? 'is' : 'are'} anchored to it.`);
    await ctx.db.delete(d._id);
    return true;
  },
});

/* A player's code for a point, to test the in-game flow. */
export const codeFor = query({
  args: { sid: v.string(), player: v.string() },
  handler: async (ctx, { sid, player }) => {
    await requireOperator(ctx);
    const k = process.env.SURVEY_CODE_KEY;
    if (!k || k.length < 16) return null;
    if (!/^[A-Za-z0-9_]{3,16}$/.test(player.trim())) return null;
    const d = await byKey(ctx, sid);
    return personalCode(k, d ? d.sid : sid, player.trim());
  },
});

export const reports = query({
  args: { status: v.optional(v.string()) },
  handler: async (ctx, { status }) => {
    await requireOperator(ctx);
    const rows = await ctx.db
      .query('reports')
      .withIndex('by_status', (q) => q.eq('status', status ?? 'new'))
      .order('desc')
      .take(100);
    return rows.map(({ attachments, ...r }) => ({
      ...r,
      attachments: (attachments ?? []).map((a: { name: string; text: string }) => ({ name: a.name, size: a.text.length })),
    }));
  },
});

export const report = query({
  args: { id: v.id('reports') },
  handler: async (ctx, { id }) => {
    await requireOperator(ctx);
    return await ctx.db.get(id);
  },
});

export const setReportStatus = mutation({
  args: { id: v.id('reports'), status: v.union(v.literal('new'), v.literal('read'), v.literal('closed')) },
  handler: async (ctx, { id, status }) => {
    await requireOperator(ctx);
    await ctx.db.patch(id, { status });
  },
});

/* Contact form messages. */
export const inquiries = query({
  args: { status: v.optional(v.string()) },
  handler: async (ctx, { status }) => {
    await requireOperator(ctx);
    return await ctx.db
      .query('inquiries')
      .withIndex('by_status', (q) => q.eq('status', status ?? 'new'))
      .order('desc')
      .take(100);
  },
});

/* Saves an answer (written by hand or drafted with AI) and moves the message
   along. Nothing is emailed from here yet; the answer is kept with the message. */
export const updateInquiry = mutation({
  args: {
    id: v.id('inquiries'),
    status: v.optional(v.union(v.literal('new'), v.literal('read'), v.literal('answered'), v.literal('closed'))),
    reply: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { id, status, reply, note }) => {
    await requireOperator(ctx);
    const row = await ctx.db.get(id);
    if (!row) refuse('That message no longer exists.');
    if ((reply ?? '').length > 10000 || (note ?? '').length > 5000) refuse('That is too long.');
    await ctx.db.patch(id, {
      ...(status ? { status } : {}),
      ...(reply !== undefined ? { reply: reply.trim() || undefined, repliedAt: reply.trim() ? Date.now() : undefined } : {}),
      ...(note !== undefined ? { note: note.trim() || undefined } : {}),
    });
  },
});
