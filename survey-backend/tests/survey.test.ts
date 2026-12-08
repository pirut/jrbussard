import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { createHmac, createHash } from 'node:crypto';
import schema from '../convex/schema';
import { api, internal } from '../convex/_generated/api';
import { codeTail, hex, hmacSha256, parsePersonal, personalCode, phraseHash, sha256, utf8 } from '../convex/code';

const modules = import.meta.glob('../convex/**/*.ts');
const KEY = 'test-key-for-the-field-office';

const content = {
  season: 1,
  discrepancies: [
    { sid: '001', season: 1, released: true, entry: { id: '001', season: 1, lat: 37.7459, lon: -119.5332, kind: 'sign', payload: { text: ['x'] }, code: 'SECRET' }, lat: 37.7459, lon: -119.5332, title: 'The half dome', signalDeg: 10 },
    { sid: '002', season: 1, released: false, entry: { id: '002', lat: 1, lon: 2, kind: 'sign', payload: { text: ['y'] } }, lat: 1, lon: 2, title: 'Unreleased', signalDeg: 0, staticCode: 'bad water' },
  ],
  docs: [
    { slug: 'charter', serial: 'S-000', title: 'Charter', body: 'open', order: 0, hidden: false, unlock: { kind: 'open' as const } },
    { slug: 'dome', serial: 'S-001', title: 'Dome', body: 'found', order: 1, hidden: false, unlock: { kind: 'find' as const, sid: '001' } },
    { slug: 'two', serial: 'S-002', title: 'Two', body: 'two', order: 2, hidden: false, unlock: { kind: 'count' as const, n: 2 } },
    { slug: 'secret', serial: 'S-003', title: 'Secret', body: 'shh', order: 3, hidden: true, unlock: { kind: 'phrase' as const, hash: phraseHash('Forty thousand kilometres') } },
    { slug: 'j0', serial: 'J-00', title: 'Day book', body: 'start here', order: 0, hidden: false, kind: 'journal' as const, dated: 'Week one', unlock: { kind: 'open' as const } },
    { slug: 'j1', serial: 'J-01', title: 'Under the eye', body: 'go north', order: 1, hidden: false, kind: 'journal' as const, unlock: { kind: 'find' as const, sid: '001' } },
    { slug: 'j2', serial: 'J-02', title: 'Two of us', body: 'together', order: 2, hidden: false, kind: 'journal' as const, minFinders: 2, unlock: { kind: 'find' as const, sid: '001' } },
    { slug: 'j3', serial: 'J-03', title: 'Not yet', body: 'wait', order: 3, hidden: false, kind: 'journal' as const, notBefore: Date.UTC(2099, 0, 1), unlock: { kind: 'find' as const, sid: '001' } },
    { slug: 'later', serial: 'S-004', title: 'Later', body: 'soon', order: 4, hidden: false, unlock: { kind: 'date' as const, at: Date.UTC(2099, 0, 1) } },
  ],
  transmissions: [
    { at: 0, text: 'past' },
    { at: Date.UTC(2099, 0, 1), text: 'future' },
    { at: 0, text: 'after the dome', sid: '001' },
  ],
};

describe('codes', () => {
  it('sha256 and hmac match node', () => {
    for (const s of ['', 'abc', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(200)]) {
      expect(hex(sha256(utf8(s)))).toBe(createHash('sha256').update(s).digest('hex'));
    }
    const long = 'k'.repeat(100);
    expect(hex(hmacSha256(utf8(long), utf8('m')))).toBe(createHmac('sha256', long).update('m').digest('hex'));
    expect(hex(hmacSha256(utf8('key'), utf8('msg')))).toBe(createHmac('sha256', 'key').update('msg').digest('hex'));
  });

  it('makes the published test vector', () => {
    // Kept in step with the Survey mod (mc-mods mods/survey) and docs/survey.md.
    expect(personalCode('test-key', '001', 'Steve')).toBe(`001-${codeTail('test-key', '001', 'steve').slice(0, 4)}-${codeTail('test-key', '001', 'steve').slice(4)}`);
    const mac = createHmac('sha256', 'test-key').update('survey/v1/001/steve').digest();
    let bits = 0n;
    for (let i = 0; i < 5; i++) bits = (bits << 8n) | BigInt(mac[i]);
    let want = '';
    for (let i = 7; i >= 0; i--) want += '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[Number((bits >> BigInt(i * 5)) & 31n)];
    expect(codeTail('test-key', '001', 'Steve')).toBe(want);
  });

  it('reads codes leniently', () => {
    expect(parsePersonal(' 001-abcd-efgh ')).toEqual({ sid: '001', tail: 'ABCDEFGH' });
    expect(parsePersonal('001-0OIL-UUUU')).toEqual({ sid: '001', tail: '0011VVVV' });
    expect(parsePersonal('a-b_c-ABCDEFGH')).toEqual({ sid: 'a-b_c', tail: 'ABCDEFGH' });
    expect(parsePersonal('nonsense')).toBeNull();
  });
});

