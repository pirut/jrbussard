import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

/* The Survey's field office. Everything secret (codes, phrases, dossiers)
   is loaded at run time by `npm run import` from the private pack repo, so
   none of it is in this public repository. */
export default defineSchema({
  /* One row per discrepancy, keyed by its id (`key` is the id lowercased). */
  discrepancies: defineTable({
    sid: v.string(),
    key: v.string(),
    season: v.number(),
    /* Whether the remote list (/survey/list.json) carries it. */
    released: v.boolean(),
    /* The exact entry the Survey mod reads, minus `code`. */
    entry: v.any(),
    lat: v.number(),
    lon: v.number(),
    /* Shown on the map and the ledger once someone has logged it. */
    title: v.string(),
    /* While unfound, the map shows a box this many degrees across (0 = nothing). */
    signalDeg: v.number(),
    /* A fixed code that also files it, for codes found outside the game. */
    staticCode: v.optional(v.string()),
    finds: v.number(),
    firstBy: v.optional(v.string()),
    firstAt: v.optional(v.number()),
    /* Where it came from: the pack (npm run import) or the operator portal
       (/survey/admin). Missing means the pack (rows from before the portal).
       An import never overwrites or prunes a portal entry. */
    origin: v.optional(v.union(v.literal('pack'), v.literal('portal'))),
    /* The point it is built inside, if any (lowercased id). Its lat/lon above
       are copied from the anchor so the map can show it. */
    anchorKey: v.optional(v.string()),
    /* Operator-only notes; never published. */
    notes: v.optional(v.string()),
    updatedAt: v.optional(v.number()),
    updatedBy: v.optional(v.string()),
  })
    .index('by_key', ['key'])
    .index('by_static_code', ['staticCode']),

  finds: defineTable({
    key: v.string(),
    agent: v.string(),
    at: v.number(),
    rank: v.number(),
  })
    .index('by_key_agent', ['key', 'agent'])
    .index('by_agent', ['agent', 'at'])
    .index('by_at', ['at']),

  agents: defineTable({
    agent: v.string(),
    name: v.string(),
    firstAt: v.number(),
    finds: v.number(),
  }).index('by_agent', ['agent']),

  /* The archive. `unlock` decides when a file is declassified for everyone. */
  docs: defineTable({
    slug: v.string(),
    serial: v.string(),
    title: v.string(),
    body: v.string(),
    order: v.number(),
    hidden: v.boolean(),
    /* Never in the records list, even once open: reachable only by its address (/survey/records/<slug>). */
    unlisted: v.optional(v.boolean()),
    hint: v.optional(v.string()),
    /* 'journal': a page of the field journal (/survey/journal), not an archive record. */
    kind: v.optional(v.literal('journal')),
    /* Journal pages: the line shown above the page. */
    dated: v.optional(v.string()),
    /* A `find` unlock needs this many different participants to have logged the case (default 1). */
    minFinders: v.optional(v.number()),
    /* Nothing opens before this time, even once earned (paces the season). */
    notBefore: v.optional(v.number()),
    unlock: v.union(
      v.object({ kind: v.literal('open') }),
      v.object({ kind: v.literal('find'), sid: v.string() }),
      v.object({ kind: v.literal('count'), n: v.number() }),
      v.object({ kind: v.literal('date'), at: v.number() }),
      v.object({ kind: v.literal('phrase'), hash: v.string() }),
    ),
    phraseHash: v.optional(v.string()),
    declassifiedAt: v.optional(v.number()),
    declassifiedBy: v.optional(v.string()),
  })
    .index('by_slug', ['slug'])
    .index('by_phrase', ['phraseHash']),

  /* Broadcasts, each public from its `at`, so hints can be queued ahead. */
  /* `sid` set: shown once that case is first logged, dated then (`at` unused). */
  transmissions: defineTable({ at: v.number(), text: v.string(), sid: v.optional(v.string()) }).index('by_at', ['at']),

  /* Messages from the public contact form (survey.contact). */
  inquiries: defineTable({
    ref: v.string(),
    at: v.number(),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    player: v.optional(v.string()),
    subject: v.string(),
    body: v.string(),
    status: v.string(),
    /* An answer written in the console (by hand or with AI). Not sent anywhere yet. */
    reply: v.optional(v.string()),
    repliedAt: v.optional(v.number()),
    note: v.optional(v.string()),
  }).index('by_status', ['status', 'at']),

  /* Field reports in the standard format (reportFormat.ts). */
  reports: defineTable({
    ref: v.string(),
    at: v.number(),
    type: v.string(),
    summary: v.string(),
    details: v.string(),
    case: v.optional(v.string()),
    lat: v.optional(v.number()),
    lon: v.optional(v.number()),
    player: v.optional(v.string()),
    contact: v.optional(v.string()),
    source: v.string(),
    mod: v.optional(v.object({ id: v.optional(v.string()), name: v.optional(v.string()), version: v.optional(v.string()) })),
    environment: v.optional(v.record(v.string(), v.string())),
    labels: v.optional(v.array(v.string())),
    attachments: v.optional(v.array(v.object({ name: v.string(), text: v.string() }))),
    status: v.string(),
  })
    .index('by_status', ['status', 'at'])
    .index('by_ref', ['ref']),

  config: defineTable({ name: v.string(), value: v.any() }).index('by_name', ['name']),

  /* Fixed-window counters for rate limits. */
  limits: defineTable({ key: v.string(), window: v.number(), count: v.number() }).index('by_key', ['key']),
});
