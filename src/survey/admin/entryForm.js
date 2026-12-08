/* Helpers between the editor's text fields and the Survey mod's point format
   (mc-mods mods/survey/README.md). The server checks every entry again
   (survey-backend/convex/entryFormat.ts); these only make typing easier. */

/* "minecraft:sandstone, minecraft:sand*3" <-> ["minecraft:sandstone", {"block": "minecraft:sand", "weight": 3}].
   Commas inside [...] belong to a block state. */
export function blockToText(block) {
  if (block === undefined || block === null) return '';
  if (typeof block === 'string') return block;
  if (!Array.isArray(block)) return '';
  return block
    .map((b) => (typeof b === 'string' ? b : b.weight && b.weight !== 1 ? `${b.block}*${b.weight}` : b.block))
    .join(', ');
}

export function textToBlock(text) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of text) {
    if (ch === '[') depth++;
    if (ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  const items = parts
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = /^(.*?)\s*\*\s*(\d+)$/.exec(p);
      if (m) return { block: m[1], weight: Number(m[2]) };
      return p;
    });
  if (items.length === 0) return undefined;
  if (items.length === 1 && typeof items[0] === 'string') return items[0];
  return items;
}

/* Book pages are separated by a line holding only "---". */
export const PAGE_BREAK = '\n---\n';
export function pagesToText(pages) {
  return (pages || []).join(PAGE_BREAK);
}
export function textToPages(text) {
  return text.split(/\n-{3,}\n/).map((p) => p.replace(/\s+$/, ''));
}

export function vecText(v) {
  return Array.isArray(v) ? v.join(', ') : '';
}
export function textVec(t) {
  if (!t || !t.trim()) return undefined;
  const parts = t.split(/[\s,]+/).filter(Boolean).map(Number);
  return parts.length === 3 && parts.every((n) => Number.isFinite(n)) ? parts : t;
}

export const SHAPES = [
  ['box', 'Box'],
  ['cylinder', 'Cylinder'],
  ['ring', 'Ring'],
  ['sphere', 'Sphere'],
  ['dome', 'Dome'],
  ['cone', 'Cone'],
];

export function newStep(type) {
  switch (type) {
    case 'lectern':
      return { lectern: [0, 1, 0], facing: 'north', book: { title: '', author: '', pages: [''] } };
    case 'shelf':
      return { shelf: [0, 1, 0], facing: 'north', books: [{ title: '', author: '', pages: [''] }] };
    default:
      return { shape: 'box', size: [5, 3, 5], offset: [-2, 0, -2], block: 'minecraft:stone' };
  }
}

export function stepType(step) {
  if (step.lectern !== undefined) return 'lectern';
  if (step.shelf !== undefined) return 'shelf';
  return 'shape';
}

export function blankEntry() {
  return {
    meta: { title: '', signalDeg: 0, notes: '' },
    entry: { id: '', season: 1, lat: undefined, lon: undefined, kind: 'sign', payload: { text: ['', '', '', ''] }, find_radius: 6 },
  };
}

/* What the editor sends: drops empty optional fields so the stored entry stays tidy. */
export function cleanForSave(entry) {
  const e = { ...entry };
  for (const k of Object.keys(e)) if (e[k] === undefined || e[k] === '' || e[k] === null) delete e[k];
  if (e.kind === 'sign' && e.payload && Array.isArray(e.payload.text)) {
    const lines = [...e.payload.text];
    while (lines.length > 1 && !lines[lines.length - 1]) lines.pop();
    e.payload = { text: lines };
  }
  return e;
}

export function lockedStatus(row) {
  if (!row) return 'Draft';
  if (row.origin === 'pack') return row.released ? 'Pack · listed' : 'Pack';
  return row.released ? 'Released' : 'Draft';
}