describe('field office', () => {
  beforeEach(() => {
    vi.stubEnv('SURVEY_CODE_KEY', KEY);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function setup() {
    const t = convexTest(schema, modules);
    await t.mutation(internal.admin.importContent, content);
    return t;
  }

  it('serves the list without codes or unreleased points', async () => {
    const t = await setup();
    const list = await t.query(internal.admin.list, {});
    expect(list.format).toBe(1);
    expect(list.discrepancies).toHaveLength(1);
    expect(list.discrepancies[0]).not.toHaveProperty('code');
    expect(JSON.stringify(list)).not.toContain('SECRET');
    const res = await t.fetch('/list.json');
    expect(res.status).toBe(200);
    expect((await res.json()).discrepancies[0].id).toBe('001');
  });

  async function find(t: ReturnType<typeof convexTest>, player: string, code: string) {
    const res = await t.fetch('/find', { method: 'POST', body: JSON.stringify({ format: 1, player, code }) });
    return { status: res.status, body: await res.json() };
  }

  it('logs a find from the mod once, only for its owner', async () => {
    const t = await setup();
    const code = personalCode(KEY, '001', 'Steve');
    expect((await find(t, 'Alex', code)).status).toBe(400);
    const r = await find(t, 'Steve', code.toLowerCase());
    expect(r).toMatchObject({ status: 201, body: { ok: true, result: 'logged', id: '001', rank: 1, opened: 2, journal: 1 } });
    // (Alex's find below opens the two-person journal page.)
    expect((await find(t, 'STEVE', code)).body.result).toBe('already');
    expect((await find(t, 'Alex', personalCode(KEY, '001', 'alex'))).body).toMatchObject({ result: 'logged', rank: 2, opened: 1, journal: 1 });
    const status = await t.query(api.survey.status, {});
    expect(status).toMatchObject({ logged: 1, released: 1, agents: 2 });
    expect(status.recent[0]).toMatchObject({ agent: 'Alex', sid: '001' });
    expect(status.transmissions.map((x: { text: string }) => x.text)).toEqual(['after the dome', 'past']);
    const map = await t.query(api.survey.map, {});
    expect(map.found[0]).toMatchObject({ sid: '001', firstBy: 'Steve', finds: 2 });
    expect((await find(t, 'no spaces', code)).status).toBe(400);
    expect((await t.fetch('/find', { method: 'POST', body: 'nope' })).status).toBe(400);
  });

  it('opens files by find and by phrase', async () => {
    const t = await setup();
    let arc = await t.query(api.survey.archive, {});
    expect(arc.some((d: { serial: string }) => d.serial === 'S-001')).toBe(false);
    expect(arc.every((d: { open: boolean }) => d.open)).toBe(true);
    await find(t, 'Steve', personalCode(KEY, '001', 'Steve'));
    expect((await t.query(api.survey.doc, { slug: 'dome' }))?.body).toBe('found');
    expect(arc.some((d: { serial: string }) => d.serial === 'S-003')).toBe(false);
    expect((await t.mutation(api.survey.phrase, { phrase: 'wrong words' })).result).toBe('unknown');
    const ph = await t.mutation(api.survey.phrase, { phrase: 'forty-thousand  KILOMETRES!' });
    expect(ph).toMatchObject({ result: 'phrase', slug: 'secret', first: true });
    arc = await t.query(api.survey.archive, {});
    expect(arc.find((d: { serial: string }) => d.serial === 'S-003')).toMatchObject({ open: true, slug: 'secret' });
    expect(arc.some((d: { serial: string }) => d.serial === 'S-004')).toBe(false);
    const ledger = await t.query(api.survey.agent, { name: 'steve' });
    expect(ledger?.finds.map((f: { sid: string }) => f.sid)).toEqual(['001']);
  });

  it('never lists unlisted files, but serves them by address once open', async () => {
    const t = convexTest(schema, modules);
    const extra = [
      { slug: 'drawer', serial: 'X-1', title: 'Drawer', body: 'by address', order: 9, hidden: true, unlisted: true, unlock: { kind: 'open' as const } },
      { slug: 'cellar', serial: 'X-2', title: 'Cellar', body: 'after the dome', order: 9, hidden: true, unlisted: true, unlock: { kind: 'find' as const, sid: '001' } },
    ];
    await t.mutation(internal.admin.importContent, { ...content, docs: [...content.docs, ...extra] });
    const listed = (await t.query(api.survey.archive, {})).map((d: { serial: string }) => d.serial);
    expect(listed).not.toContain('X-1');
    expect((await t.query(api.survey.doc, { slug: 'drawer' }))?.body).toBe('by address');
    expect(await t.query(api.survey.doc, { slug: 'cellar' })).toBeNull();
    await find(t, 'Steve', personalCode(KEY, '001', 'Steve'));
    expect((await t.query(api.survey.doc, { slug: 'cellar' }))?.body).toBe('after the dome');
    expect((await t.query(api.survey.archive, {})).map((d: { serial: string }) => d.serial)).not.toContain('X-2');
  });

  it('opens journal pages on finds and keeps them out of the archive', async () => {
    const t = await setup();
    expect((await t.query(api.survey.archive, {})).some((d: { serial: string }) => d.serial.startsWith('J-'))).toBe(false);
    let j = await t.query(api.survey.journal, {});
    expect(j[0]).toEqual({ serial: 'J-00', open: true, title: 'Day book', dated: 'Week one', body: 'start here', openedAt: null, openedBy: null });
    expect(j[1]).toEqual({ serial: 'J-01', open: false, clearance: 'Not yet received. Arrives when someone logs the case this page concerns.' });
    expect(j[2]).toMatchObject({ open: false, clearance: expect.stringContaining('2 participants') });
    expect(j[3]).toMatchObject({ open: false, clearance: expect.stringContaining('Not before Jan. 1, 2099') });
    await find(t, 'Steve', personalCode(KEY, '001', 'Steve'));
    j = await t.query(api.survey.journal, {});
    expect(j[1]).toMatchObject({ serial: 'J-01', open: true, title: 'Under the eye', body: 'go north', openedBy: 'Steve' });
    expect(j[2]).toMatchObject({ open: false });
    // A second participant at the same case opens the two-person page, and earns the dated one early.
    expect((await find(t, 'Alex', personalCode(KEY, '001', 'Alex'))).body).toMatchObject({ opened: 1, journal: 1 });
    j = await t.query(api.survey.journal, {});
    expect(j[2]).toMatchObject({ open: true, openedBy: 'Alex' });
    expect(j[3]).toEqual({ serial: 'J-03', open: false, clearance: 'Received. Released Jan. 1, 2099.' });
  });

  it('opens journal pages strictly in order', async () => {
    const t = convexTest(schema, modules);
    const page = (n: number, sid: string) => ({ slug: `p${n}`, serial: `J-0${n}`, title: `P${n}`, body: `b${n}`, order: n, hidden: false, kind: 'journal' as const, unlock: { kind: 'find' as const, sid } });
    await t.mutation(internal.admin.importContent, {
      ...content,
      discrepancies: [...content.discrepancies, { sid: '003', season: 1, released: false, entry: { id: '003', lat: 3, lon: 4, kind: 'sign', payload: { text: ['z'] } }, lat: 3, lon: 4, title: 'Three', signalDeg: 0 }],
      docs: [page(1, '001'), page(2, '002'), page(3, '003')],
    });
    const open = async () => (await t.query(api.survey.journal, {})).map((p: { open: boolean }) => p.open);
    // Stumbling on 003 first opens nothing: its page waits for the one before.
    await find(t, 'Steve', personalCode(KEY, '003', 'Steve'));
    expect(await open()).toEqual([false, false, false]);
    await find(t, 'Steve', personalCode(KEY, '001', 'Steve'));
    expect(await open()).toEqual([true, false, false]);
    // Logging 002 opens its page and, in the same pass, the 003 page already earned.
    expect((await find(t, 'Alex', personalCode(KEY, '002', 'Alex'))).body).toMatchObject({ journal: 2 });
    expect(await open()).toEqual([true, true, true]);
  });

  it('clears playtest progress on request', async () => {
    const t = await setup();
    await find(t, 'Steve', personalCode(KEY, '001', 'Steve'));
    expect(await t.mutation(internal.admin.resetProgress, { confirm: 'reset' })).toEqual({ finds: 1, agents: 1 });
    expect(await t.query(api.survey.status, {})).toMatchObject({ logged: 0, agents: 0 });
    expect((await t.query(api.survey.journal, {}))[1]).toMatchObject({ open: false });
    expect(await t.query(api.survey.doc, { slug: 'dome' })).toBeNull();
    expect((await find(t, 'Steve', personalCode(KEY, '001', 'Steve'))).body).toMatchObject({ result: 'logged', rank: 1 });
  });

  it('keeps finds across a re-import and opens files already earned', async () => {
    const t = await setup();
    await find(t, 'Steve', personalCode(KEY, '001', 'Steve'));
    const more = { ...content, docs: [...content.docs, { slug: 'late', serial: 'S-005', title: 'Late', body: 'l', order: 5, hidden: false, unlock: { kind: 'find' as const, sid: '001' } }] };
    const r = await t.mutation(internal.admin.importContent, more);
    expect(r.opened).toContain('late');
    expect((await t.query(api.survey.map, {})).found).toHaveLength(1);
    await t.mutation(internal.admin.forgetFind, { agent: 'steve', sid: '001' });
    expect((await t.query(api.survey.map, {})).found).toHaveLength(0);
  });

  it('refuses floods of wrong codes', async () => {
    const t = await setup();
    for (let i = 0; i < 10; i++) await find(t, 'Spam', `001-AAAA-AAA${i}`);
    expect((await find(t, 'Spam', '001-AAAA-AAAX')).status).toBe(429);
  });

  it('takes contact messages for the console', async () => {
    const t = await setup();
    await expect(t.mutation(api.survey.contact, { subject: 'Hi', body: 'short' })).rejects.toThrow(/subject|characters/);
    await expect(t.mutation(api.survey.contact, { subject: 'Question', body: 'What is the Commission?', email: 'not-an-email' })).rejects.toThrow(/email/);
    const r = await t.mutation(api.survey.contact, { subject: 'Question', body: 'What is the Commission?', email: 'a@b.co', player: 'Steve' });
    expect(r).toEqual({ ok: true, ref: 'IN-000001' });
    expect(await t.mutation(api.survey.contact, { subject: 'Spam', body: 'buy things now please', trap: 'x' })).toEqual({ ok: true, ref: 'IN-000000' });
    vi.stubEnv('SURVEY_ADMIN_EMAILS', 'ops@example.com');
    const op = t.withIdentity({ subject: 'op', email: 'ops@example.com', emailVerified: true, issuer: 'test' });
    await expect(t.query(api.portal.inquiries, {})).rejects.toThrow(/Sign in/);
    const rows = await op.query(api.portal.inquiries, {});
    expect(rows).toHaveLength(1);
    await op.mutation(api.portal.updateInquiry, { id: rows[0]._id, status: 'answered', reply: 'We do not comment.' });
    expect(await op.query(api.portal.inquiries, { status: 'answered' })).toMatchObject([{ reply: 'We do not comment.', ref: 'IN-000001' }]);
  });

  it('accepts direct submissions in the standard format', async () => {
    const t = await setup();
    const post = (body: unknown) => t.fetch('/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const ok = await post({
      format: 1, type: 'observation', summary: 'Wrong sign', details: 'It points north.', source: 'bugcourier', player: 'Alex',
      lat: 36.2, lon: -116.8, mod: { id: 'survey', version: '0.1.0' }, environment: { Minecraft: '1.21.1' },
      attachments: [{ name: 'latest.log', text: 'x'.repeat(500_000) }],
    });
    expect(ok.status).toBe(201);
    expect(await ok.json()).toEqual({ ok: true, ref: 'FR-000001' });
    const rows = await t.query(internal.admin.reports, {});
    expect(rows[0]).toMatchObject({ source: 'bugcourier', lat: 36.2, mod: { id: 'survey' }, environment: { Minecraft: '1.21.1' } });
    expect(rows[0].attachments?.[0].text.length).toBe(400_000);
    expect((await post({ format: 2, summary: 'x' })).status).toBe(400);
    expect((await post({ summary: 'x', lat: 10 })).status).toBe(400);
    expect((await post({ summary: '', details: '' })).status).toBe(400);
    const second = await post({ summary: 'Second', player: 'Steve', case: '001', type: 'malfunction' });
    expect(await second.json()).toEqual({ ok: true, ref: 'FR-000002' });
    const bad = await t.fetch('/report', { method: 'POST', body: 'not json' });
    expect(bad.status).toBe(400);
  });
});
