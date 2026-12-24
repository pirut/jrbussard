/* The agent door's work. Only http.ts calls this, after checking the key. */
import { ConvexError, v } from 'convex/values';
import { internalMutation, internalQuery } from './_generated/server';
import type { MutationCtx, QueryCtx } from './_generated/server';
import type { Doc, Id } from './_generated/dataModel';
import { cleanOp, OpError } from './opFormat';
import { getMeta, leaveInbox, touch } from './lib';
import { addCommits } from './github';
import { titleOf } from './targets';

type Table = 'parts' | 'milestones' | 'posts' | 'pictures' | 'songs' | 'questions';
const TABLES: Record<string, Table> = { part: 'parts', milestone: 'milestones', post: 'posts', picture: 'pictures', music: 'songs', question: 'questions' };

const byKey = (ctx: QueryCtx, table: Table, key: string) =>
  (ctx.db.query(table) as any).withIndex('by_key', (q: any) => q.eq('key', key)).unique() as Promise<any>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* Create, or change only what differs. Sending the same thing twice writes
   nothing, so "last change" stays honest. */
async function upsert(ctx: MutationCtx, table: Table, op: string, fields: Record<string, any>, clear: string[], defaults: Record<string, any>, need: string[]) {
  const old = await byKey(ctx, table, fields.key);
  const now = Date.now();
  if (!old) {
    const row = { ...defaults, at: now, ...fields, updatedAt: now };
    for (const n of need) if ((row as any)[n] === undefined) throw new OpError(`${op}: a new ${table.slice(0, -1)} needs ${n}.`);
    await ctx.db.insert(table, row as any);
    await touch(ctx);
    return { key: fields.key, result: 'created' };
  }
  const patch: Record<string, any> = {};
  for (const [k, val] of Object.entries(fields)) if (!same(old[k], val)) patch[k] = val;
  for (const k of clear) if (old[k] !== undefined) patch[k] = undefined;
  if (!Object.keys(patch).length) return { key: fields.key, result: 'unchanged' };
  await ctx.db.patch(old._id, { ...patch, updatedAt: now });
  await touch(ctx);
  return { key: fields.key, result: 'changed' };
}

/* An uploaded file, checked: it exists, has the right type, and no other
   picture or song already owns it. */
async function uploaded(ctx: MutationCtx, raw: string, type: 'image/' | 'audio/', owner: string) {
  const id = ctx.db.system.normalizeId('_storage', raw);
  const file = id && (await ctx.db.system.get(id));
  if (!id || !file) throw new OpError('storageId is not an uploaded file. POST the bytes to the uploadUrl; its answer holds the storageId.');
  if (!file.contentType?.startsWith(type)) throw new OpError(`The uploaded file has type "${file.contentType ?? 'none'}". Send the Content-Type header when uploading.`);
  for (const t of ['pictures', 'songs'] as const) {
    const user = await ctx.db.query(t).withIndex('by_storage', (q) => q.eq('storageId', id)).first();
    if (user && `${t}:${user.key}` !== owner) throw new OpError(`That file already belongs to "${user.key}". Upload it again for a second use.`);
  }
  return id;
}

async function findComment(ctx: MutationCtx, raw: string): Promise<Doc<'comments'>> {
  const id = ctx.db.normalizeId('comments', raw);
  const c = id && (await ctx.db.get(id));
  if (!c) throw new OpError('No comment with that commentId. JR may have deleted it.');
  return c;
}

