# The Survey on jrbussard.com

`/survey` is the web side of **The Survey**, the Pirut Pack's alternate-reality
game: points on Earth Platform's Earth ("discrepancies") that players find in
the game, and a field office on this site that the Survey mod reports finds to.

This repository is public, so it holds **no answers**. Codes are made with a
key that lives only in the private pack and on the Convex deployment; titles,
the archive and the transmissions are loaded from the private
`pirut/pirut-pack` repo (`survey-web/`) by `npm run survey:import`.

## Pages

The site is styled as the public site of a fictional agency, the Commission for
the Survey of the Earth, running its Discrepancy Research Program. A "case" is a
discrepancy; a "record" is an archive file.

| Path | What it is |
| --- | --- |
| `/survey` | Home: totals, notices (the transmissions, which appear from their date), recent register entries, participants by cases logged. |
| `/survey/cases` | Case register: dot map of logged cases, shaded squares (`signal_deg`) around released cases nobody has logged, and a table. |
| `/survey/records`, `/survey/records/<slug>` | Records that release for everyone on a find, a total, a date or a phrase. Withheld ones show how they release; hidden ones are not listed until they open; unlisted ones (`unlisted: true`) are never listed and are reached only by their address, which a game book gives. |
| `/survey/journal` | Field journal: the Field Office 7 clerk's day book. One page per case, each released when its case is logged and pointing at the next case. Shut pages show as missing leaves without naming their case. |
| `/survey/contact` | Contact form. Messages land in the operator console (Correspondence), with a place to keep an answer. Nothing is emailed yet. |
| `/survey/participants/<name>` | One player's entries. |
| `/survey/about` | The program, with redacted history. The redaction bars carry no text. |
| `/survey/list.json` | The remote list the Survey mod downloads (see below). |
| `/survey/status.json` | `{"format":1,"logged":n,"released":n}`. |
| `POST /survey/api/report` | Field reports, straight from the game (see below). There is no web form. |
| `/survey/admin` | The operator console (see below). Sign-in required. |

Release phrases are entered at the bottom of `/survey/records`. Nobody types
field codes into the site: the mod logs finds (see Finds below).

Old addresses (`/submit`, `/file`, `/map`, `/archive`, `/agent/<name>`) redirect.

There are no accounts. A player files under their in-game name; a personal
code only files for the name it was made for, so a code copied from someone
else does nothing.

## Codes

`<id>-XXXX-XXXX`, where `XXXXXXXX` is the first 40 bits of
`HMAC-SHA256(key, "survey/v1/<id>/<player name in lower case>")` in Crockford
base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`). The Survey mod (mc-mods
`mods/survey`) computes the same thing from `data/<ns>/survey/code_key.json`.
The site reads codes in any case and forgives O/0 and I/L/1.

Test vectors, key `test-key`: `001` + `Steve` → `001-XP2R-QM3A`;
`alpha_2` + `Notch` → `alpha_2-90H9-C9X0`.

Phrases are stored only as hashes. Phrase entry is rate limited overall; a
phrase could still be guessed from a dictionary, so use more than one word.

## Finds

When a player reaches a point, the Survey mod sends

```
POST https://www.jrbussard.com/survey/api/find
{"format": 1, "player": "Steve", "code": "001-XP2R-QM3A"}
```

The backend checks the code against `SURVEY_CODE_KEY` for that player and logs
the find (201 `{"ok":true,"result":"logged","id":"001","rank":1,"opened":2,"journal":1}`,
where `opened` counts records and journal pages the find released and `journal`
how many were journal pages; or 200 with `"already"`; 400 for a wrong code or name, 429 when flooded). Wrong codes are
rate limited per player. The key ships in the pack, so this keeps out typos and
casual guessing, not a determined dataminer.

### What a find releases

A record or journal page with `unlock: find <id>` opens for everyone when the
case is logged (the same moment the mod grants the `survey:found`
advancement). Journal pages open strictly in order: a page whose case is
logged early waits until the page before it opens, then both open together.
Season 1 progresses by discovery only, not by date. Two optional
front-matter keys exist: `finders: <n>` needs that many different participants
to have logged the case, and `not_before: <date>` holds an earned page until a
date (season 1 uses neither). A notice in `web.json` can use `"find": "<id>"`
instead of `"at"` to appear when that case is first logged. The content and its schedule live in the
private pack (`survey-web/journal/`, see its README).

## Field reports

Reports come only from the game: Bug Courier's `post:` tracker sends them as JSON
to `POST /survey/api/report` (a Vercel rewrite to the backend's `/report`). The
Survey mod declares `post:https://www.jrbussard.com/survey/api/report` as its
tracker. Anything else can send the same format.

| Field | Type | Content |
| --- | --- | --- |
| `format` | number | 1. Anything else is refused. |
| `type` | string | `observation`, `malfunction`, `website` or `other` (default `other`; Bug Courier sends `malfunction` unless a label names another type). |
| `summary` | string | Up to 200 characters. `summary` or `details` is required. |
| `details` | string | Up to 20,000 characters. |
| `case` | string | Case id. |
| `lat`, `lon` | number | Degrees, both or neither. |
| `player` | string | Player name (Bug Courier sends it only if the player ticks the box). |
| `source` | string | Sending tool, such as `bugcourier`. |
| `mod` | object | `id`, `name`, `version`. |
| `environment` | object | String pairs, up to 60. |
| `labels` | array | Up to 10 strings. |
| `attachments` | array | Up to 8 `{ name, text }`, 400 KB in total (the end of each file is kept). |

