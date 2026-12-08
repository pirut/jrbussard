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
  if (doc.declassifiedAt !== undefined) return doc.declassifiedAt <= now;
  if (doc.notBefore !== undefined && doc.notBefore > now) return false;
  if (doc.unlock.kind === 'open') return true;
  if (doc.unlock.kind === 'date') return doc.unlock.at <= now;
  return false;
}

function day(at: number): string {
  const d = new Date(at);
  const m = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'][d.getUTCMonth()];
  return `${m} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/* What a locked file says about how it opens. */
export function clearance(doc: Doc<'docs'>): string {
  if (doc.hint) return doc.hint;
  const after = doc.notBefore !== undefined && doc.notBefore > Date.now() ? ` Not before ${day(doc.notBefore)}.` : '';
  if (doc.kind === 'journal') {
    // Journal pages never say which case they wait for: finding the next case is the puzzle.
    if (doc.declassifiedAt !== undefined) return `Received. Released ${day(doc.declassifiedAt)}.`;
    if (doc.unlock.kind === 'find') {
      const n = doc.minFinders ?? 1;
      return `Not yet received. Arrives when ${n === 1 ? 'someone logs' : `${n} participants have logged`} the case this page concerns.${after}`;
    }
    return `Not yet received.${after}`;
  }
  switch (doc.unlock.kind) {
    case 'find':
      return `Released when case ${doc.unlock.sid} is logged.`;
    case 'count':
      return `Released when ${doc.unlock.n} cases have been logged.`;
    case 'date':
      return `Scheduled for release ${day(doc.unlock.at)}.`;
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
  const finders = sidKey === null ? 0 : ((await ctx.db.query('discrepancies').withIndex('by_key', (q) => q.eq('key', sidKey)).unique())?.finds ?? 0);
  const opened: string[] = [];
  for (const doc of docs) {
    if (doc.declassifiedAt !== undefined) continue;
    const u = doc.unlock;
    const earned =
      (u.kind === 'find' && sidKey !== null && u.sid.toLowerCase() === sidKey && finders >= (doc.minFinders ?? 1)) ||
      (u.kind === 'count' && logged >= u.n);
    if (earned) {
      // Earned now, but a not-before date still holds it back until then.
      await ctx.db.patch(doc._id, { declassifiedAt: Math.max(now, doc.notBefore ?? 0), declassifiedBy: by });
      if ((doc.notBefore ?? 0) <= now) opened.push(doc.slug);
    }
  }
  return opened;
}