async function run(ctx: MutationCtx, raw: unknown): Promise<Record<string, unknown>> {
  const { op, fields, clear } = cleanOp(raw);
  switch (op) {
    case 'part.set':
      return upsert(ctx, 'parts', op, fields, clear, { status: 'planned' }, ['title']);
    case 'milestone.set':
      return upsert(ctx, 'milestones', op, fields, clear, { status: 'ahead' }, ['title']);
    case 'post.add':
      return upsert(ctx, 'posts', op, fields, clear, { kind: 'update' }, ['title']);

    case 'picture.start': {
      const old = await byKey(ctx, 'pictures', fields.key);
      const now = Date.now();
      if (!old) await ctx.db.insert('pictures', { key: fields.key, ready: false, type: fields.type, bytes: fields.bytes, at: now, updatedAt: now });
      else if (!old.ready) await ctx.db.patch(old._id, { type: fields.type, bytes: fields.bytes });
      return { key: fields.key, uploadUrl: await ctx.storage.generateUploadUrl(), ...(old?.ready ? { note: 'This picture exists already. Finishing replaces its file.' } : {}) };
    }
    case 'music.start':
      return { key: fields.key, uploadUrl: await ctx.storage.generateUploadUrl() };

    case 'picture.finish': {
      const old = await byKey(ctx, 'pictures', fields.key);
      if (!old) throw new OpError(`picture.finish: no picture "${fields.key}". Send picture.start first.`);
      if (fields.storageId) {
        fields.storageId = await uploaded(ctx, fields.storageId, 'image/', `pictures:${fields.key}`);
        const file = (await ctx.db.system.get(fields.storageId as Id<'_storage'>))!;
        fields.type = file.contentType;
        fields.bytes = file.size;
      }
      const after = { ...old, ...fields };
      for (const n of ['storageId', 'alt', 'width', 'height']) if (after[n] === undefined) throw new OpError(`picture.finish: needs ${n}.`);
      // A picture's place in line is when it was first shown, not when the upload began.
      if (!old.ready && fields.at === undefined) fields.at = Date.now();
      const done = await upsert(ctx, 'pictures', op, { ...fields, ready: true }, clear, {}, []);
      if (old.storageId && fields.storageId && old.storageId !== fields.storageId) await ctx.storage.delete(old.storageId);
      return old.ready ? done : { ...done, result: 'created' };
    }
    case 'music.set': {
      const old = await byKey(ctx, 'songs', fields.key);
      if (fields.storageId) fields.storageId = await uploaded(ctx, fields.storageId, 'audio/', `songs:${fields.key}`);
      const done = await upsert(ctx, 'songs', op, fields, clear, {}, ['title', 'storageId']);
      if (old && fields.storageId && old.storageId !== fields.storageId) await ctx.storage.delete(old.storageId);
      return done;
    }

    case 'question.set': {
      const { reopen, ...rest } = fields;
      const old = await byKey(ctx, 'questions', rest.key);
      // JR's answer is his. Sending the old state again must not wipe it.
      if (old?.answeredBy === 'jr' && !reopen) {
        delete rest.status;
        delete rest.answer;
        const done = await upsert(ctx, 'questions', op, rest as { key: string }, clear.filter((c) => c !== 'answer'), {}, []);
        return { ...done, status: 'answered', answer: old.answer, answeredBy: 'jr' };
      }
      if (reopen) {
        rest.status = 'open';
        delete rest.answer;
        await leaveInbox(ctx, { kind: 'answer', question: rest.key });
        return upsert(ctx, 'questions', op, rest, [...clear, 'answer', 'answeredBy', 'answeredAt'], {}, ['title']);
      }
      if (rest.status === 'answered' && !rest.answer && !old?.answer) throw new OpError('question.set: an answered question needs answer.');
      if (rest.answer) rest.status = 'answered';
      if (rest.status === 'answered' && old?.status !== 'answered') Object.assign(rest, { answeredBy: 'lead', answeredAt: Date.now() });
      if (rest.status === 'open') clear.push('answer', 'answeredBy', 'answeredAt');
      return upsert(ctx, 'questions', op, rest, clear, { status: 'open' }, ['title']);
    }

    case 'status.set': {
      const old = await ctx.db.query('now').first();
      const patch: Record<string, any> = { at: Date.now(), ...fields };
      for (const c of clear) patch[c] = undefined;
      if (!old && !fields.headline) throw new OpError('status.set: the first one needs headline.');
      if (old) await ctx.db.patch(old._id, patch);
      else await ctx.db.insert('now', patch as any);
      await touch(ctx);
      return { result: old ? 'changed' : 'created' };
    }

    case 'commit.add':
      return { hash: fields.hash, result: (await addCommits(ctx, [fields as any])) ? 'created' : 'unchanged' };

    case 'comment.reply': {
      const c = await findComment(ctx, fields.commentId);
      const root = c.parent ? await findComment(ctx, c.parent) : c;
      const thread = await ctx.db.query('comments').withIndex('by_parent', (q) => q.eq('parent', root._id)).collect();
      const newest = c.author === 'jr' ? c : root;
      // The same words again after the same comment: a resend, not a second reply.
      const again = thread.find((r) => r.author === 'lead' && r.body === fields.body && r.at >= newest.at);
      if (again) return { commentId: again._id, result: 'unchanged' };
      const id = await ctx.db.insert('comments', { kind: root.kind, key: root.key, parent: root._id, author: 'lead', body: fields.body, at: Date.now() });
      if (c.author === 'jr' && c.state === 'new') await ctx.db.patch(c._id, { state: 'seen' });
      return { commentId: id, result: 'created' };
    }
    case 'comment.mark': {
      const c = await findComment(ctx, fields.commentId);
      if (c.author !== 'jr') throw new OpError('comment.mark: only JR’s comments have a state.');
      if (c.state === fields.state) return { commentId: c._id, result: 'unchanged' };
      await ctx.db.patch(c._id, { state: fields.state });
      return { commentId: c._id, result: 'changed' };
    }

    case 'secret.set': {
      const old = await ctx.db.query('secrets').withIndex('by_name', (q) => q.eq('name', fields.name)).unique();
      if (old) await ctx.db.patch(old._id, { value: fields.value });
      else await ctx.db.insert('secrets', { name: fields.name, value: fields.value });
      return { name: fields.name, result: 'set' };
    }
  }
  if (op.endsWith('.remove')) {
    const table = TABLES[op.split('.')[0]];
    const old = await byKey(ctx, table, fields.key);
    if (!old) return { key: fields.key, result: 'not there' };
    await ctx.db.delete(old._id);
    if (old.storageId) await ctx.storage.delete(old.storageId);
    if (table === 'questions') await leaveInbox(ctx, { kind: 'answer', question: old.key });
    await touch(ctx);
    return { key: fields.key, result: 'removed' };
  }
  throw new OpError(`${op} cannot be used here.`);
}

