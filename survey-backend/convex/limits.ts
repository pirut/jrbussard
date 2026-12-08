import type { MutationCtx } from './_generated/server';
import { ConvexError } from 'convex/values';

/* Fixed-window counter. Throws an in-voice error when the window is full. */
export async function hit(ctx: MutationCtx, key: string, max: number, windowMs: number, now = Date.now()) {
  const window = Math.floor(now / windowMs);
  const row = await ctx.db.query('limits').withIndex('by_key', (q) => q.eq('key', key)).unique();
  if (!row) {
    await ctx.db.insert('limits', { key, window, count: 1 });
    return;
  }
  if (row.window !== window) {
    await ctx.db.patch(row._id, { window, count: 1 });
    return;
  }
  if (row.count >= max) {
    throw new ConvexError({ code: 'slow', message: 'The line is busy. Wait a minute and try again.' });
  }
  await ctx.db.patch(row._id, { count: row.count + 1 });
}
