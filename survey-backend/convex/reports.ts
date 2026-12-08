import type { MutationCtx } from './_generated/server';
import { internalMutation } from './_generated/server';
import { v } from 'convex/values';
import { hit } from './limits';
import { CleanReport, reportRef } from './reportFormat';
import { agentKey } from './code';

/* Stores a checked report and returns its reference number. */
export async function saveReport(ctx: MutationCtx, r: CleanReport, now = Date.now()): Promise<string> {
  await hit(ctx, 'report:*', 30, 60_000, now);
  if (r.player) await hit(ctx, `report:${agentKey(r.player)}`, 5, 600_000, now);
  const seqRow = await ctx.db.query('config').withIndex('by_name', (q) => q.eq('name', 'reportSeq')).unique();
  const n = ((seqRow?.value as number | undefined) ?? 0) + 1;
  if (seqRow) await ctx.db.patch(seqRow._id, { value: n });
  else await ctx.db.insert('config', { name: 'reportSeq', value: n });
  const ref = reportRef(n);
  await ctx.db.insert('reports', { ...r, ref, at: now, status: 'new' });
  return ref;
}

/* Used by the HTTP endpoint, which has already run cleanReport. */
export const submit = internalMutation({
  args: { report: v.any() },
  handler: async (ctx, { report }) => {
    return await saveReport(ctx, report as CleanReport);
  },
});
