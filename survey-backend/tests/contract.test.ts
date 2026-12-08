import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { personalCode, phraseHash } from '../convex/code';
// @ts-expect-error plain JavaScript module
import * as script from '../scripts/import.mjs';

describe('frontend and backend agree', () => {
  it('every surveyApi name the site uses exists', () => {
    const backend = readFileSync(resolve(__dirname, '../convex/survey.ts'), 'utf8');
    const exported = new Set([...backend.matchAll(/export const (\w+)\s*=/g)].map((m) => m[1]));
    const dir = resolve(__dirname, '../../src/survey');
    const refs: string[] = [];
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
      for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/surveyApi\.(\w+)/g)) {
        refs.push(m[1]);
        expect(exported.has(m[1]), `${f} uses missing survey.${m[1]}`).toBe(true);
      }
    }
    expect(refs.length).toBeGreaterThanOrEqual(5);
  });

  it('every portalApi name the console uses exists', () => {
    const backend = readFileSync(resolve(__dirname, '../convex/portal.ts'), 'utf8');
    const exported = new Set([...backend.matchAll(/export const (\w+)\s*=/g)].map((m) => m[1]));
    const dir = resolve(__dirname, '../../src/survey/admin');
    let n = 0;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
      for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/portalApi\.(\w+)/g)) {
        n++;
        expect(exported.has(m[1]), `${f} uses missing portal.${m[1]}`).toBe(true);
      }
    }
    expect(n).toBeGreaterThanOrEqual(6);
  });
});

describe('import script', () => {
  it('derives the same codes and phrase hashes as the backend', () => {
    expect(script.personalCode('test-key', '001', 'Steve')).toBe('001-XP2R-QM3A');
    expect(personalCode('test-key', '001', 'Steve')).toBe('001-XP2R-QM3A');
    expect(personalCode('test-key', 'alpha_2', 'Notch')).toBe('alpha_2-90H9-C9X0');
    expect(script.phraseHash('Bad  Wáter!')).toBe(phraseHash('bad water'));
  });

  it('reads a pack', () => {
    const pack = mkdtempSync(join(tmpdir(), 'pack-'));
    const dd = join(pack, 'overrides/config/openloader/packs/p/data/ns/survey/discrepancy');
    mkdirSync(dd, { recursive: true });
    writeFileSync(join(dd, '001.json'), JSON.stringify({ id: '001', season: 1, lat: 1, lon: 2, kind: 'sign', payload: { text: ['a'] }, code: 'FIXED' }));
    mkdirSync(join(pack, 'survey-web/archive'), { recursive: true });
    writeFileSync(join(pack, 'survey-web/web.json'), JSON.stringify({ season: 2, discrepancies: { '001': { title: 'One', released: true, signal_deg: 10 } }, transmissions: [{ at: '2026-12-10T00:00:00Z', text: 'hi' }, { find: '001', text: 'found' }] }));
    writeFileSync(join(pack, 'survey-web/archive/marrow-1.md'), '---\nserial: S-001\ntitle: Journal\nunlock: phrase bad water\nhidden: true\n---\n\nBody *here*.\n');
    mkdirSync(join(pack, 'survey-web/journal'), { recursive: true });
    writeFileSync(join(pack, 'survey-web/journal/01-eye.md'), '---\nserial: J-01\ntitle: The eye\nunlock: find 001\ndated: Entry 1\norder: 1\nfinders: 3\nnot_before: 2026-12-21\n---\n\nGo north.\n');
    const c = script.readPack(pack);
    expect(c.docs.find((d: { slug: string }) => d.slug === '01-eye')).toMatchObject({ kind: 'journal', hidden: false, dated: 'Entry 1', minFinders: 3, notBefore: Date.UTC(2026, 11, 21), unlock: { kind: 'find', sid: '001' } });
    expect(c.season).toBe(2);
    expect(c.discrepancies[0]).toMatchObject({ sid: '001', released: true, title: 'One', signalDeg: 10, staticCode: 'FIXED' });
    expect(c.docs[0]).toMatchObject({ slug: 'marrow-1', serial: 'S-001', hidden: true, body: 'Body *here*.', unlock: { kind: 'phrase', hash: phraseHash('bad water') } });
    expect(c.transmissions[0].at).toBe(Date.UTC(2026, 11, 10));
    expect(c.transmissions[1]).toEqual({ at: 0, text: 'found', sid: '001' });
    expect(() => script.parseDoc('---\nserial: x\ntitle: y\nunlock: count many\n---\n', 'bad.md')).toThrow(/unlock/);
  });
});
