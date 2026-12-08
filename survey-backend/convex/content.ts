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
      return doc.unlock.n === 1 ? 'Released when the first case has been logged.' : `Released when ${doc.unlock.n} cases have been logged.`;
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
  const finds = new Map((await ctx.db.query('discrepancies').collect()).map((d) => [d.key, d.finds]));
  const opened: string[] = [];
  const release = async (doc: Doc<'docs'>) => {
    // Earned now, but a not-before date still holds it back until then.
    const at = Math.max(now, doc.notBefore ?? 0);
    await ctx.db.patch(doc._id, { declassifiedAt: at, declassifiedBy: by });
    doc.declassifiedAt = at;
    if (at <= now) opened.push(doc.slug);
  };
  const found = (doc: Doc<'docs'>) =>
    doc.unlock.kind === 'find' && (finds.get(doc.unlock.sid.toLowerCase()) ?? 0) >= (doc.minFinders ?? 1);

  // Records: on their case (the one just logged, or any already logged) or on a total.
  for (const doc of docs) {
    if (doc.kind === 'journal' || doc.declassifiedAt !== undefined) continue;
    const u = doc.unlock;
    const earned =
      (u.kind === 'find' && (sidKey === null || u.sid.toLowerCase() === sidKey) && found(doc)) ||
      (u.kind === 'count' && logged >= u.n);
    if (earned) await release(doc);
  }

  // Journal pages cascade: a page opens on its own condition only once the page
  // before it is open, so finding a later place early cannot skip ahead. When a
  // page opens, the next one is checked again in the same pass.
  const pages = docs.filter((d) => d.kind === 'journal').sort((a, b) => a.order - b.order || a.serial.localeCompare(b.serial));
  for (const doc of pages) {
    if (doc.declassifiedAt !== undefined || isOpen(doc, now)) continue;
    const u = doc.unlock;
    if (!(found(doc) || (u.kind === 'count' && logged >= u.n))) break;
    await release(doc);
  }
  return opened;
}
