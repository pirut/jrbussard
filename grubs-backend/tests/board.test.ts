import { createHash, createHmac } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api, internal } from '../convex/_generated/api';
import { MAX_OVERALL, MAX_PER_CLIENT, SESSION_MS } from '../convex/session';
import { firstLine, partOf } from '../convex/github';

const modules = import.meta.glob('../convex/**/*.ts');
const KEY = 'test-agent-key';
const PASSWORD = 'warm wool socks';
const SECRET = 'a-long-webhook-secret';

const make = () => convexTest(schema, modules);
type T = ReturnType<typeof make>;

async function call(t: T, body: unknown, key: string | null = KEY) {
  const res = await t.fetch('/agent', {
    method: 'POST',
    headers: key === null ? {} : { Authorization: `Bearer ${key}` },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as any };
}
const one = async (t: T, op: unknown) => {
  const r = await call(t, op);
  expect(r.body.error).toBeUndefined();
  return r.body.results[0];
};
async function signedIn(t: T) {
  await one(t, { op: 'password.set', password: PASSWORD });
  return t.action(api.passwords.signIn, { password: PASSWORD });
}
const store = (t: T, type = 'image/png', text = 'x') => t.run((ctx) => ctx.storage.store(new Blob([text], { type })));
/* convex-test keeps no contentType; the real backend does. */
async function typedFile(t: T, type: string, text = 'x') {
  const id = await store(t, type, text);
  await t.run(async (ctx) => {
    if (!(await ctx.db.system.get(id))?.contentType) await (ctx.db as any).patch(id, { contentType: type });
  });
  return id;
}

beforeEach(() => {
  vi.stubEnv('GRUBS_AGENT_KEY_SHA256', createHash('sha256').update(KEY).digest('hex'));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('sign in', () => {
  it('says "unset" until the lead sets a password, then opens a session', async () => {
    const t = make();
    expect(await t.query(api.session.check, {})).toBe('unset');
    await expect(t.action(api.passwords.signIn, { password: 'anything' })).rejects.toThrow(/Not set up/);
    const { token } = await signedIn(t);
    expect(await t.query(api.session.check, {})).toBe('out');
    expect(await t.query(api.session.check, { token })).toBe('in');
    await expect(t.action(api.passwords.signIn, { password: 'wrong' })).rejects.toThrow(/not the password/);
  });

  it('stores neither the password nor the token', async () => {
    const t = make();
    const { token, device } = await signedIn(t);
    const all = await t.run(async (ctx) => JSON.stringify([await ctx.db.query('password').collect(), await ctx.db.query('sessions').collect(), await ctx.db.query('devices').collect()]));
    for (const s of [PASSWORD, token, device]) expect(all).not.toContain(s);
  });

  it('ends a session after 60 days, on sign out, everywhere, and on a new password', async () => {
    const t = make();
    const a = await signedIn(t);
    const b = await t.action(api.passwords.signIn, { password: PASSWORD });
    await t.mutation(api.session.signOut, { token: a.token });
    expect(await t.query(api.session.check, { token: a.token })).toBe('out');
    expect(await t.query(api.session.check, { token: b.token })).toBe('in');
    const c = await t.action(api.passwords.signIn, { password: PASSWORD });
    await t.mutation(api.session.signOutEverywhere, { token: c.token });
    expect(await t.query(api.session.check, { token: b.token })).toBe('out');
    const d = await t.action(api.passwords.signIn, { password: PASSWORD });
    await one(t, { op: 'password.set', password: 'another long one' });
    expect(await t.query(api.session.check, { token: d.token })).toBe('out');
    await expect(t.action(api.passwords.signIn, { password: PASSWORD })).rejects.toThrow(/not the password/);
    const e = await t.action(api.passwords.signIn, { password: 'another long one' });
    vi.useFakeTimers({ now: Date.now() + SESSION_MS + 1000, toFake: ['Date'] });
    expect(await t.query(api.session.check, { token: e.token })).toBe('out');
    await expect(t.query(api.board.top, { token: e.token })).rejects.toThrow(/Sign in/);
    await t.mutation(internal.session.sweep, {});
    expect(await t.run(async (ctx) => (await ctx.db.query('sessions').collect()).length)).toBe(0);
  });

  it('limits tries per client, and forgets them after the window', async () => {
    const t = make();
    const go = (ip: string) => t.mutation(internal.session.reserveTry, { ip });
    for (let i = 0; i < MAX_PER_CLIENT; i++) expect((await go('1.1.1.1')).ok).toBe(true);
    expect((await go('1.1.1.1')).ok).toBe(false);
    expect((await go('2.2.2.2')).ok).toBe(true);
    vi.useFakeTimers({ now: Date.now() + 15 * 60_000 + 1, toFake: ['Date'] });
    expect((await go('1.1.1.1')).ok).toBe(true);
  });

  it('limits tries overall, but a browser that signed in before still gets in', async () => {
    const t = make();
    const { device } = await signedIn(t);
    for (let i = 0; i < MAX_OVERALL; i++) expect((await t.mutation(internal.session.reserveTry, { ip: `10.0.0.${i}` })).ok).toBe(true);
    await expect(t.action(api.passwords.signIn, { password: PASSWORD })).rejects.toThrow(/Too many tries/);
    await expect(t.action(api.passwords.signIn, { password: PASSWORD, device: 'made-up' })).rejects.toThrow(/Too many tries/);
    const again = await t.action(api.passwords.signIn, { password: PASSWORD, device });
    expect(await t.query(api.session.check, { token: again.token })).toBe('in');
    // A known browser cannot guess forever either.
    for (let i = 0; i < MAX_PER_CLIENT; i++) await expect(t.action(api.passwords.signIn, { password: 'no', device })).rejects.toThrow(/not the password/);
    await expect(t.action(api.passwords.signIn, { password: PASSWORD, device })).rejects.toThrow(/Too many tries/);
  });

  it('gives the tries back after a right password', async () => {
    const t = make();
    await signedIn(t);
    for (let i = 0; i < MAX_OVERALL + 5; i++) {
      const r = await t.mutation(internal.session.reserveTry, { ip: '3.3.3.3' });
      expect(r.ok).toBe(true);
      const passwordId = await t.run(async (ctx) => (await ctx.db.query('password').first())!._id);
      await t.mutation(internal.session.open, { passwordId, tokenHash: `t${i}`, deviceHash: `d${i}`, keys: r.keys });
    }
  });
});

describe('every public function checks the session', () => {
  /* Read from the modules themselves, so a new function cannot be forgotten. */
  const OPEN = new Set(['session.check', 'session.signOut', 'passwords.signIn']);
  it('refuses without one, with nothing leaked', async () => {
    const t = make();
    await signedIn(t);
    await one(t, { op: 'part.set', key: 'p', title: 'Very secret title' });
    const found: string[] = [];
    for (const [path, load] of Object.entries(modules)) {
      const name = /convex\/(\w+)\.ts$/.exec(path)?.[1];
      if (!name) continue;
      for (const [fn, f] of Object.entries((await load()) as Record<string, any>)) {
        if (!f?.isPublic || !(f.isQuery || f.isMutation || f.isAction)) continue;
        const id = `${name}.${fn}`;
        found.push(id);
        if (OPEN.has(id)) continue;
        expect(f.isAction, `${id} is a public action`).toBeFalsy();
        const commentId = await t.run((ctx) => ctx.db.insert('comments', { kind: 'general', key: '', author: 'jr', body: 'Very secret title', state: 'new', at: 1 }));
        const args: Record<string, unknown> = {
          'board.pictures': { limit: 5 }, 'board.notes': { limit: 5 }, 'board.feed': { show: 'all', limit: 5 }, 'board.thread': { kind: 'part', key: 'p' },
          'board.comment': { kind: 'part', key: 'p', body: 'x', clientKey: 'c' }, 'board.editComment': { id: commentId, body: 'x' }, 'board.deleteComment': { id: commentId },
          'board.answer': { key: 'p', answer: 'x' }, 'board.part': { key: 'p' }, 'board.onePicture': { key: 'p' }, 'board.onePost': { key: 'p' }, 'board.oneQuestion': { key: 'p' },
        };
        const ref = (api as any)[name][fn];
        const run = (a: any) => (f.isQuery ? t.query(ref, a) : t.mutation(ref, a));
        for (const token of ['', 'guess', 'x'.repeat(500)]) {
          const err = await run({ ...(args[id] as object), token }).then(() => null, (e: Error) => e);
          expect(err, `${id} answered without a session`).toBeTruthy();
          expect(String(err), id).toMatch(/Sign in first/);
          expect(String(err)).not.toMatch(/secret/);
        }
      }
    }
    expect(found.length).toBeGreaterThanOrEqual(17);
    expect([...OPEN].every((x) => found.includes(x))).toBe(true);
  });

  it('the page only calls functions that exist', () => {
    const backend = readFileSync(resolve(__dirname, '../convex/board.ts'), 'utf8');
    const names = new Set([...backend.matchAll(/export const (\w+)\s*=/g)].map((m) => m[1]));
    const dir = resolve(__dirname, '../../src/grubs');
    let n = 0;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.js')))
      for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/boardApi\.(\w+)/g)) {
        n++;
        expect(names.has(m[1]), `${f} uses missing board.${m[1]}`).toBe(true);
      }
    expect(n).toBeGreaterThanOrEqual(12);
  });
});

describe('agent door', () => {
  it('needs the right key, and a fingerprint on the deployment', async () => {
    const t = make();
    expect((await call(t, { op: 'state' }, null)).status).toBe(401);
    expect((await call(t, { op: 'state' }, 'nope')).status).toBe(401);
    expect((await call(t, { op: 'state' }, createHash('sha256').update(KEY).digest('hex'))).status).toBe(401);
    expect((await call(t, { op: 'state' })).status).toBe(200);
    vi.stubEnv('GRUBS_AGENT_KEY_SHA256', '');
    expect((await call(t, { op: 'state' }, '')).status).toBe(503);
  });

  it('says plainly what is wrong and goes on with the next op', async () => {
    const t = make();
    const r = await call(t, { ops: [
      { op: 'part.set', key: 'a', title: 'A' }, { op: 'part.set', key: 'b' }, { op: 'part.set', key: 'c', title: 'C', colour: 'red' },
      { op: 'part.set', key: 'd', title: 'D', progress: 120 }, { op: 'nope' }, { op: 'constructor' }, { op: 'part.set', key: 'e', title: 'E' },
    ] });
    expect(r.status).toBe(422);
    expect(r.body.results.map((x: any) => x.ok)).toEqual([true, false, false, false, false, false, true]);
    expect(r.body.results[1].error).toMatch(/needs title/);
    expect(r.body.results[2].error).toMatch(/no field "colour".*It takes/);
    expect(r.body.results[3].error).toMatch(/0 to 100/);
    expect(r.body.results[4].error).toMatch(/Known: part.set/);
    expect((await call(t, '{')).status).toBe(400);
    expect((await call(t, { ops: 'x' })).status).toBe(400);
    expect((await call(t, 'null')).status).toBe(422);
    const bad = await call(t, { op: 'password.set', password: 'short' });
    expect(JSON.stringify(bad.body)).not.toContain('short"');
  });

  it('the same state sent twice changes nothing', async () => {
    const t = make();
    const { token } = await signedIn(t);
    const ops = [
      { op: 'part.set', key: 'p', title: 'Part', status: 'working', progress: 40, dependsOn: ['later'] },
      { op: 'milestone.set', key: 'm', title: 'Mile', status: 'now' },
      { op: 'post.add', key: 'u1', kind: 'update', title: 'Up', body: 'Text', part: 'p' },
      { op: 'question.set', key: 'q', title: 'Which?', options: ['A', 'B'], status: 'open' },
      { op: 'commit.add', hash: 'a'.repeat(40), message: 'p: first', branch: 'main', at: 1000 },
    ];
    expect((await call(t, { ops })).body.results.map((r: any) => r.result)).toEqual(Array(5).fill('created'));
    const before = await t.query(api.board.top, { token });
    vi.useFakeTimers({ now: Date.now() + 5000, toFake: ['Date'] });
    expect((await call(t, { ops })).body.results.map((r: any) => r.result)).toEqual(Array(5).fill('unchanged'));
    expect((await t.query(api.board.top, { token })).changedAt).toBe(before.changedAt);
    expect(await t.query(api.board.parts, { token })).toHaveLength(1);
    // A field left out stays; null empties it.
    await one(t, { op: 'part.set', key: 'p', progress: 60 });
    expect(await t.query(api.board.part, { token, key: 'p' })).toMatchObject({ title: 'Part', status: 'working', progress: 60 });
    await one(t, { op: 'part.set', key: 'p', progress: null });
    expect((await t.query(api.board.part, { token, key: 'p' }))!.progress).toBeUndefined();
    const page = await t.query(api.board.part, { token, key: 'p' });
    expect(page!.history.map((h) => h.type).sort()).toEqual(['commit', 'post']);
  });

  it('shows a picture only when finished, and removes its file with it', async () => {
    const t = make();
    const { token } = await signedIn(t);
    expect((await one(t, { op: 'picture.start', key: 'pic', type: 'image/png', bytes: 1 })).uploadUrl).toBeTruthy();
    expect((await t.query(api.board.pictures, { token, limit: 5 })).items).toEqual([]);
    const storageId = await typedFile(t, 'image/png');
    const finish = { op: 'picture.finish', key: 'pic', storageId, alt: 'A thing', width: 4, height: 3 };
    expect((await one(t, finish)).result).toBe('created');
    expect((await one(t, finish)).result).toBe('unchanged');
    const shown = (await t.query(api.board.pictures, { token, limit: 5 })).items;
    expect(shown).toHaveLength(1);
    expect(shown[0].url).toBeTruthy();
    // The same file cannot serve two pictures, or removing one would break the other.
    await one(t, { op: 'picture.start', key: 'pic2', type: 'image/png', bytes: 1 });
    expect((await call(t, { ...finish, key: 'pic2' })).body.error).toMatch(/already belongs/);
    expect((await call(t, { ...finish, key: 'other' })).body.error).toMatch(/picture.start first/);
    expect((await one(t, { op: 'picture.remove', key: 'pic' })).result).toBe('removed');
    expect((await one(t, { op: 'picture.remove', key: 'pic' })).result).toBe('not there');
    expect(await t.run((ctx) => ctx.storage.getUrl(storageId))).toBeNull();
  });

  it('plays a song from an uploaded audio file only', async () => {
    const t = make();
    const { token } = await signedIn(t);
    const img = await typedFile(t, 'image/png');
    expect((await call(t, { op: 'music.set', key: 's', title: 'Song', storageId: img })).body.error).toMatch(/type "image\/png"/);
    await one(t, { op: 'music.set', key: 's', title: 'Song', mood: 'calm', storageId: await typedFile(t, 'audio/mpeg') });
    expect((await t.query(api.board.songs, { token }))[0]).toMatchObject({ key: 's', mood: 'calm' });
  });

  it('keeps JR’s answer when the lead sends the old question again', async () => {
    const t = make();
    const { token } = await signedIn(t);
    const q = { op: 'question.set', key: 'q', title: 'Which?', options: ['A', 'B'], status: 'open' };
    await one(t, q);
    expect((await t.query(api.board.top, { token })).waiting).toHaveLength(1);
    await t.mutation(api.board.answer, { token, key: 'q', answer: 'B' });
    expect(await one(t, q)).toMatchObject({ result: 'unchanged', status: 'answered', answer: 'B' });
    expect((await t.query(api.board.top, { token })).waiting).toHaveLength(0);
    expect((await one(t, { op: 'inbox' })).items).toMatchObject([{ type: 'answer', answer: 'B', on: { key: 'q' } }]);
    await one(t, { ...q, reopen: true });
    expect((await t.query(api.board.top, { token })).waiting[0].answer).toBeUndefined();
    expect((await one(t, { op: 'inbox' })).items).toEqual([]);
  });
});

describe('comments', () => {
  it('go to the lead once, in order, and come back with state and replies', async () => {
    const t = make();
    const { token } = await signedIn(t);
    await one(t, { op: 'part.set', key: 'p', title: 'Part' });
    const a = { token, kind: 'part' as const, key: 'p', body: ' Too dark ', clientKey: 'c1' };
    const id = await t.mutation(api.board.comment, a);
    expect(await t.mutation(api.board.comment, a)).toBe(id);
    await t.mutation(api.board.comment, { token, kind: 'general', key: '', body: 'Nice', clientKey: 'c2' });
    const first = await one(t, { op: 'inbox', limit: 1 });
    expect(first).toMatchObject({ more: true, items: [{ commentId: id, body: 'Too dark', state: 'new', on: { kind: 'part', key: 'p', title: 'Part' } }] });
    const second = await one(t, { op: 'inbox', after: first.cursor });
    expect(second.items.map((i: any) => i.body)).toEqual(['Nice']);
    expect((await one(t, { op: 'inbox', after: second.cursor })).items).toEqual([]);

    const reply = { op: 'comment.reply', commentId: id, body: 'Making it warmer.' };
    expect((await one(t, reply)).result).toBe('created');
    expect((await one(t, reply)).result).toBe('unchanged');
    expect((await t.query(api.board.top, { token })).newReplies).toBe(1);
    await t.mutation(api.board.repliesSeen, { token });
    expect((await t.query(api.board.top, { token })).newReplies).toBe(0);
    let thread = await t.query(api.board.thread, { token, kind: 'part', key: 'p' });
    expect(thread).toMatchObject([{ state: 'seen', replies: [{ author: 'lead', body: 'Making it warmer.' }] }]);
    await one(t, { op: 'comment.mark', commentId: id, state: 'done' });

    // An edit is news again, and comes after everything read so far.
    await t.mutation(api.board.editComment, { token, id, body: 'Too dark still' });
    const news = await one(t, { op: 'inbox', after: second.cursor });
    expect(news.items).toMatchObject([{ body: 'Too dark still', state: 'new' }]);
    // So is an answer inside the thread.
    await t.mutation(api.board.comment, { token, kind: 'general', key: '', body: 'Better!', clientKey: 'c3', replyTo: id });
    expect((await one(t, { op: 'inbox', after: news.cursor })).items).toMatchObject([{ body: 'Better!', on: { key: 'p' }, inThread: { commentId: id } }]);

    await expect(t.mutation(api.board.editComment, { token, id: thread[0].replies[0].id, body: 'x' })).rejects.toThrow(/Only your own/);
    await t.mutation(api.board.deleteComment, { token, id });
    thread = await t.query(api.board.thread, { token, kind: 'part', key: 'p' });
    expect(thread).toEqual([]);
    expect((await one(t, { op: 'inbox' })).items.map((i: any) => i.body)).toEqual(['Nice']);
    expect((await call(t, reply)).body.error).toMatch(/deleted/);
    await expect(t.mutation(api.board.comment, { token, kind: 'part', key: 'gone', body: 'x', clientKey: 'c9' })).rejects.toThrow(/no longer/);
    await expect(t.mutation(api.board.comment, { token, kind: 'general', key: '', body: '  ', clientKey: 'c9' })).rejects.toThrow(/Write something/);
  });
});

describe('github', () => {
  const push = (n: number, ref = 'refs/heads/agent/campfire') => ({
    ref,
    commits: Array.from({ length: n }, (_, i) => ({
      id: String(i).padStart(40, '0'), message: `Commit ${i} <someone@example.com>\n\nMore`, timestamp: new Date(1_700_000_000_000 + i * 1000).toISOString(),
      author: { email: 'someone@example.com' },
    })),
  });
  const send = (t: T, event: string, body: unknown, secret = SECRET) => {
    const raw = JSON.stringify(body);
    return t.fetch('/github', { method: 'POST', body: raw, headers: { 'X-GitHub-Event': event, 'X-Hub-Signature-256': `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}` } });
  };

  it('checks the signature and stores each commit once, without addresses', async () => {
    const t = make();
    expect((await send(t, 'ping', {})).status).toBe(503);
    const { token } = await signedIn(t);
    await one(t, { op: 'part.set', key: 'campfire', title: 'Campfire' });
    await one(t, { op: 'secret.set', name: 'github', value: SECRET });
    expect((await send(t, 'ping', {})).status).toBe(200);
    expect((await send(t, 'push', push(1), 'other-secret')).status).toBe(401);
    expect((await t.fetch('/github', { method: 'POST', body: '{}' })).status).toBe(401);
    expect(await (await send(t, 'push', push(450))).json()).toMatchObject({ added: 450 });
    expect(await (await send(t, 'push', push(451, 'refs/heads/main'))).json()).toMatchObject({ added: 1 });
    expect(await (await send(t, 'push', { ref: 'refs/tags/v1', commits: [] })).json()).toMatchObject({ added: 0 });
    const rows = await t.run((ctx) => ctx.db.query('commits').collect());
    expect(rows).toHaveLength(451);
    expect(JSON.stringify(rows)).not.toContain('@');
    expect(rows[0]).toMatchObject({ message: 'Commit 0', branch: 'agent/campfire', part: 'campfire' });
    const feed = await t.query(api.board.feed, { token, show: 'commit', limit: 40 });
    expect(feed.items[0]).toMatchObject({ type: 'commit', message: 'Commit 450' });
    expect(JSON.stringify((await one(t, { op: 'state' })))).not.toContain(SECRET);
  });

  it('ties a commit to a part by its first line or branch', () => {
    const keys = new Set(['campfire', 'voice']);
    expect(partOf('campfire: warmer', 'main', keys)).toBe('campfire');
    expect(partOf('[voice] listen', 'main', keys)).toBe('voice');
    expect(partOf('feat(voice): listen', 'main', keys)).toBe('voice');
    expect(partOf('Fix it', 'agent/voice', keys)).toBe('voice');
    expect(partOf('Fix it', 'main', keys)).toBeUndefined();
    expect(firstLine('\nbody')).toBe('(no message)');
  });
});