Answers: `201 {"ok":true,"ref":"FR-000123"}`, or `400`/`413`/`429` with
`{"ok":false,"error":"..."}`. Limits: 30 reports a minute overall, 5 per player
name per 10 minutes. Read them with `npx convex run admin:reports --prod`.

## Remote list

`GET /survey/list.json`:

```json
{ "format": 1, "season": 1, "generated": "2026-12-08T00:00:00.000Z",
  "discrepancies": [ { "id": "001", "lat": 0, "lon": 0, "kind": "sign", "payload": {} } ] }
```

Released points only: pack points marked `released` in `web.json`, and portal
points released in the console. They are in the mod's own file format, with
`code` removed. A point with an `anchor` may leave out `lat`/`lon`. Anyone can read it. Vercel serves it through
`api/survey-feed.js` and caches it for five minutes; the function finds the
backend from `SURVEY_CONVEX_SITE_URL`, or from `REACT_APP_SURVEY_CONVEX_URL`.

## Operator console

`/survey/admin` is where points are written, placed and released without
touching the pack. It signs in with Clerk (the same app as the contact page),
and the backend lets in only verified emails listed in `SURVEY_ADMIN_EMAILS`;
every query and mutation checks again (`survey-backend/convex/portal.ts`).
Anyone else gets "Sign in" or "Not an operator" and no data.

- **Points**: a satellite map and a table of every point. Pack points are
  shown read-only; the pack import owns them.
- **Editing**: the mod's point format as a form (or raw JSON). Click the map to
  set lat/lon, or put the point *inside another point* (`anchor` +
  `anchor_offset`) so it is built there once that one is built, which is how
  later rooms appear in the 001 library. Sites take shapes (box, cylinder,
  ring, sphere, dome, cone; block mixes like `minecraft:sandstone,
  minecraft:sand*3`; carve; decay; fill below), lecterns and shelves with
  books written in place or named from the pack. A plan and section preview
  shows sizes. Structure templates need files in the pack, so they stay there.
- **Release / Withdraw** puts a point in `list.json` or takes it out. Servers
  fetch the list every 30 minutes and build a point when a player comes near.
  A built point stays built when withdrawn or edited. A released point can only
  sit inside a released point (or a pack one).
- **Field reports**: the reports from the game, with their logs; mark them read
  or closed.

Every entry is checked against the mod's limits before it saves
(`convex/entryFormat.ts`): ids, ranges, 512 steps, offsets within ±1024, 4
million blocks per shape, book titles of 32 characters, and so on. Two more
rules come from Earth: no `decay` on sand, gravel or other falling blocks
(holes under them drop whole columns and lag the server), and an anchored build
stays within y −112 to +79 of its root point's base (Earth loads 96 blocks
above and below a player).

**Released points are public.** Anyone can read `list.json`, book text
included. Keep anything that must stay secret out of released points, or put
it in a pack book that the point only names.

`npm run survey:import` never changes or prunes portal points, and stops if a
pack point has the same id as one.

## Setting it up (once)

Done on Dec. 8, 2026: Convex project `survey-field-office` (team scottbussardjr), dev `sensible-quail-811`, prod `affable-panda-480`, with `CLERK_JWT_ISSUER_DOMAIN`, `SURVEY_ADMIN_EMAILS` and `SURVEY_CODE_KEY` set on both, and `REACT_APP_SURVEY_CONVEX_URL` in Vercel. The steps below are for a rebuild.


1. Create the Convex project and deploy:
   ```sh
   cd survey-backend
   npx convex dev --once --configure new --project survey-field-office   # makes the project, writes .env.local
   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<clerk frontend api> --prod   # see step 5
   npx convex deploy
   ```
2. Set the code key on production, with the same value as the pack's
   `code_key.json`:
   `npx convex env set SURVEY_CODE_KEY '<key>' --prod`
3. In Vercel, set `REACT_APP_SURVEY_CONVEX_URL` (Production and Preview) to the
   production deployment's `https://<name>.convex.cloud` URL, and redeploy.
4. Load the content: `npm run survey:import -- --pack ../pirut-pack --prod`.
5. For the console: `CLERK_JWT_ISSUER_DOMAIN` (step 1) is the same Clerk
   Frontend API URL as the main site's; Convex won't push without it. Then
   `npx convex env set SURVEY_ADMIN_EMAILS you@example.com --prod` (comma
   separated for more than one).
   Vercel needs `REACT_APP_CLERK_PUBLISHABLE_KEY`, which the contact page
   already uses.

A `git push` does not deploy `survey-backend/`; run `npm run survey:deploy`
after changing it.

## Running it

```sh
npm run survey:import -- --pack ../pirut-pack --prod     # after editing survey-web/ or the points
cd survey-backend
npx convex run admin:overview --prod                     # what is logged, what is open
npx convex run admin:reports --prod                      # new field reports (FR- numbers)
npx convex run admin:setReportStatus '{"id":"…","status":"done"}' --prod
npx convex run admin:forgetFind '{"agent":"Name","sid":"001"}' --prod
SURVEY_CODE_KEY=… node scripts/import.mjs --code 001 Name   # what that player's code is
```
