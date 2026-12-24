/* What the agent door accepts. Pure: checks one op and says plainly what is
   wrong. Fields left out keep their value; null empties an optional field. */

export class OpError extends Error {}

type Check = (value: unknown, name: string) => unknown;

const str = (max: number, min = 0): Check => (v, name) => {
  if (typeof v !== 'string') throw new OpError(`${name} must be text.`);
  const t = v.trim();
  if (t.length < min) throw new OpError(`${name} must not be empty.`);
  if (t.length > max) throw new OpError(`${name} is too long (${t.length} characters, at most ${max}).`);
  return t;
};
const num = (min: number, max: number): Check => (v, name) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new OpError(`${name} must be a number from ${min} to ${max}.`);
  return v;
};
const oneOf = (...all: string[]): Check => (v, name) => {
  if (typeof v !== 'string' || !all.includes(v)) throw new OpError(`${name} must be one of: ${all.join(', ')}.`);
  return v;
};
const list = (item: Check, max: number): Check => (v, name) => {
  if (!Array.isArray(v)) throw new OpError(`${name} must be a list.`);
  if (v.length > max) throw new OpError(`${name} has too many entries (at most ${max}).`);
  return v.map((x, i) => item(x, `${name}[${i}]`));
};
const bool: Check = (v, name) => {
  if (typeof v !== 'boolean') throw new OpError(`${name} must be true or false.`);
  return v;
};
/* Milliseconds or an ISO date. */
const time: Check = (v, name) => {
  const ms = typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) : NaN;
  if (!Number.isFinite(ms) || ms < 0 || ms > 8.64e15) throw new OpError(`${name} must be milliseconds or an ISO date.`);
  return ms;
};
const key: Check = (v, name) => {
  if (typeof v !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(v))
    throw new OpError(`${name} must be 1 to 100 letters, digits, dots, dashes, colons or underscores, starting with a letter or digit.`);
  return v;
};

const LINE = 200;
const SHORT = 1000;
const LONG = 40_000;

type Spec = { need: string[]; fields: Record<string, Check> };
const imageType = oneOf('image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif');
const audioType = oneOf('audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm', 'audio/flac');
const remove: Spec = { need: ['key'], fields: { key } };

export const SPECS: Record<string, Spec> = {
  'part.set': {
    need: ['key'],
    fields: {
      key, title: str(LINE, 1), area: str(80), status: oneOf('planned', 'working', 'review', 'joined', 'blocked', 'dropped'), summary: str(SHORT),
      detail: str(LONG), progress: num(0, 100), who: str(LINE), where: str(80), order: num(-1e9, 1e9), dependsOn: list(key, 50),
    },
  },
  'milestone.set': { need: ['key'], fields: { key, title: str(LINE, 1), summary: str(SHORT), status: oneOf('ahead', 'now', 'done'), order: num(-1e9, 1e9) } },
  'post.add': {
    need: ['key'],
    fields: { key, kind: oneOf('update', 'picture', 'decision', 'note'), title: str(LINE, 1), body: str(LONG), part: key, pictures: list(key, 24), at: time },
  },
  'picture.start': { need: ['key', 'type', 'bytes'], fields: { key, type: imageType, bytes: num(1, 25_000_000) } },
  'picture.finish': {
    need: ['key'],
    fields: {
      key, storageId: str(100, 1), caption: str(SHORT), alt: str(SHORT), width: num(1, 30_000), height: num(1, 30_000), part: key,
      verdict: oneOf('good', 'rough', 'rejected'), compareWith: key, at: time,
    },
  },
  'music.start': { need: ['key', 'type', 'bytes'], fields: { key, type: audioType, bytes: num(1, 60_000_000) } },
  'music.set': { need: ['key'], fields: { key, title: str(LINE, 1), mood: str(SHORT), storageId: str(100, 1), order: num(-1e9, 1e9) } },
  'question.set': {
    need: ['key'],
    fields: { key, title: str(300, 1), body: str(LONG), options: list(str(300, 1), 12), status: oneOf('open', 'answered'), answer: str(LONG), reopen: bool },
  },
  'status.set': { need: [], fields: { headline: str(300, 1), body: str(SHORT), agentsRunning: num(0, 1000), at: time } },
  'commit.add': { need: ['hash', 'message', 'branch', 'at'], fields: { hash: str(64, 7), message: str(LONG, 1), branch: str(LINE, 1), at: time, part: key } },
  'comment.reply': { need: ['commentId', 'body'], fields: { commentId: str(100, 1), body: str(LONG, 1) } },
  'comment.mark': { need: ['commentId', 'state'], fields: { commentId: str(100, 1), state: oneOf('seen', 'doing', 'done') } },
  inbox: { need: [], fields: { after: str(40), limit: num(1, 200) } },
  state: { need: [], fields: {} },
  'password.set': { need: ['password'], fields: {} },
  'secret.set': { need: ['name', 'value'], fields: { name: oneOf('github') } },
  'part.remove': remove,
  'milestone.remove': remove,
  'post.remove': remove,
  'picture.remove': remove,
  'music.remove': remove,
  'question.remove': remove,
};
/* Secrets are checked without trimming, and never echoed. */
const secret = (min: number): Check => (v, name) => {
  if (typeof v !== 'string' || v.length < min || v.length > 500) throw new OpError(`${name} must be text of ${min} to 500 characters.`);
  return v;
};
SPECS['password.set'].fields.password = secret(8);
SPECS['secret.set'].fields.value = secret(16);

const KEEP_NULL = new Set(['key', 'title', 'status', 'kind', 'headline', 'storageId', 'at', 'reopen']);

export type CleanOp = { op: string; fields: Record<string, any>; clear: string[] };

export function cleanOp(raw: unknown): CleanOp {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new OpError('An op must be an object like {"op": "state"}.');
  const { op, ...rest } = raw as Record<string, unknown>;
  if (typeof op !== 'string' || !Object.hasOwn(SPECS, op)) throw new OpError(`Unknown op. Known: ${Object.keys(SPECS).join(', ')}.`);
  const spec = SPECS[op];
  const fields: Record<string, any> = {};
  const clear: string[] = [];
  for (const [name, value] of Object.entries(rest)) {
    if (!Object.hasOwn(spec.fields, name)) throw new OpError(`${op} has no field "${name.slice(0, 60)}". It takes: ${Object.keys(spec.fields).join(', ') || 'nothing'}.`);
    if (value === undefined) continue;
    if (value === null) {
      if (spec.need.includes(name) || KEEP_NULL.has(name)) throw new OpError(`${op}: ${name} cannot be emptied.`);
      clear.push(name);
      continue;
    }
    try {
      fields[name] = spec.fields[name](value, name);
    } catch (e) {
      throw new OpError(`${op}: ${(e as Error).message}`);
    }
  }
  for (const name of spec.need) if (fields[name] === undefined) throw new OpError(`${op} needs ${name}.`);
  return { op, fields, clear };
}
