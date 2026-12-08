import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api, internal } from '../convex/_generated/api';
import { checkEntry, checkBlock, EntryError, anchorChain } from '../convex/entryFormat';

const modules = import.meta.glob('../convex/**/*.ts');
const OP = { subject: 'op', email: 'Ops@Example.com', emailVerified: true, issuer: 'test' };

const library = {
  id: 'lib-1',
  season: 1,
  lat: 21.124,
  lon: -11.402,
  kind: 'site',
  payload: {
    steps: [
      { shape: 'dome', radius: 24, block: ['minecraft:sandstone', { block: 'minecraft:smooth_sandstone', weight: 3 }], decay: 0.2 },
      { shape: 'cylinder', radius: 20, height: 18, offset: [0, -20, 0], mode: 'carve' },
      { lectern: [0, -19, 0], facing: 'north', book: { title: 'Accession Register', author: 'CSE', pages: ['One', 'Two'] } },
      { shelf: [3, -19, 0], books: ['pack:catalogue'] },
    ],
  },
  find_radius: 8,
};

describe('entry format', () => {
  it('accepts a full site and drops unknown fields', () => {
    const c = checkEntry({ ...library, extra: 'x' });
    expect(c.entry).not.toHaveProperty('extra');
    expect((c.entry.payload as any).steps).toHaveLength(4);
    expect((c.entry.payload as any).steps[1]).toEqual({ shape: 'cylinder', radius: 20, height: 18, offset: [0, -20, 0], mode: 'carve' });
  });

  it('explains what is wrong', () => {
    const bad = (e: unknown) => {
      try {
        checkEntry(e);
      } catch (err) {
        expect(err).toBeInstanceOf(EntryError);
        return (err as Error).message;
      }
      throw new Error('accepted');
    };
    expect(bad({ ...library, id: 'no spaces' })).toMatch(/^id:/);
    expect(bad({ ...library, lat: undefined, lon: undefined })).toMatch(/lat\/lon/);
    expect(bad({ ...library, kind: 'structure' })).toMatch(/pack/);
    expect(bad({ ...library, code: 'X' })).toMatch(/^code:/);
    expect(bad({ ...library, payload: { steps: [{ shape: 'ring', radius: 5, height: 2, block: 'minecraft:stone' }] } })).toMatch(/inner/);
    expect(bad({ ...library, payload: { steps: [{ shape: 'box', size: [2000, 2000, 2], block: 'minecraft:stone' }] } })).toMatch(/blocks/);
    expect(bad({ ...library, payload: { steps: [{ shape: 'box', size: [1, 1, 1], block: 'minecraft:stone', offset: [0, 2000, 0] }] } })).toMatch(/offset/);
    expect(bad({ ...library, payload: { steps: [{ structure: 'pack:hall' }] } })).toMatch(/pack/);
    expect(bad({ ...library, payload: { steps: [{ lectern: [0, 0, 0], book: { title: 'x'.repeat(33), pages: ['a'] } }] } })).toMatch(/title/);
    expect(bad({ ...library, payload: { steps: [{ shape: 'box', size: [1, 1, 1], block: 'Stone' }] } })).toMatch(/block id/);
    expect(bad({ ...library, payload: { steps: Array(513).fill({ shape: 'box', size: [1, 1, 1], block: 'minecraft:stone' }) } })).toMatch(/512/);
  });

  it('refuses decay on falling blocks', () => {
    const step = (block: unknown) => ({ ...library, payload: { steps: [{ shape: 'box', size: [3, 3, 3], block, decay: 0.3 }] } });
    expect(() => checkEntry(step('minecraft:sand'))).toThrow(/falling/);
    expect(() => checkEntry(step(['minecraft:sandstone', { block: 'minecraft:gravel', weight: 2 }]))).toThrow(/gravel/);
    expect(() => checkEntry(step('minecraft:red_concrete_powder'))).toThrow(/falling/);
    expect(() => checkEntry(step('minecraft:sandstone'))).not.toThrow();
  });

  it('reads block states and mixes', () => {
    expect(checkBlock('minecraft:ladder[facing=north,waterlogged=false]', 'b')).toBe('minecraft:ladder[facing=north,waterlogged=false]');
    expect(checkBlock(['minecraft:a', { block: 'minecraft:b', weight: 2 }], 'b')).toEqual(['minecraft:a', { block: 'minecraft:b', weight: 2 }]);
  });

  it('finds anchor loops', () => {
    const a: Record<string, string | undefined> = { a: 'b', b: 'c', c: undefined };
    expect(anchorChain('a', (k) => (k in a ? a[k] : null))).toEqual(['a', 'b', 'c']);
    expect(() => anchorChain('a', (k) => ({ a: 'b', b: 'a' } as Record<string, string>)[k])).toThrow(/loops/);
    expect(() => anchorChain('a', (k) => (k === 'a' ? 'zz' : null))).toThrow(/no point/);
  });
});

