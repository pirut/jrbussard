/* Everything the page reads and JR writes. Built only from jrQuery and
   jrMutation (lib.ts), so nothing here answers without a live session. */
import { v } from 'convex/values';
import type { QueryCtx, MutationCtx } from './_generated/server';
import type { Doc, Id } from './_generated/dataModel';
import { enterInbox, fail, getMeta, jrMutation, jrQuery, leaveInbox, setMeta, touch } from './lib';
import { targetKind } from './schema';
import { titleOf } from './targets';

const byOrder = <T extends { order?: number; at: number }>(a: T, b: T) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.at - b.at;
const partBy = (ctx: QueryCtx, key: string) => ctx.db.query('parts').withIndex('by_key', (q) => q.eq('key', key)).unique();
const pictureBy = (ctx: QueryCtx, key: string) => ctx.db.query('pictures').withIndex('by_key', (q) => q.eq('key', key)).unique();

async function commentCount(ctx: QueryCtx, kind: Doc<'comments'>['kind'], key: string) {
  return (await ctx.db.query('comments').withIndex('by_target', (q) => q.eq('kind', kind).eq('key', key)).collect()).length;
}

async function image(ctx: QueryCtx, p: Doc<'pictures'> | null) {
  if (!p?.ready || !p.storageId) return null;
  const url = await ctx.storage.getUrl(p.storageId);
  if (!url) return null;
  return { key: p.key, url, caption: p.caption, alt: p.alt ?? '', width: p.width!, height: p.height!, verdict: p.verdict, at: p.at };
}

async function picture(ctx: QueryCtx, p: Doc<'pictures'>) {
  const own = await image(ctx, p);
  if (!own) return null;
  const part = p.part ? await partBy(ctx, p.part) : null;
  return {
    ...own,
    part: part ? { key: part.key, title: part.title } : null,
    compare: p.compareWith ? await image(ctx, await pictureBy(ctx, p.compareWith)) : null,
    comments: await commentCount(ctx, 'picture', p.key),
  };
}
const present = <T>(x: T | null): x is T => x !== null;

async function post(ctx: QueryCtx, p: Doc<'posts'>) {
  const part = p.part ? await partBy(ctx, p.part) : null;
  return {
    type: 'post' as const,
    key: p.key, kind: p.kind, title: p.title, body: p.body, at: p.at,
    part: part ? { key: part.key, title: part.title } : null,
    pictures: (await Promise.all((p.pictures ?? []).map(async (k) => image(ctx, await pictureBy(ctx, k))))).filter(present),
    comments: await commentCount(ctx, 'post', p.key),
  };
}
const commit = (c: Doc<'commits'>) => ({ type: 'commit' as const, hash: c.hash, message: c.message, branch: c.branch, part: c.part ?? null, at: c.at });

const question = async (ctx: QueryCtx, q: Doc<'questions'>) => ({
  key: q.key, title: q.title, body: q.body, options: q.options ?? [], status: q.status, answer: q.answer, answeredBy: q.answeredBy, answeredAt: q.answeredAt, at: q.at,
  comments: await commentCount(ctx, 'question', q.key),
});

export const top = jrQuery({
  args: {},
  handler: async (ctx) => {
    const now = await ctx.db.query('now').first();
    const waiting = await ctx.db.query('questions').withIndex('by_status', (q) => q.eq('status', 'open')).take(50);
    const answered = (await ctx.db.query('questions').withIndex('by_status', (q) => q.eq('status', 'answered')).collect())
      .filter((q) => q.answeredBy === 'jr')
      .sort((a, b) => (b.answeredAt ?? 0) - (a.answeredAt ?? 0));
    const seenAt = await getMeta(ctx, 'repliesSeenAt');
    const replies = await ctx.db.query('comments').withIndex('by_author', (q) => q.eq('author', 'lead').gt('at', seenAt)).take(100);
    return {
      now: now && { headline: now.headline, body: now.body, agentsRunning: now.agentsRunning, at: now.at },
      changedAt: await getMeta(ctx, 'changedAt'),
      waiting: await Promise.all(waiting.map((q) => question(ctx, q))),
      answered: await Promise.all(answered.slice(0, 3).map((q) => question(ctx, q))),
      newReplies: replies.length,
    };
  },
});

export const pictures = jrQuery({
  args: { limit: v.number() },
  handler: async (ctx, { limit }) => {
    const n = Math.min(Math.max(1, Math.floor(limit)), 200);
    const rows = await ctx.db.query('pictures').withIndex('by_ready', (q) => q.eq('ready', true)).order('desc').take(n + 1);
    return { items: (await Promise.all(rows.slice(0, n).map((p) => picture(ctx, p)))).filter(present), more: rows.length > n };
  },
});

export const onePicture = jrQuery({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const p = await pictureBy(ctx, key);
    return p && picture(ctx, p);
  },
});

