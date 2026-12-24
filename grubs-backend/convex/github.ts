/* Commits from GitHub's push webhook, each stored once. */
import { v } from 'convex/values';
import { internalMutation, internalQuery } from './_generated/server';
import type { MutationCtx } from './_generated/server';
import { touch } from './lib';

export const secretValue = internalQuery({
  args: { name: v.string() },
  handler: async (ctx, { name }) => (await ctx.db.query('secrets').withIndex('by_name', (q) => q.eq('name', name)).unique())?.value ?? null,
});

/* First line only, and never an e-mail address. */
export function firstLine(message: string): string {
  const line = message.split(/\r?\n/)[0].replace(/<?[^\s<>()]+@[^\s<>()]+\.[A-Za-z]{2,}>?/g, '').replace(/\s+/g, ' ').trim();
  return (line || '(no message)').slice(0, 300);
}

/* A commit belongs to a part when its first line names the part's key
   ("campfire: warmer light", "[campfire] ...", "feat(campfire): ...") or its
   branch has the key as a segment ("agent/campfire"). */
export function partOf(message: string, branch: string, keys: Set<string>): string | undefined {
  const head = message.match(/^\s*(?:\w+\(([^)]+)\)|\[([^\]]+)\]|([\w.:-]+?))(?::|\s|$)/);
  for (const c of head ? [head[1], head[2], head[3]] : []) if (c && keys.has(c)) return c;
  return branch.split('/').find((seg) => keys.has(seg));
}

export type NewCommit = { hash: string; message: string; branch: string; at: number; part?: string };

export async function addCommits(ctx: MutationCtx, commits: NewCommit[]) {
  let added = 0;
  const keys = new Set((await ctx.db.query('parts').collect()).map((p) => p.key));
  for (const c of commits) {
    const old = await ctx.db.query('commits').withIndex('by_hash', (q) => q.eq('hash', c.hash)).unique();
    if (old) {
      if (c.part && c.part !== old.part) await ctx.db.patch(old._id, { part: c.part });
      continue;
    }
    const message = firstLine(c.message);
    // A wrong clock on some machine must not pin a commit to the top forever.
    const at = Math.min(c.at, Date.now());
    await ctx.db.insert('commits', { hash: c.hash, message, branch: c.branch, at, part: c.part ?? partOf(message, c.branch, keys) });
    added++;
  }
  if (added) await touch(ctx);
  return added;
}

export const push = internalMutation({
  args: { commits: v.array(v.object({ hash: v.string(), message: v.string(), branch: v.string(), at: v.number() })) },
  handler: (ctx, { commits }) => addCommits(ctx, commits),
});
