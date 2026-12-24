import { ConvexError } from 'convex/values';
import { customMutation, customQuery } from 'convex-helpers/server/customFunctions';
import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import type { MutationCtx, QueryCtx } from './_generated/server';
import { sha256 } from './crypto';

export function fail(code: string, message: string): never {
  throw new ConvexError({ code, message });
}

export async function findSession(ctx: QueryCtx, token: string) {
  if (!token || token.length > 200) return null;
  const tokenHash = await sha256(token);
  const row = await ctx.db.query('sessions').withIndex('by_token', (q) => q.eq('tokenHash', tokenHash)).unique();
  return row && row.expiresAt > Date.now() ? row : null;
}

const signedIn = async (ctx: QueryCtx, { token }: { token: string }) => {
  if (!(await findSession(ctx, token))) fail('signed-out', 'Sign in first.');
  return { ctx: {}, args: {} };
};

/* Every public query and mutation of the board is built from these two, so
   none can run without a live session. */
export const jrQuery = customQuery(query, { args: { token: v.string() }, input: signedIn });
export const jrMutation = customMutation(mutation, { args: { token: v.string() }, input: signedIn });

export async function getMeta(ctx: QueryCtx, name: string): Promise<number> {
  return (await ctx.db.query('meta').withIndex('by_name', (q) => q.eq('name', name)).unique())?.value ?? 0;
}

export async function setMeta(ctx: MutationCtx, name: string, value: number) {
  const row = await ctx.db.query('meta').withIndex('by_name', (q) => q.eq('name', name)).unique();
  if (row) await ctx.db.patch(row._id, { value });
  else await ctx.db.insert('meta', { name, value });
}

/* The board changed: moves "last change" at the top. */
export const touch = (ctx: MutationCtx) => setMeta(ctx, 'changedAt', Date.now());

type What = { kind: 'comment'; id: import('./_generated/dataModel').Id<'comments'> } | { kind: 'answer'; question: string };
const refOf = (w: What) => (w.kind === 'comment' ? `comment:${w.id}` : `answer:${w.question}`);

export async function leaveInbox(ctx: MutationCtx, what: What) {
  for (const row of await ctx.db.query('inbox').withIndex('by_ref', (q) => q.eq('ref', refOf(what))).collect()) await ctx.db.delete(row._id);
}

/* New or changed words from JR go to the end of the line, once. */
export async function enterInbox(ctx: MutationCtx, what: What) {
  await leaveInbox(ctx, what);
  const seq = (await getMeta(ctx, 'inboxSeq')) + 1;
  await setMeta(ctx, 'inboxSeq', seq);
  await ctx.db.insert('inbox', { seq, ref: refOf(what), what });
}
