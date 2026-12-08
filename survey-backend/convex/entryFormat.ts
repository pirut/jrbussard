/* Checks a discrepancy entry written in the operator portal against the
   Survey mod's point format (mc-mods, mods/survey/README.md, "The point
   format" and "Sites"). The mod skips a bad entry with a log line; here the
   operator gets the reason before anything reaches the public list.

   Portal entries travel in /survey/list.json, so they may only use what fits
   in the entry itself: signs and sites built from shapes, lecterns and
   shelves. Structure templates live in datapacks, so they stay in the pack.
   Pure functions: no Convex imports, tested in tests/entryFormat.test.ts. */

export const ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
export const LIMITS = {
  steps: 512,
  offset: 1024,
  shapeBlocks: 4_000_000,
  findRadius: [1, 64] as const,
  signLines: 4,
  signLine: 90,
  shelfBooks: 6,
  bookTitle: 32,
  bookAuthor: 64,
  bookPages: 100,
  bookPage: 1024,
  entryBytes: 200_000,
};
export const SHAPES = ['box', 'cylinder', 'ring', 'sphere', 'dome', 'cone'] as const;
export const MODES = ['fill', 'carve', 'replace_solid'] as const;
export const FACINGS = ['north', 'south', 'east', 'west'] as const;

/* Blocks that fall when the block under them is missing. Decay on them leaves
   holes that drop whole columns and lag the server. */
