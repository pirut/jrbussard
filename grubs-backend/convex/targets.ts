/* What a comment can be attached to. */
import type { QueryCtx } from './_generated/server';
import type { Doc } from './_generated/dataModel';

export type Kind = Doc<'comments'>['kind'];
const TABLE = { part: 'parts', picture: 'pictures', post: 'posts', question: 'questions', milestone: 'milestones', song: 'songs' } as const;

/* Its title, or null when it is gone. */
export async function titleOf(ctx: QueryCtx, kind: Kind, key: string): Promise<string | null> {
  if (kind === 'general') return 'The board';
  const row: any = await (ctx.db.query(TABLE[kind]) as any).withIndex('by_key', (q: any) => q.eq('key', key)).unique();
  if (!row || (kind === 'picture' && !row.ready)) return null;
  return row.title ?? row.caption ?? row.alt ?? key;
}