/* One op, one transaction: an op that fails changes nothing. */
export const apply = internalMutation({
  args: { op: v.any() },
  handler: async (ctx, { op }): Promise<Record<string, unknown>> => {
    try {
      return await run(ctx, op);
    } catch (e) {
      if (e instanceof OpError) throw new ConvexError({ code: 'bad-op', message: e.message });
      throw e;
    }
  },
});

/* JR's new comments and answers since a cursor, oldest first. */
export const inbox = internalQuery({
  args: { after: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, { after, limit = 50 }) => {
    const from = after ? Number(after) : 0;
    if (!Number.isInteger(from) || from < 0) throw new ConvexError({ code: 'bad-op', message: 'inbox: after must be a cursor from an earlier answer.' });
    const n = Math.floor(limit);
    const rows = await ctx.db.query('inbox').withIndex('by_seq', (q) => q.gt('seq', from)).take(n + 1);
    const items: Record<string, unknown>[] = [];
    for (const row of rows.slice(0, n)) {
      const cursor = String(row.seq);
      if (row.what.kind === 'comment') {
        const c = await ctx.db.get(row.what.id);
        if (!c) continue;
        const parent = c.parent ? await ctx.db.get(c.parent) : null;
        items.push({
          cursor, type: 'comment', commentId: c._id, body: c.body, state: c.state, at: c.at, ...(c.editedAt ? { editedAt: c.editedAt } : {}),
          on: { kind: c.kind, key: c.key, title: await titleOf(ctx, c.kind, c.key) },
          ...(parent ? { inThread: { commentId: parent._id, body: parent.body } } : {}),
        });
      } else {
        const q = await byKey(ctx, 'questions', row.what.question);
        if (q) items.push({ cursor, type: 'answer', answer: q.answer, at: q.answeredAt, on: { kind: 'question', key: q.key, title: q.title } });
      }
    }
    return { items, cursor: rows.length ? String(rows[Math.min(rows.length, n) - 1].seq) : String(from), more: rows.length > n };
  },
});

export const state = internalQuery({
  args: {},
  handler: async (ctx) => {
    const pick = (rows: any[], ...names: string[]) => rows.map((r) => Object.fromEntries(names.filter((n) => r[n] !== undefined).map((n) => [n, r[n]])));
    const now = await ctx.db.query('now').first();
    return {
      status: now && pick([now], 'headline', 'body', 'agentsRunning', 'at')[0],
      parts: pick(await ctx.db.query('parts').collect(), 'key', 'title', 'area', 'status', 'progress', 'who', 'where', 'order', 'updatedAt'),
      milestones: pick(await ctx.db.query('milestones').collect(), 'key', 'title', 'status', 'order'),
      questions: pick(await ctx.db.query('questions').collect(), 'key', 'title', 'status', 'answer', 'answeredBy'),
      pictures: pick(await ctx.db.query('pictures').withIndex('by_ready').order('desc').take(300), 'key', 'ready', 'caption', 'part', 'verdict', 'compareWith', 'at'),
      music: pick(await ctx.db.query('songs').collect(), 'key', 'title', 'mood'),
      posts: pick(await ctx.db.query('posts').withIndex('by_at').order('desc').take(100), 'key', 'kind', 'title', 'part', 'at'),
      openComments: (await ctx.db.query('comments').withIndex('by_author', (q) => q.eq('author', 'jr')).order('desc').take(300))
        .filter((c) => c.state !== 'done')
        .map((c) => ({ commentId: c._id, on: { kind: c.kind, key: c.key }, body: c.body.slice(0, 200), state: c.state, at: c.at })),
      lastCommit: pick(await ctx.db.query('commits').withIndex('by_at').order('desc').take(1), 'hash', 'message', 'branch', 'at')[0] ?? null,
      inboxCursor: String(await getMeta(ctx, 'inboxSeq')),
      passwordSet: !!(await ctx.db.query('password').first()),
      githubSecretSet: !!(await ctx.db.query('secrets').withIndex('by_name', (q) => q.eq('name', 'github')).unique()),
    };
  },
});