const partCard = async (ctx: QueryCtx, p: Doc<'parts'>) => {
  const newest = await ctx.db.query('pictures').withIndex('by_part', (q) => q.eq('part', p.key).eq('ready', true)).order('desc').first();
  return {
    key: p.key, title: p.title, area: p.area, status: p.status, summary: p.summary, progress: p.progress, who: p.who, where: p.where, updatedAt: p.updatedAt,
    picture: await image(ctx, newest),
    comments: await commentCount(ctx, 'part', p.key),
  };
};

export const parts = jrQuery({
  args: {},
  handler: async (ctx) => Promise.all((await ctx.db.query('parts').collect()).sort(byOrder).map((p) => partCard(ctx, p))),
});

export const part = jrQuery({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const p = await partBy(ctx, key);
    if (!p) return null;
    const pics = await ctx.db.query('pictures').withIndex('by_part', (q) => q.eq('part', key).eq('ready', true)).order('desc').take(60);
    const posts = await ctx.db.query('posts').withIndex('by_part', (q) => q.eq('part', key)).order('desc').take(60);
    const commits = await ctx.db.query('commits').withIndex('by_part', (q) => q.eq('part', key)).order('desc').take(100);
    const link = (x: Doc<'parts'>) => ({ key: x.key, title: x.title, status: x.status });
    const needs = (await Promise.all((p.dependsOn ?? []).map((k) => partBy(ctx, k)))).filter(present).map(link);
    const neededBy = (await ctx.db.query('parts').collect()).filter((x) => x.dependsOn?.includes(key)).map(link);
    return {
      ...(await partCard(ctx, p)),
      detail: p.detail,
      needs,
      neededBy,
      pictures: (await Promise.all(pics.map((x) => picture(ctx, x)))).filter(present),
      history: [...(await Promise.all(posts.map((x) => post(ctx, x)))), ...commits.map(commit)].sort((a, b) => b.at - a.at),
    };
  },
});

export const milestones = jrQuery({
  args: {},
  handler: async (ctx) =>
    Promise.all(
      (await ctx.db.query('milestones').collect()).sort(byOrder).map(async (m) => ({
        key: m.key, title: m.title, summary: m.summary, status: m.status, comments: await commentCount(ctx, 'milestone', m.key),
      })),
    ),
});

export const songs = jrQuery({
  args: {},
  handler: async (ctx) =>
    Promise.all(
      (await ctx.db.query('songs').collect()).sort(byOrder).map(async (s) => ({
        key: s.key, title: s.title, mood: s.mood, at: s.at, url: await ctx.storage.getUrl(s.storageId), comments: await commentCount(ctx, 'song', s.key),
      })),
    ),
});

export const onePost = jrQuery({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const p = await ctx.db.query('posts').withIndex('by_key', (q) => q.eq('key', key)).unique();
    return p && post(ctx, p);
  },
});

export const oneQuestion = jrQuery({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const q = await ctx.db.query('questions').withIndex('by_key', (x) => x.eq('key', key)).unique();
    return q && question(ctx, q);
  },
});

const COMMITS = 300;
export const feed = jrQuery({
  args: { show: v.union(v.literal('all'), v.literal('update'), v.literal('picture'), v.literal('decision'), v.literal('note'), v.literal('commit')), limit: v.number() },
  handler: async (ctx, { show, limit }) => {
    const n = Math.min(Math.max(1, Math.floor(limit)), 200);
    const posts =
      show === 'commit' ? [] : show === 'all'
        ? await ctx.db.query('posts').withIndex('by_at').order('desc').take(n + 1)
        : await ctx.db.query('posts').withIndex('by_kind', (q) => q.eq('kind', show)).order('desc').take(n + 1);
    const commits = show === 'commit' || show === 'all' ? await ctx.db.query('commits').withIndex('by_at').order('desc').take(COMMITS + 1) : [];
    // Where either list was cut short, stop both there, so nothing is missing in between.
    const from = Math.max(posts.length > n ? posts[n - 1].at : 0, commits.length > COMMITS ? commits[COMMITS - 1].at : 0);
    const items = [
      ...(await Promise.all(posts.slice(0, n).filter((p) => p.at >= from).map((p) => post(ctx, p)))),
      ...commits.slice(0, COMMITS).filter((c) => c.at >= from).map(commit),
    ].sort((a, b) => b.at - a.at);
    return { items, more: posts.length > n };
  },
});

/* ---- comments ---- */

const shown = (c: Doc<'comments'>) => ({ id: c._id, author: c.author, body: c.body, state: c.state, at: c.at, editedAt: c.editedAt });

async function withReplies(ctx: QueryCtx, c: Doc<'comments'>) {
  const replies = await ctx.db.query('comments').withIndex('by_parent', (q) => q.eq('parent', c._id)).collect();
  return { ...shown(c), replies: replies.map(shown) };
}

