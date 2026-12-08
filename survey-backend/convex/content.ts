import type { Doc } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';

export const SEASON_DEFAULT = 1;

export async function getConfig<T>(ctx: QueryCtx, name: string, fallback: T): Promise<T> {
  const row = await ctx.db.query('config').withIndex('by_name', (q) => q.eq('name', name)).unique();
  return row ? (row.value as T) : fallback;
}

export async function setConfig(ctx: MutationCtx, name: string, value: unknown) {
  const row = await ctx.db.query('config').withIndex('by_name', (q) => q.eq('name', name)).unique();
  if (row) await ctx.db.patch(row._id, { value });
  else await ctx.db.insert('config', { name, value });
}

export function isOpen(doc: Doc<'docs'>, now: number): boolean {
  if (doc.declassifiedAt !== undefined) return true;
  if (doc.unlock.kind === 'open') return true;
  if (doc.unlock.kind === 'date') return doc.unlock.at <= now;
  return false;
}

/* What a locked file says about how it opens. */
export function clearance(doc: Doc<'docs'>): string {
  if (doc.hint) return doc.hint;
  switch (doc.unlock.kind) {
    case 'find':
      return `Released when case ${doc.unlock.sid} is logged.`;
    case 'count':
      return `Released when ${doc.unlock.n} cases have been logged.`;
    case 'date':
      {
      const d = new Date(doc.unlock.at);
      const m = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'][d.getUTCMonth()];
      return `Scheduled for release ${m} ${d.getUTCDate()}, ${d.getUTCFullYear()}.`;
    }
    case 'phrase':
      return 'Released on submission of a release phrase.';
    default:
      return '';
  }
}

/* Count of discrepancies logged by anyone. */
export async function loggedCount(ctx: QueryCtx): Promise<number> {
  const all = await ctx.db.query('discrepancies').collect();
  return all.filter((d) => d.finds > 0).length;
}

/* Opens every file a new find or a new total has earned. */
export async function declassify(ctx: MutationCtx, by: string, now: number, sidKey: string | null) {
  const logged = await loggedCount(ctx);
  const docs = await ctx.db.query('docs').collect();
  const opened: string[] = [];
  for (const doc of docs) {
    if (doc.declassifiedAt !== undefined) continue;
    const u = doc.unlock;
    const earned =
      (u.kind === 'find' && sidKey !== null && u.sid.toLowerCase() === sidKey) ||
      (u.kind === 'count' && logged >= u.n);
    if (earned) {
      await ctx.db.patch(doc._id, { declassifiedAt: now, declassifiedBy: by });
      opened.push(doc.slug);
    }
  }
  return opened;
}
