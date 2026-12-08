# The Survey on jrbussard.com

`/survey` is the web side of **The Survey**, the Pirut Pack's alternate-reality
game: points on Earth Platform's Earth ("discrepancies") that players find in
the game, and a field office on this site where they file what they found.

This repository is public, so it holds **no answers**. Codes are made with a
key that lives only in the private pack and on the Convex deployment; titles,
the archive and the transmissions are loaded from the private
`pirut/pirut-pack` repo (`survey-web/`) by `npm run survey:import`.

## Pages

| Path | What it is |
| --- | --- |
| `/survey` | The desk: totals, the transmission feed (types itself out), the latest ledger entries, the most-finds board. |
| `/survey/file` | Player name + code (or a phrase). Takes `?code=` and `?agent=` so a link can fill it. |
| `/survey/archive`, `/survey/archive/<slug>` | Files that open for everyone when their condition is met: a find, a total, a date or a phrase. Shut ones show a redaction bar and how they open; hidden ones are not listed. |
| `/survey/map` | Every logged point on a dot map, and faint squares (`signal_deg`) for released points nobody has found. |
| `/survey/report` | Field reports, which only the operator reads. Bug Courier opens it as `?title=…&body=…&source=bugcourier`. |
| `/survey/agent/<name>` | One player's ledger. |
| `/survey/list.json` | The remote list the Survey mod downloads (see below). |
| `/survey/status.json` | `{"format":1,"logged":n,"released":n}`. |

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

A point's fixed `code` (from its datapack file, or `static_code` in
`web.json`) also files it, for codes handed out some other way. Phrases are
stored only as hashes.

Filing is rate limited per name and overall, so codes cannot be guessed. A
phrase can be guessed from a dictionary at that rate, so use more than one word.

## Remote list

`GET /survey/list.json`:

```json
{ "format": 1, "season": 1, "generated": "2026-12-08T00:00:00.000Z",
  "discrepancies": [ { "id": "001", "lat": 0, "lon": 0, "kind": "sign", "payload": {} } ] }
```

Only points marked `released` in `web.json`, in the mod's own file format, with
`code` removed. Anyone can read it. Vercel serves it through
`api/survey-feed.js` and caches it for five minutes; the function finds the
backend from `SURVEY_CONVEX_SITE_URL`, or from `REACT_APP_SURVEY_CONVEX_URL`.

## Setting it up (once)

1. Create the Convex project and deploy:
   ```sh
   cd survey-backend
   npx convex dev --once --configure new --project survey-field-office   # makes the project, writes .env.local
   npx convex deploy
   ```
2. Set the code key on production, with the same value as the pack's
   `code_key.json`:
   `npx convex env set SURVEY_CODE_KEY '<key>' --prod`
3. In Vercel, set `REACT_APP_SURVEY_CONVEX_URL` (Production and Preview) to the
   production deployment's `https://<name>.convex.cloud` URL, and redeploy.
4. Load the content: `npm run survey:import -- --pack ../pirut-pack --prod`.

A `git push` does not deploy `survey-backend/`; run `npm run survey:deploy`
after changing it.

## Running it

```sh
npm run survey:import -- --pack ../pirut-pack --prod     # after editing survey-web/ or the points
cd survey-backend
npx convex run admin:overview --prod                     # what is logged, what is open
npx convex run admin:reports --prod                      # new field reports
npx convex run admin:setReportStatus '{"id":"…","status":"done"}' --prod
npx convex run admin:forgetFind '{"agent":"Name","sid":"001"}' --prod
SURVEY_CODE_KEY=… node scripts/import.mjs --code 001 Name   # what that player's code is
```