export const thread = jrQuery({
  args: { kind: targetKind, key: v.string() },
  handler: async (ctx, { kind, key }) => {
    const all = await ctx.db.query('comments').withIndex('by_target', (q) => q.eq('kind', kind).eq('key', key)).collect();
    return Promise.all(all.filter((c) => !c.parent).map((c) => withReplies(ctx, c)));
  },
});

/* All of JR's comments, newest first, with what they are on. */
export const notes = jrQuery({
  args: { limit: v.number() },
  handler: async (ctx, { limit }) => {
    const n = Math.min(Math.max(1, Math.floor(limit)), 200);
    const rows = await ctx.db
      .query('comments').withIndex('by_parent', (q) => q.eq('parent', undefined)).order('desc').take(n + 1);
    const items = await Promise.all(
      rows.slice(0, n).map(async (c) => ({ ...(await withReplies(ctx, c)), on: { kind: c.kind, key: c.key, title: await titleOf(ctx, c.kind, c.key) } })),
    );
    return { items, more: rows.length > n };
  },
});

export const repliesSeen = jrMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await setMeta(ctx, 'repliesSeenAt', Date.now());
    return null;
  },
});

const MAX_COMMENT = 10_000;
function cleanBody(body: string) {
  const t = body.trim();
  if (!t) fail('empty', 'Write something first.');
  if (t.length > MAX_COMMENT) fail('long', `That is too long. Keep it under ${MAX_COMMENT.toLocaleString('en-US')} characters.`);
  return t;
}

/* `clientKey` is made once per written comment, so a retry on a bad
   connection does not post it twice. */
export const comment = jrMutation({
  args: { kind: targetKind, key: v.string(), body: v.string(), clientKey: v.string(), replyTo: v.optional(v.id('comments')) },
  returns: v.id('comments'),
  handler: async (ctx, a): Promise<Id<'comments'>> => {
    const body = cleanBody(a.body);
    const sent = await ctx.db.query('comments').withIndex('by_client', (q) => q.eq('clientKey', a.clientKey)).unique();
    if (sent) return sent._id;
    let { kind, key } = a;
    let parent: Id<'comments'> | undefined;
    if (a.replyTo) {
      const to = await ctx.db.get(a.replyTo);
      if (!to) return fail('gone', 'That comment is gone.');
      parent = to.parent ?? to._id;
      ({ kind, key } = to);
    } else if (kind === 'general') key = '';
    else if ((await titleOf(ctx, kind, key)) === null) fail('gone', 'This is no longer on the board.');
    const id = await ctx.db.insert('comments', { kind, key, parent, author: 'jr', body, state: 'new', clientKey: a.clientKey, at: Date.now() });
    await enterInbox(ctx, { kind: 'comment', id });
    return id;
  },
});

async function mine(ctx: MutationCtx, id: Id<'comments'>) {
  const c = await ctx.db.get(id);
  if (!c) return fail('gone', 'That comment is gone.');
  if (c.author !== 'jr') return fail('not-yours', 'Only your own comments can be changed.');
  return c;
}

/* Changed words count as new: the lead gets them again. */
export const editComment = jrMutation({
  args: { id: v.id('comments'), body: v.string() },
  returns: v.null(),
  handler: async (ctx, { id, body }) => {
    const c = await mine(ctx, id);
    const next = cleanBody(body);
    if (next === c.body) return null;
    await ctx.db.patch(id, { body: next, editedAt: Date.now(), state: 'new' });
    await enterInbox(ctx, { kind: 'comment', id });
    return null;
  },
});

export const deleteComment = jrMutation({
  args: { id: v.id('comments') },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await mine(ctx, id);
    const replies = await ctx.db.query('comments').withIndex('by_parent', (q) => q.eq('parent', id)).collect();
    for (const one of [...replies.map((r) => r._id), id]) {
      await leaveInbox(ctx, { kind: 'comment', id: one });
      await ctx.db.delete(one);
    }
    return null;
  },
});

/* Also changes an earlier answer. */
export const answer = jrMutation({
  args: { key: v.string(), answer: v.string() },
  returns: v.null(),
  handler: async (ctx, a) => {
    const body = cleanBody(a.answer);
    const q = await ctx.db.query('questions').withIndex('by_key', (x) => x.eq('key', a.key)).unique();
    if (!q) return fail('gone', 'That question was taken back.');
    if (q.answeredBy === 'jr' && q.answer === body) return null;
    const now = Date.now();
    await ctx.db.patch(q._id, { status: 'answered', answer: body, answeredBy: 'jr', answeredAt: now, updatedAt: now });
    await enterInbox(ctx, { kind: 'answer', question: q.key });
    await touch(ctx);
    return null;
  },
});
