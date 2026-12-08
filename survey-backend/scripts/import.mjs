#!/usr/bin/env node
/* Loads the Survey's web content from the private pack repo into this
   backend. Nothing it reads is committed here.

     npm run import -- --pack ../../pirut-pack            # dev deployment
     npm run import -- --pack ../../pirut-pack --prod     # production
     npm run import -- --pack ../../pirut-pack --dry-run  # check only
     npm run import -- --prune ...                        # also delete what the pack no longer has
     SURVEY_CODE_KEY=... npm run import -- --code 001 Steve   # print one player's code

   It reads:
     overrides/.../data/<ns>/survey/discrepancy/<file>.json   the points the mod uses
     survey-web/web.json                                titles, release, signals, transmissions
     survey-web/archive/<slug>.md                        the archive, one file each
   See docs/survey.md for both formats. */

import { createHash, createHmac } from 'node:crypto';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { spawnSync } from 'node:child_process';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function personalCode(key, sid, agent) {
  const mac = createHmac('sha256', key).update(`survey/v1/${sid}/${agent.trim().toLowerCase()}`).digest();
  let bits = 0n;
  for (let i = 0; i < 5; i++) bits = (bits << 8n) | BigInt(mac[i]);
  let t = '';
  for (let i = 7; i >= 0; i--) t += CROCKFORD[Number((bits >> BigInt(i * 5)) & 31n)];
  return `${sid}-${t.slice(0, 4)}-${t.slice(4)}`;
}

export function phraseHash(input) {
  const norm = input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return createHash('sha256').update(`survey/phrase/${norm}`).digest('hex');
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/* `---` front matter with `key: value` lines, then the body. */
function positive(s, file) {
  if (!/^[1-9]\d{0,3}$/.test(s)) throw new Error(`${file}: finders must be a whole number from 1`);
  return Number(s);
}

function when(s, file) {
  const at = Date.parse(s);
  if (Number.isNaN(at)) throw new Error(`${file}: not_before must be a date like 2026-12-25`);
  return at;
}

export function parseDoc(text, file) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) throw new Error(`${file}: needs front matter between --- lines`);
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 0) throw new Error(`${file}: bad front matter line "${line}"`);
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  const slug = basename(file).replace(/\.md$/, '');
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) throw new Error(`${file}: file names are lower-case letters, digits and -`);
  if (!meta.serial || !meta.title) throw new Error(`${file}: needs serial and title`);
  const [kind, ...rest] = (meta.unlock || 'open').split(/\s+/);
  const arg = rest.join(' ');
  let unlock;
  if (kind === 'open') unlock = { kind };
  else if (kind === 'find' && arg) unlock = { kind, sid: arg };
  else if (kind === 'count' && /^\d+$/.test(arg)) unlock = { kind, n: Number(arg) };
  else if (kind === 'date' && !Number.isNaN(Date.parse(arg))) unlock = { kind, at: Date.parse(arg) };
  else if (kind === 'phrase' && arg) unlock = { kind, hash: phraseHash(arg) };
  else throw new Error(`${file}: unlock must be "open", "find <id>", "count <n>", "date <ISO date>" or "phrase <words>"`);
  return {
    slug,
    serial: meta.serial,
    title: meta.title,
    body: m[2].trim(),
    order: meta.order ? Number(meta.order) : 0,
    hidden: meta.hidden === 'true' || meta.unlisted === 'true',
    ...(meta.unlisted === 'true' ? { unlisted: true } : {}),
    ...(meta.hint ? { hint: meta.hint } : {}),
    ...(meta.dated ? { dated: meta.dated } : {}),
    ...(meta.finders ? { minFinders: positive(meta.finders, file) } : {}),
    ...(meta.not_before ? { notBefore: when(meta.not_before, file) } : {}),
    unlock,
  };
}