const FALLING_RE = /^minecraft:(sand|red_sand|gravel|suspicious_sand|suspicious_gravel|[a-z_]+_concrete_powder|anvil|chipped_anvil|damaged_anvil|pointed_dripstone|scaffolding)(\[.*)?$/;
export function fallingBlocks(block: unknown): string[] {
  const names = Array.isArray(block) ? block.map((b) => (typeof b === 'string' ? b : (b as Json)?.block)) : [block];
  return names.filter((n): n is string => typeof n === 'string' && FALLING_RE.test(n));
}

/* Anchored builds must stay where Earth loads cubes around a player standing
   at the root point's base: 96 blocks up and down, less a margin. */
export const ANCHOR_Y = [-112, 79] as const;

const BLOCK_RE = /^[a-z0-9_.-]+:[a-z0-9_./-]+(\[[a-z0-9_]+=[a-z0-9_]+(,[a-z0-9_]+=[a-z0-9_]+)*\])?$/;
const BOOK_REF_RE = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

export class EntryError extends Error {}

type Json = Record<string, unknown>;

function fail(where: string, msg: string): never {
  throw new EntryError(where ? `${where}: ${msg}` : msg);
}
function isObj(x: unknown): x is Json {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}
function num(x: unknown, where: string, lo: number, hi: number): number {
  if (typeof x !== 'number' || !Number.isFinite(x)) fail(where, 'must be a number');
  if (x < lo || x > hi) fail(where, `must be between ${lo} and ${hi}`);
  return x;
}
function int(x: unknown, where: string, lo: number, hi: number): number {
  const n = num(x, where, lo, hi);
  if (!Number.isInteger(n)) fail(where, 'must be a whole number');
  return n;
}
function vec(x: unknown, where: string): [number, number, number] {
  if (!Array.isArray(x) || x.length !== 3) fail(where, 'must be [x, y, z]');
  return x.map((c, i) => int(c, `${where}[${i}]`, -LIMITS.offset, LIMITS.offset)) as [number, number, number];
}
function str(x: unknown, where: string, max: number): string {
  if (typeof x !== 'string') fail(where, 'must be text');
  if (x.length > max) fail(where, `is longer than ${max} characters`);
  return x;
}
function oneOf<T extends string>(x: unknown, where: string, options: readonly T[]): T {
  if (typeof x !== 'string' || !options.includes(x as T)) fail(where, `must be one of ${options.join(', ')}`);
  return x as T;
}

/* "minecraft:stone" or a weighted mix ["minecraft:sandstone", {"block": "minecraft:sand", "weight": 3}]. */
export function checkBlock(x: unknown, where: string): unknown {
  if (typeof x === 'string') {
    if (!BLOCK_RE.test(x)) fail(where, `"${x}" is not a block id such as minecraft:stone or minecraft:ladder[facing=north]`);
    return x;
  }
  if (!Array.isArray(x) || x.length === 0 || x.length > 16) fail(where, 'must be a block id or a list of 1 to 16 blocks');
  return x.map((b, i) => {
    if (typeof b === 'string') return checkBlock(b, `${where}[${i}]`);
    if (!isObj(b)) fail(`${where}[${i}]`, 'must be a block id or {"block", "weight"}');
    checkBlock(b.block, `${where}[${i}].block`);
    const out: Json = { block: b.block };
    if (b.weight !== undefined) out.weight = int(b.weight, `${where}[${i}].weight`, 1, 1000);
    return out;
  });
}

function checkBook(x: unknown, where: string): unknown {
  if (typeof x === 'string') {
    if (!BOOK_REF_RE.test(x)) fail(where, 'must be a book written in place or a datapack book id such as pack:catalogue');
    return x;
  }
  if (!isObj(x)) fail(where, 'must be a book');
  const title = str(x.title, `${where}.title`, LIMITS.bookTitle);
  if (!title.trim()) fail(`${where}.title`, 'is empty');
  const out: Json = { title };
  if (x.author !== undefined) out.author = str(x.author, `${where}.author`, LIMITS.bookAuthor);
  if (!Array.isArray(x.pages) || x.pages.length === 0) fail(`${where}.pages`, 'needs at least one page');
  if (x.pages.length > LIMITS.bookPages) fail(`${where}.pages`, `has more than ${LIMITS.bookPages} pages`);
  out.pages = x.pages.map((p, i) => str(p, `${where}.pages[${i}]`, LIMITS.bookPage));
  return out;
}

/* Roughly how many blocks a shape touches, to keep each under the mod's cap. */
export function shapeVolume(s: Json): number {
  const r = typeof s.radius === 'number' ? s.radius : 0;
  const h = typeof s.height === 'number' ? Math.abs(s.height) : 1;
  switch (s.shape) {
    case 'box': {
      const [x, y, z] = (s.size as number[]) ?? [1, 1, 1];
      return Math.abs(x * y * z);
    }
    case 'cylinder':
    case 'ring':
      return Math.PI * r * r * h;
    case 'sphere':
      return (4 / 3) * Math.PI * r ** 3;
    case 'dome':
      return (2 / 3) * Math.PI * r ** 3;
    case 'cone':
      return (Math.PI * r * r * h) / 3;
    default:
      return 0;
  }
}

function checkStep(x: unknown, where: string): Json {
  if (!isObj(x)) fail(where, 'must be an object');
  if (x.structure !== undefined) fail(where, 'structure steps need a template in the pack, so they can only be added there');
  if (x.shape !== undefined) {
    const shape = oneOf(x.shape, `${where}.shape`, SHAPES);
    const out: Json = { shape };
    if (shape === 'box') {
      if (!Array.isArray(x.size) || x.size.length !== 3) fail(`${where}.size`, 'must be [x, y, z]');
      out.size = x.size.map((c, i) => int(c, `${where}.size[${i}]`, 1, 2048));
    } else {
      out.radius = num(x.radius, `${where}.radius`, 0.5, 1024);
      if (x.inner !== undefined) out.inner = num(x.inner, `${where}.inner`, 0, 1024);
      if (shape === 'ring' && out.inner === undefined) fail(`${where}.inner`, 'is required for a ring');
      if (out.inner !== undefined && (out.inner as number) >= (out.radius as number)) fail(`${where}.inner`, 'must be less than the radius');
      if (shape === 'cylinder' || shape === 'ring' || shape === 'cone') {
        const lo = shape === 'cone' ? -1024 : 1;
        out.height = int(x.height, `${where}.height`, lo, 1024);
        if (out.height === 0) fail(`${where}.height`, 'must not be 0');
      }
    }
    if (x.offset !== undefined) out.offset = vec(x.offset, `${where}.offset`);
    const mode = x.mode === undefined ? 'fill' : oneOf(x.mode, `${where}.mode`, MODES);
    if (x.mode !== undefined) out.mode = mode;
    if (mode !== 'carve' || x.block !== undefined) {
      if (x.block === undefined) fail(`${where}.block`, 'is required unless the step carves');
      out.block = checkBlock(x.block, `${where}.block`);
    }
    if (x.decay !== undefined) {
      const d = num(x.decay, `${where}.decay`, 0, 0.999);
      if (d > 0) {
        const falling = fallingBlocks(out.block);
        if (falling.length) fail(`${where}.decay`, `can't be used with ${falling.join(', ')}: holes under falling blocks drop whole columns and lag the server`);
        out.decay = d;
      }
    }
    if (x.fill_below !== undefined) {
      if (typeof x.fill_below !== 'boolean') fail(`${where}.fill_below`, 'must be true or false');
      if (x.fill_below) out.fill_below = true;
    }
    if (shapeVolume(out) > LIMITS.shapeBlocks) fail(where, `touches more than ${LIMITS.shapeBlocks.toLocaleString('en-US')} blocks; split it up`);
    return out;
  }
  if (x.lectern !== undefined) {
    const out: Json = { lectern: vec(x.lectern, `${where}.lectern`) };
    if (x.facing !== undefined) out.facing = oneOf(x.facing, `${where}.facing`, FACINGS);
    if (x.book === undefined) fail(`${where}.book`, 'is required');
    out.book = checkBook(x.book, `${where}.book`);
    return out;
  }
  if (x.shelf !== undefined) {
    const out: Json = { shelf: vec(x.shelf, `${where}.shelf`) };
    if (x.facing !== undefined) out.facing = oneOf(x.facing, `${where}.facing`, FACINGS);
    if (!Array.isArray(x.books) || x.books.length === 0) fail(`${where}.books`, 'needs at least one book');
    if (x.books.length > LIMITS.shelfBooks) fail(`${where}.books`, `holds at most ${LIMITS.shelfBooks} books`);
    out.books = x.books.map((b, i) => checkBook(b, `${where}.books[${i}]`));
    return out;
  }
  fail(where, 'must be a shape, lectern or shelf step');
}

export type Checked = {
  entry: Json;
  sid: string;
  anchor?: string;
  lat?: number;
  lon?: number;
};

/* Returns the entry as it will be published (known fields only, in a stable
   order) or throws EntryError with a sentence the operator can act on. */
export function checkEntry(raw: unknown): Checked {
  if (!isObj(raw)) fail('', 'The entry must be a JSON object.');
  const sid = typeof raw.id === 'string' ? raw.id : '';
  if (!ID_PATTERN.test(sid)) fail('id', 'must be 1 to 32 letters, digits, - or _');
  const out: Json = { id: sid };
  if (raw.season !== undefined) out.season = int(raw.season, 'season', 0, 999);
  const anchor = raw.anchor === undefined || raw.anchor === '' ? undefined : raw.anchor;
  if (anchor !== undefined) {
    if (typeof anchor !== 'string' || !ID_PATTERN.test(anchor)) fail('anchor', 'must be another point id');
    if (anchor.toLowerCase() === sid.toLowerCase()) fail('anchor', 'cannot be the point itself');
  }
  const hasLat = raw.lat !== undefined && raw.lat !== null;
  const hasLon = raw.lon !== undefined && raw.lon !== null;
  if (hasLat !== hasLon) fail('lat/lon', 'give both or neither');
  if (!hasLat && anchor === undefined) fail('lat/lon', 'are required unless the point is anchored to another one');
  if (hasLat) {
    out.lat = num(raw.lat, 'lat', -90, 90);
    out.lon = num(raw.lon, 'lon', -180, 180);
  }
  if (raw.elevation_m !== undefined) out.elevation_m = num(raw.elevation_m, 'elevation_m', -11000, 9000);
  const kind = oneOf(raw.kind, 'kind', ['sign', 'site', 'structure'] as const);
  if (kind === 'structure') fail('kind', 'structure points need a template in the pack, so they can only be added there');
  out.kind = kind;
  const payload = raw.payload;
  if (!isObj(payload)) fail('payload', 'is required');
  if (kind === 'sign') {
    if (!Array.isArray(payload.text) || payload.text.length < 1 || payload.text.length > LIMITS.signLines) {
      fail('payload.text', `must be 1 to ${LIMITS.signLines} lines`);
    }
    out.payload = { text: payload.text.map((t, i) => str(t, `payload.text[${i}]`, LIMITS.signLine)) };
  } else {
    if (!Array.isArray(payload.steps) || payload.steps.length === 0) fail('payload.steps', 'needs at least one step');
    if (payload.steps.length > LIMITS.steps) fail('payload.steps', `has more than ${LIMITS.steps} steps`);
    out.payload = { steps: payload.steps.map((s, i) => checkStep(s, `step ${i + 1}`)) };
  }
  if (anchor !== undefined) {
    out.anchor = anchor;
    if (raw.anchor_offset !== undefined) out.anchor_offset = vec(raw.anchor_offset, 'anchor_offset');
  } else if (raw.anchor_offset !== undefined) {
    fail('anchor_offset', 'only applies to an anchored point');
  }
  if (raw.find_offset !== undefined) out.find_offset = vec(raw.find_offset, 'find_offset');
  if (raw.find_radius !== undefined) out.find_radius = int(raw.find_radius, 'find_radius', ...LIMITS.findRadius);
  if (raw.code !== undefined) fail('code', 'is not published in the remote list; leave it out');
  const size = JSON.stringify(out).length;
  if (size > LIMITS.entryBytes) fail('', `The entry is ${Math.round(size / 1000)} KB; keep it under ${LIMITS.entryBytes / 1000} KB.`);
  return {
    entry: out,
    sid,
    anchor,
    lat: out.lat as number | undefined,
    lon: out.lon as number | undefined,
  };
}

/* The lowest and highest block y a point's build reaches, from its base. */
export function yExtent(entry: Json): [number, number] {
  let lo = 0;
  let hi = 0;
  const take = (a: number, b: number) => {
    lo = Math.min(lo, a);
    hi = Math.max(hi, b);
  };
  const steps = ((entry.payload as Json)?.steps as Json[]) ?? [];
  for (const s of steps) {
    const at = (v: unknown) => (Array.isArray(v) ? (v[1] as number) : 0);
    if (s.shape !== undefined) {
      const y = at(s.offset);
      const r = typeof s.radius === 'number' ? s.radius : 0;
      const h = typeof s.height === 'number' ? s.height : 1;
      if (s.shape === 'box') take(y, y + ((s.size as number[])?.[1] ?? 1) - 1);
      else if (s.shape === 'sphere') take(y, y + Math.ceil(2 * r));
      else if (s.shape === 'dome') take(y, y + Math.ceil(r));
      else take(Math.min(y, y + h), Math.max(y, y + h) - 1);
      if (s.fill_below) lo = Math.min(lo, y - 64);
    } else if (s.lectern !== undefined) take(at(s.lectern), at(s.lectern));
    else if (s.shelf !== undefined) take(at(s.shelf), at(s.shelf));
  }
  if (Array.isArray(entry.find_offset)) take(entry.find_offset[1] as number, entry.find_offset[1] as number);
  return [lo, hi];
}

/* Follows anchors from `sid` and returns the chain, or throws on a loop or a
   missing point. `anchorOf` gives a point's anchor (undefined if it has none,
   null if the point does not exist). */
export function anchorChain(sid: string, anchorOf: (key: string) => string | undefined | null): string[] {
  const chain: string[] = [];
  let at: string | undefined = sid.toLowerCase();
  const seen = new Set<string>();
  while (at !== undefined) {
    if (seen.has(at)) throw new EntryError(`anchor: ${[...chain, at].join(' → ')} loops back on itself`);
    seen.add(at);
    chain.push(at);
    const next = anchorOf(at);
    if (next === null) throw new EntryError(`anchor: there is no point "${at}"`);
    at = next?.toLowerCase();
  }
  return chain;
}
