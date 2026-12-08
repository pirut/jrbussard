# survey-backend

Its own Convex project: the field office for The Survey at `/survey`. Separate
from the Commons (root `convex/`), Together and the nest; run every Convex
command from this directory. See [`docs/survey.md`](../docs/survey.md).

- `convex/code.ts`: codes and phrases, pure and tested against Node's crypto.
- `convex/survey.ts`: everything the site calls (status, map, archive, doc, agent, file).
- `convex/reportFormat.ts`, `convex/reports.ts`: the standard field report and `POST /report`.
- `convex/admin.ts`: command line only (import, prune, reports, forgetFind, overview, list).
- `convex/http.ts`: `/list.json`, `/status.json` and `POST /report`.
- `scripts/import.mjs`: loads `survey-web/` and the datapack points from the private pack.

```bash
npm run check   # tsc
npm test        # vitest + convex-test
```