export function readPack(pack) {
  const overrides = join(pack, 'overrides');
  const files = existsSync(overrides)
    ? walk(overrides).filter((p) => /[\\/]data[\\/][^\\/]+[\\/]survey[\\/]discrepancy[\\/][^\\/]+\.json$/.test(p))
    : [];
  const webDir = join(pack, 'survey-web');
  const web = existsSync(join(webDir, 'web.json')) ? JSON.parse(readFileSync(join(webDir, 'web.json'), 'utf8')) : {};
  const meta = web.discrepancies || {};
  const discrepancies = files.map((f) => {
    const e = JSON.parse(readFileSync(f, 'utf8'));
    const anchored = typeof e.anchor === 'string' && e.anchor !== '';
    if (typeof e.id !== 'string' || (!anchored && (typeof e.lat !== 'number' || typeof e.lon !== 'number'))) {
      throw new Error(`${f}: needs id, and lat and lon unless it has an anchor`);
    }
    const w = meta[e.id] || {};
    const staticCode = w.static_code ?? e.code;
    return {
      sid: e.id,
      season: typeof e.season === 'number' ? e.season : web.season ?? 1,
      released: w.released === true,
      entry: e,
      ...(typeof e.lat === 'number' ? { lat: e.lat, lon: e.lon } : {}),
      ...(anchored ? { anchor: e.anchor } : {}),
      title: w.title || `Discrepancy ${e.id}`,
      signalDeg: typeof w.signal_deg === 'number' ? w.signal_deg : 0,
      ...(staticCode ? { staticCode: String(staticCode) } : {}),
    };
  });
  for (const id of Object.keys(meta)) {
    if (!discrepancies.some((d) => d.sid === id)) console.warn(`web.json names ${id}, which no datapack file defines`);
  }
  const archiveDir = join(webDir, 'archive');
  const docs = existsSync(archiveDir)
    ? readdirSync(archiveDir)
        .filter((n) => n.endsWith('.md'))
        .sort()
        .map((n) => parseDoc(readFileSync(join(archiveDir, n), 'utf8'), join(archiveDir, n)))
    : [];
  // The field journal: same file format, shown at /survey/journal instead of the archive.
  const journalDir = join(webDir, 'journal');
  if (existsSync(journalDir)) {
    for (const n of readdirSync(journalDir).filter((n) => n.endsWith('.md')).sort()) {
      const d = parseDoc(readFileSync(join(journalDir, n), 'utf8'), join(journalDir, n));
      if (d.unlock.kind === 'phrase') throw new Error(`${n}: journal pages open on finds, counts or dates, not phrases`);
      docs.push({ ...d, kind: 'journal', hidden: false });
    }
  }
  const transmissions = (web.transmissions || []).map((t) => {
    // A notice either has a date ("at") or appears when a case is first logged ("find").
    if (typeof t.find === 'string' && t.find && typeof t.text === 'string') return { at: 0, text: t.text, sid: t.find };
    const at = Date.parse(t.at);
    if (Number.isNaN(at) || typeof t.text !== 'string') throw new Error(`bad transmission ${JSON.stringify(t)}`);
    return { at, text: t.text };
  });
  return { season: web.season ?? 1, discrepancies, docs, transmissions };
}

/* Splits the files so no one `convex run` argument gets near the OS limit. */
function batches(content, limit = 90_000) {
  const out = [];
  let cur = { season: content.season, discrepancies: content.discrepancies, docs: [], transmissions: content.transmissions };
  let size = JSON.stringify(cur).length;
  for (const d of content.docs) {
    const s = JSON.stringify(d).length;
    if (s > limit) throw new Error(`archive file ${d.slug} is too big (${s} bytes); split it`);
    if (size + s > limit && cur.docs.length) {
      out.push(cur);
      cur = { discrepancies: [], docs: [] };
      size = 40;
    }
    cur.docs.push(d);
    size += s;
  }
  out.push(cur);
  return out;
}

function run(fn, args, prod) {
  const cli = resolve(import.meta.dirname, '../../node_modules/convex/bin/main.js');
  const r = spawnSync(process.execPath, [cli, 'run', fn, JSON.stringify(args), ...(prod ? ['--prod'] : [])], {
    cwd: resolve(import.meta.dirname, '..'),
    stdio: ['ignore', 'pipe', 'inherit'],
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`convex run ${fn} failed`);
  return r.stdout.trim();
}

function main(argv) {
  const opt = { prod: false, dry: false, prune: false, pack: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--prod') opt.prod = true;
    else if (a === '--dry-run') opt.dry = true;
    else if (a === '--prune') opt.prune = true;
    else if (a === '--pack') opt.pack = argv[++i];
    else if (a === '--code') {
      const key = process.env.SURVEY_CODE_KEY;
      if (!key) throw new Error('set SURVEY_CODE_KEY to the key from the pack');
      console.log(personalCode(key, argv[i + 1], argv[i + 2]));
      return;
    } else throw new Error(`unknown argument ${a}`);
  }
  if (!opt.pack) throw new Error('give --pack <path to the pirut-pack checkout>');
  const content = readPack(resolve(opt.pack));
  console.log(
    `${content.discrepancies.length} discrepancies (${content.discrepancies.filter((d) => d.released).length} released), ` +
      `${content.docs.filter((d) => d.kind !== 'journal').length} archive files, ` +
      `${content.docs.filter((d) => d.kind === 'journal').length} journal pages, ${content.transmissions.length} transmissions, season ${content.season}`,
  );
  if (opt.dry) return;
  for (const b of batches(content)) console.log(run('admin:importContent', b, opt.prod));
  if (opt.prune) {
    console.log(
      run('admin:prune', { sids: content.discrepancies.map((d) => d.sid), slugs: content.docs.map((d) => d.slug) }, opt.prod),
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