describe('operator portal', () => {
  beforeEach(() => {
    vi.stubEnv('SURVEY_ADMIN_EMAILS', 'ops@example.com, other@example.com');
    vi.stubEnv('SURVEY_CODE_KEY', 'test-key-for-the-field-office');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('lets only listed, verified emails in', async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(api.portal.me, {})).toMatchObject({ signedIn: false, allowed: false });
    await expect(t.query(api.portal.entries, {})).rejects.toThrow(/Sign in/);
    const stranger = t.withIdentity({ ...OP, email: 'someone@else.com' });
    await expect(stranger.query(api.portal.entries, {})).rejects.toThrow(/not an operator/);
    const unverified = t.withIdentity({ ...OP, emailVerified: false });
    await expect(unverified.mutation(api.portal.save, { entry: library, title: 'L', signalDeg: 0 })).rejects.toThrow(/not an operator/);
    expect(await t.withIdentity(OP).query(api.portal.me, {})).toMatchObject({ allowed: true, email: 'ops@example.com' });
  });

  it('creates, anchors, releases and publishes', async () => {
    const t = convexTest(schema, modules);
    const op = t.withIdentity(OP);
    await op.mutation(api.portal.save, { entry: library, title: 'The library', signalDeg: 5 });
    const child = { id: 'lib-2', kind: 'sign', anchor: 'LIB-1', anchor_offset: [4, -19, 2], payload: { text: ['Returned'] } };
    await op.mutation(api.portal.save, { entry: child, title: 'A return slip', signalDeg: 0 });
    let rows = await op.query(api.portal.entries, {});
    const kid = rows.find((r) => r.sid === 'lib-2')!;
    expect(kid).toMatchObject({ origin: 'portal', released: false, anchor: 'lib-1', lat: 21.124, lon: -11.402 });
    expect(kid.entry.anchor).toBe('lib-1');

    // Nothing is public until released, and the child waits for its anchor.
    expect((await t.query(internal.admin.list, {})).discrepancies).toHaveLength(0);
    await expect(op.mutation(api.portal.setReleased, { sid: 'lib-2', released: true })).rejects.toThrow(/Release lib-1 first/);
    await op.mutation(api.portal.setReleased, { sid: 'lib-1', released: true });
    await op.mutation(api.portal.setReleased, { sid: 'lib-2', released: true });
    const list = await t.query(internal.admin.list, {});
    expect(list.discrepancies.map((d: any) => d.id)).toEqual(['lib-1', 'lib-2']);
    expect(list.discrepancies[1]).not.toHaveProperty('lat');
    await expect(op.mutation(api.portal.setReleased, { sid: 'lib-1', released: false })).rejects.toThrow(/Withdraw lib-2/);

    // Moving the anchor moves the child on the map; ids can't be retyped.
    await op.mutation(api.portal.save, { entry: { ...library, lat: 10, lon: 10 }, title: 'The library', signalDeg: 5, editing: 'lib-1' });
    rows = await op.query(api.portal.entries, {});
    expect(rows.find((r) => r.sid === 'lib-2')).toMatchObject({ lat: 10, lon: 10 });
    await expect(op.mutation(api.portal.save, { entry: { ...library, id: 'lib-9' }, title: 'x', signalDeg: 0, editing: 'lib-1' })).rejects.toThrow(/can’t change/);
    await expect(op.mutation(api.portal.save, { entry: library, title: 'dupe', signalDeg: 0 })).rejects.toThrow(/already/);
    await expect(op.mutation(api.portal.save, { entry: { ...child, id: 'lib-3', anchor: 'nope' }, title: 'x', signalDeg: 0 })).rejects.toThrow(/no point/);
    await expect(op.mutation(api.portal.remove, { sid: 'lib-1' })).rejects.toThrow(/Withdraw/);
    // Anchored builds stay within Earth's loaded height around the root's base.
    const deep = { id: 'lib-deep', kind: 'sign', anchor: 'lib-2', anchor_offset: [0, -120, 0], payload: { text: ['x'] } };
    await expect(op.mutation(api.portal.save, { entry: deep, title: 'x', signalDeg: 0 })).rejects.toThrow(/-112/);
    await op.mutation(api.portal.save, { entry: { ...deep, anchor_offset: [0, -90, 0] }, title: 'ok', signalDeg: 0 });
    const tall = { id: 'lib-tall', kind: 'site', anchor: 'lib-1', anchor_offset: [0, 70, 0], payload: { steps: [{ shape: 'box', size: [2, 20, 2], block: 'minecraft:stone' }] } };
    await expect(op.mutation(api.portal.save, { entry: tall, title: 'x', signalDeg: 0 })).rejects.toThrow(/\+79/);
    expect(await op.query(api.portal.codeFor, { sid: 'lib-1', player: 'Steve' })).toMatch(/^lib-1-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  });

  it('keeps pack and portal entries apart', async () => {
    const t = convexTest(schema, modules);
    const op = t.withIdentity(OP);
    const packEntry = { id: '001', lat: 1, lon: 2, kind: 'sign', payload: { text: ['x'] } };
    await t.mutation(internal.admin.importContent, {
      discrepancies: [
        { sid: '001', season: 1, released: true, entry: packEntry, lat: 1, lon: 2, title: 'One', signalDeg: 0 },
        { sid: '001b', season: 1, released: false, entry: { id: '001b', anchor: '001', kind: 'sign', payload: { text: ['y'] } }, anchor: '001', title: 'In one', signalDeg: 0 },
      ],
      docs: [],
    });
    await op.mutation(api.portal.save, { entry: { ...library, id: 'web-1' }, title: 'Web', signalDeg: 0 });
    await expect(op.mutation(api.portal.save, { entry: packEntry, title: 'x', signalDeg: 0, editing: '001' })).rejects.toThrow(/pack/);
    await expect(op.mutation(api.portal.setReleased, { sid: '001', released: false })).rejects.toThrow(/pack/);
    // A portal point can live inside a pack point.
    await op.mutation(api.portal.save, { entry: { id: 'web-2', anchor: '001', kind: 'sign', payload: { text: ['z'] } }, title: 'In the pack one', signalDeg: 0 });
    // Import and prune never touch portal entries, and refuse to overwrite one.
    await t.mutation(internal.admin.prune, { sids: ['001'], slugs: [] });
    const rows = await op.query(api.portal.entries, {});
    expect(rows.map((r) => r.sid).sort()).toEqual(['001', 'web-1', 'web-2']);
    expect(rows.find((r) => r.sid === 'web-2')).toMatchObject({ lat: 1, lon: 2 });
    await expect(
      t.mutation(internal.admin.importContent, {
        discrepancies: [{ sid: 'WEB-1', season: 1, released: false, entry: packEntry, lat: 1, lon: 2, title: 'x', signalDeg: 0 }],
        docs: [],
      }),
    ).rejects.toThrow(/operator portal/);
  });
});
