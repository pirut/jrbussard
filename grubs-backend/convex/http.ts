import { httpRouter } from 'convex/server';
import { ConvexError } from 'convex/values';
import { httpAction } from './_generated/server';
import type { ActionCtx } from './_generated/server';
import { internal } from './_generated/api';
import { hmacSha256, sameDigest, sha256 } from './crypto';
import { cleanOp, OpError } from './opFormat';

const http = httpRouter();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const MAX_OPS = 500;

async function doOp(ctx: ActionCtx, raw: unknown): Promise<unknown> {
  const { op, fields } = cleanOp(raw);
  if (op === 'inbox') return ctx.runQuery(internal.agent.inbox, fields);
  if (op === 'state') return ctx.runQuery(internal.agent.state, {});
  if (op === 'password.set') {
    await ctx.runAction(internal.passwords.set, { password: fields.password });
    return { result: 'set', note: 'All sessions were ended.' };
  }
  return ctx.runMutation(internal.agent.apply, { op: raw });
}

/* The lead agent's door. See docs/grubs-board.md. */
http.route({
  path: '/agent',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const want = (process.env.GRUBS_AGENT_KEY_SHA256 ?? '').trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(want)) return json({ ok: false, error: 'GRUBS_AGENT_KEY_SHA256 is not set on this deployment.' }, 503);
    const key = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1] ?? '';
    if (!sameDigest(await sha256(key), want)) return json({ ok: false, error: 'Wrong or missing key.' }, 401);

    const text = await req.text();
    if (text.length > 2_000_000) return json({ ok: false, error: 'Too large. Send fewer ops at once.' }, 413);
    let body: any;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ ok: false, error: 'The body is not JSON.' }, 400);
    }
    if (body && typeof body === 'object' && 'ops' in body && !Array.isArray(body.ops)) return json({ ok: false, error: '"ops" must be a list.' }, 400);
    const ops: unknown[] = Array.isArray(body?.ops) ? body.ops : [body];
    if (ops.length > MAX_OPS) return json({ ok: false, error: `At most ${MAX_OPS} ops at once.` }, 413);

    // In order. A failed op changes nothing and does not stop the others.
    const results: Record<string, unknown>[] = [];
    for (const op of ops) {
      try {
        results.push({ ok: true, ...((await doOp(ctx, op)) as object) });
      } catch (e) {
        const known = e instanceof OpError ? e.message : e instanceof ConvexError ? (e.data as { message?: string })?.message : undefined;
        results.push({ ok: false, error: known ?? 'The server failed on this op. It changed nothing; send it again.' });
      }
    }
    const ok = results.every((r) => r.ok);
    const firstBad = results.findIndex((r) => !r.ok);
    return json({ ok, ...(ok ? {} : { error: ops.length > 1 ? `Op ${firstBad}: ${results[firstBad].error}` : results[firstBad].error }), results }, ok ? 200 : 422);
  }),
});

http.route({
  path: '/github',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const secret = await ctx.runQuery(internal.github.secretValue, { name: 'github' });
    if (!secret) return json({ ok: false, error: 'Not set up.' }, 503);
    const raw = await req.arrayBuffer();
    const sig = req.headers.get('X-Hub-Signature-256') ?? '';
    if (!sameDigest(sig, `sha256=${await hmacSha256(secret, raw)}`)) return json({ ok: false, error: 'Bad signature.' }, 401);
    const event = req.headers.get('X-GitHub-Event');
    if (event === 'ping') return json({ ok: true, pong: true });
    if (event !== 'push') return json({ ok: true, ignored: event });
    let body: any;
    try {
      body = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      return json({ ok: false, error: 'Set the webhook’s content type to application/json.' }, 400);
    }
    const branch = /^refs\/heads\/(.+)$/.exec(String(body?.ref ?? ''))?.[1];
    if (!branch || !Array.isArray(body.commits)) return json({ ok: true, added: 0 });
    const commits = body.commits
      .filter((c: any) => typeof c?.id === 'string' && /^[0-9a-f]{40,64}$/.test(c.id))
      .map((c: any) => ({ hash: c.id, message: String(c.message ?? '').slice(0, 2000), branch: branch.slice(0, 200), at: Date.parse(c.timestamp) || Date.now() }));
    let added = 0;
    for (let i = 0; i < commits.length; i += 200) added += await ctx.runMutation(internal.github.push, { commits: commits.slice(i, i + 200) });
    return json({ ok: true, added });
  }),
});

export default http;
