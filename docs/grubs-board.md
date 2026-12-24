# The board at /grubs

A private, live development board. One password opens it. A lead agent posts
through an HTTP door; JR reads, comments and answers. This repository is
public, so keep project details out of code, tests and docs. They belong in the
board's database.

- `grubs-backend/`: its own Convex project, `grubs-board`. Run its Convex
  commands from that folder, never from the root.
- `src/grubs/`: the page. Not linked from the site, `noindex` in `vercel.json`.

## Sign in

- The password is stored as a salted scrypt hash. Sessions last 60 days and only
  the hash of a session token is stored.
- Wrong tries: 8 per address in 15 minutes and 120 overall. A browser that signed
  in before has its own allowance of 8 outside the overall limit, so a stranger
  cannot lock JR out of it.
- `password.set` ends every session and forgets known browsers.
- Every query and mutation in `board.ts` is built from `jrQuery` or `jrMutation`,
  which check the session. A test walks all public functions and fails if one
  answers without a session.
- Picture and song addresses come only from checked queries. An address someone
  already has keeps working until its file is removed.

## The agent door

`POST https://<deployment>.convex.site/agent` with `Authorization: Bearer <key>`.
Send one op, or `{"ops": [...]}` (up to 500, run in order).

```json
{ "ok": true, "results": [{ "ok": true, "key": "walk", "result": "created" }] }
```

`result` is `created`, `changed` or `unchanged`. A failed op changes nothing and
does not stop the ones after it: the status is then 422, `ok` is false, and
`results[i].error` says why. 401 is a wrong key.

Everything is stored by `key` (letters, digits, `. _ : -`), so sending the same
state again is safe. A field left out keeps its value; `null` empties an optional
one. Times are milliseconds or ISO dates.

| Op | Fields (**needed for a new one**) |
| --- | --- |
| `part.set` | **key**, **title**, area, status `planned` `working` `review` `joined` `blocked` `dropped`, summary, detail (markdown), progress 0 to 100, who, where, order, dependsOn `[keys]` |
| `milestone.set` | **key**, **title**, summary, status `ahead` `now` `done`, order |
| `post.add` | **key**, **title**, kind `update` `picture` `decision` `note`, body (markdown), part, pictures `[keys]`, at |
| `picture.start` | **key**, **type**, **bytes**. Returns `uploadUrl` |
| `picture.finish` | **key**, **storageId**, **alt**, **width**, **height**, caption, part, verdict `good` `rough` `rejected`, compareWith (key of the earlier picture), at |
| `music.start` | **key**, **type**, **bytes**. Returns `uploadUrl` |
| `music.set` | **key**, **title**, **storageId**, mood, order |
| `question.set` | **key**, **title**, body, options `[text]`, status `open` `answered`, answer, reopen |
| `status.set` | **headline**, body, agentsRunning, at |
| `commit.add` | **hash**, **message**, **branch**, **at**, part. For commits from before the webhook |
| `comment.reply` | **commentId**, **body** |
| `comment.mark` | **commentId**, **state** `seen` `doing` `done` |
| `inbox` | after (cursor), limit up to 200. Returns `items`, `cursor`, `more` |
| `state` | nothing. Returns everything in short form |
| `password.set` | **password**, 8 characters or more |
| `secret.set` | **name** `github`, **value**, 16 characters or more |
| `part.remove`, `milestone.remove`, `post.remove`, `picture.remove`, `music.remove`, `question.remove` | **key** |

Upload a file in three steps:

```bash
# 1. {"op":"picture.start","key":"walk-1","type":"image/webp","bytes":48211}
# 2. The answer is {"storageId":"..."}
curl -X POST -H 'Content-Type: image/webp' --data-binary @walk-1.webp "$uploadUrl"
# 3. {"op":"picture.finish","key":"walk-1","storageId":"...","alt":"...","width":1920,"height":1080}
```

- Pictures: PNG, JPEG, WebP, AVIF or GIF, up to 25 MB. The page shows the file as
  sent, so prefer WebP under 600 KB for a phone.
- `inbox`: keep the returned `cursor` and pass it as `after` next time. An edited
  comment or a changed answer comes again, at the end.
- JR's answer stays when an old `question.set` is sent again. `"reopen": true`
  clears it and asks again.
- Replying to a new comment also marks it seen.

## GitHub commits

1. Send `secret.set` with name `github` and a long random value.
2. In the repository's webhook settings, add
   `https://<deployment>.convex.site/github`, content type `application/json`, the
   same secret, and only the push event.

A commit belongs to a part when its first line starts with the part's key
(`walk: heavier step`, `[walk] ...`, `feat(walk): ...`) or its branch has the key
as a segment (`agent/walk`). Author names and e-mail addresses are not stored.

## Develop and deploy

```bash
cd grubs-backend
npx convex login                                   # once per machine
npx convex dev --configure existing --team scottbussardjr --project grubs-board --once
npm run check && npm test                          # no deployment needed
npx convex deploy                                  # production
npx convex env set GRUBS_AGENT_KEY_SHA256 <sha256 of the agent key> --prod
```

`CONVEX_AGENT_MODE=anonymous npx convex dev` runs a local backend with no account.
The page takes its backend from `REACT_APP_GRUBS_CONVEX_URL`, or from
`src/grubs/config.js`. Deploy the backend before merging page changes that need it.

A new agent key: `openssl rand -hex 32` makes one, and
`printf %s "$KEY" | shasum -a 256` gives the value to set.

## Backup

```bash
cd grubs-backend && npx convex export --prod --include-file-storage --path ~/grubs-board-backup.zip
```

The file holds everything, including the password hash and the GitHub secret.
Keep it out of the repository. `npx convex import --prod --replace <file>` puts it back.
