import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export const partStatus = v.union(...(['planned', 'working', 'review', 'joined', 'blocked', 'dropped'] as const).map((s) => v.literal(s)));
export const commentState = v.union(v.literal('new'), v.literal('seen'), v.literal('doing'), v.literal('done'));
export const targetKind = v.union(
  ...(['part', 'picture', 'post', 'question', 'milestone', 'song', 'general'] as const).map((s) => v.literal(s)),
);

export default defineSchema({
  parts: defineTable({
    key: v.string(),
    title: v.string(),
    area: v.optional(v.string()),
    status: partStatus,
    summary: v.optional(v.string()),
    detail: v.optional(v.string()),
    progress: v.optional(v.number()),
    who: v.optional(v.string()),
    where: v.optional(v.string()),
    order: v.optional(v.number()),
    dependsOn: v.optional(v.array(v.string())),
    at: v.number(),
    updatedAt: v.number(),
  }).index('by_key', ['key']),

  milestones: defineTable({
    key: v.string(),
    title: v.string(),
    summary: v.optional(v.string()),
    status: v.union(v.literal('ahead'), v.literal('now'), v.literal('done')),
    order: v.optional(v.number()),
    at: v.number(),
    updatedAt: v.number(),
  }).index('by_key', ['key']),

  posts: defineTable({
    key: v.string(),
    kind: v.union(v.literal('update'), v.literal('picture'), v.literal('decision'), v.literal('note')),
    title: v.string(),
    body: v.optional(v.string()),
    part: v.optional(v.string()),
    pictures: v.optional(v.array(v.string())),
    at: v.number(),
    updatedAt: v.number(),
  })
    .index('by_key', ['key'])
    .index('by_at', ['at'])
    .index('by_kind', ['kind', 'at'])
    .index('by_part', ['part', 'at']),

  /* A picture shows only once `ready`: started, uploaded and finished. */
  pictures: defineTable({
    key: v.string(),
    ready: v.boolean(),
    type: v.optional(v.string()),
    bytes: v.optional(v.number()),
    storageId: v.optional(v.id('_storage')),
    caption: v.optional(v.string()),
    alt: v.optional(v.string()),
    width: v.optional(v.number()),
    height: v.optional(v.number()),
    part: v.optional(v.string()),
    verdict: v.optional(v.union(v.literal('good'), v.literal('rough'), v.literal('rejected'))),
    compareWith: v.optional(v.string()),
    at: v.number(),
    updatedAt: v.number(),
  })
    .index('by_key', ['key'])
    .index('by_ready', ['ready', 'at'])
    .index('by_part', ['part', 'ready', 'at'])
    .index('by_storage', ['storageId']),

  songs: defineTable({
    key: v.string(),
    title: v.string(),
    mood: v.optional(v.string()),
    storageId: v.id('_storage'),
    order: v.optional(v.number()),
    at: v.number(),
    updatedAt: v.number(),
  })
    .index('by_key', ['key'])
    .index('by_storage', ['storageId']),

  questions: defineTable({
    key: v.string(),
    title: v.string(),
    body: v.optional(v.string()),
    options: v.optional(v.array(v.string())),
    status: v.union(v.literal('open'), v.literal('answered')),
    answer: v.optional(v.string()),
    answeredBy: v.optional(v.union(v.literal('jr'), v.literal('lead'))),
    answeredAt: v.optional(v.number()),
    at: v.number(),
    updatedAt: v.number(),
  })
    .index('by_key', ['key'])
    .index('by_status', ['status', 'at']),

  commits: defineTable({
    hash: v.string(),
    message: v.string(),
    branch: v.string(),
    part: v.optional(v.string()),
    at: v.number(),
  })
    .index('by_hash', ['hash'])
    .index('by_at', ['at'])
    .index('by_part', ['part', 'at']),

  /* JR's comments and the lead's replies. A reply has `parent`. */
  comments: defineTable({
    kind: targetKind,
    key: v.string(),
    parent: v.optional(v.id('comments')),
    author: v.union(v.literal('jr'), v.literal('lead')),
    body: v.string(),
    state: v.optional(commentState),
    clientKey: v.optional(v.string()),
    at: v.number(),
    editedAt: v.optional(v.number()),
  })
    .index('by_target', ['kind', 'key', 'at'])
    .index('by_parent', ['parent', 'at'])
    .index('by_author', ['author', 'at'])
    .index('by_client', ['clientKey']),

  /* What the lead still has to read, in strict order. `seq` comes from a
     counter, not the clock, so a cursor can never skip an entry. */
  inbox: defineTable({
    seq: v.number(),
    ref: v.string(),
    what: v.union(
      v.object({ kind: v.literal('comment'), id: v.id('comments') }),
      v.object({ kind: v.literal('answer'), question: v.string() }),
    ),
  })
    .index('by_seq', ['seq'])
    .index('by_ref', ['ref']),

  /* One row: the line at the top. */
  now: defineTable({
    headline: v.string(),
    body: v.optional(v.string()),
    agentsRunning: v.optional(v.number()),
    at: v.number(),
  }),

  /* One row each: when the board last changed, and small counters. */
  meta: defineTable({ name: v.string(), value: v.number() }).index('by_name', ['name']),

  /* Private from here on. No public function returns any of it. */
  password: defineTable({ salt: v.string(), hash: v.string(), n: v.number(), r: v.number(), p: v.number(), setAt: v.number() }),
  sessions: defineTable({ tokenHash: v.string(), createdAt: v.number(), expiresAt: v.number() })
    .index('by_token', ['tokenHash'])
    .index('by_expiry', ['expiresAt']),
  devices: defineTable({ deviceHash: v.string(), at: v.number() }).index('by_device', ['deviceHash']).index('by_at', ['at']),
  secrets: defineTable({ name: v.string(), value: v.string() }).index('by_name', ['name']),
  limits: defineTable({ key: v.string(), count: v.number(), resetAt: v.number() }).index('by_key', ['key']).index('by_reset', ['resetAt']),
});
