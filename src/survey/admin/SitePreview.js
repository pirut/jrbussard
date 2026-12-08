/* A rough plan (from above) and section (from the side, looking north) of a
   site's steps, so the operator can see sizes and overlaps before release.
   Offsets are blocks from the point's base; y = 0 is the ground there.
   Shapes follow the mod's README: a box's offset is its lowest corner, every
   other shape's is the centre of its bottom. Decay and mixes are not drawn. */
import React from 'react';
import { stepType } from './entryForm';

const KNOWN = {
  sand: '#dbc58a', sandstone: '#d8c48b', smooth_sandstone: '#dccb94', cut_sandstone: '#d4c08a', chiseled_sandstone: '#c9b47c',
  red_sand: '#b85f2a', stone: '#8a8a8a', cobblestone: '#7b7b7b', deepslate: '#4d4d52', bookshelf: '#7a5a33',
  oak_planks: '#a7834e', spruce_planks: '#6b4f2f', dark_oak_planks: '#43301b', glass: '#bfe3ef', water: '#3f76e4',
  gravel: '#857f7c', terracotta: '#985f45', quartz_block: '#ece6df', calcite: '#dcdedb', tuff: '#6b6b5f', air: '#ffffff',
};
function colorOf(block) {
  const first = Array.isArray(block) ? (typeof block[0] === 'string' ? block[0] : block[0] && block[0].block) : block;
  if (typeof first !== 'string') return '#999';
  const name = first.replace(/\[.*$/, '').split(':').pop();
  if (KNOWN[name]) return KNOWN[name];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 35% 55%)`;
}

function num(v, d = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : d;
}
function off(s) {
  return Array.isArray(s.offset) && s.offset.length === 3 ? s.offset.map((n) => num(n)) : [0, 0, 0];
}

/* Bounds in blocks: [minX, maxX, minY, maxY, minZ, maxZ]. */
function bounds(s) {
  const [x, y, z] = off(s);
  if (s.shape === 'box') {
    const [a, b, c] = Array.isArray(s.size) ? s.size.map((n) => num(n, 1)) : [1, 1, 1];
    return [x, x + a, y, y + b, z, z + c];
  }
  const r = num(s.radius, 1);
  let y0 = y;
  let y1 = y + 1;
  if (s.shape === 'cylinder' || s.shape === 'ring') y1 = y + num(s.height, 1);
  if (s.shape === 'cone') {
    const h = num(s.height, 1);
    y0 = Math.min(y, y + h);
    y1 = Math.max(y, y + h);
  }
  if (s.shape === 'sphere') y1 = y + 2 * r;
  if (s.shape === 'dome') y1 = y + r;
  return [x - r, x + r, y0, y1, z - r, z + r];
}

function pointOf(step) {
  const p = step.lectern || step.shelf;
  return Array.isArray(p) ? p.map((n) => num(n)) : [0, 0, 0];
}

export default function SitePreview({ steps = [], findOffset, findRadius }) {
  const shapes = steps.filter((s) => stepType(s) === 'shape');
  const marks = steps.filter((s) => stepType(s) !== 'shape');
  if (steps.length === 0) return <p className="op-hint">Add a step to see the site.</p>;
  let b = [-8, 8, -4, 8, -8, 8];
  for (const s of shapes) {
    const q = bounds(s);
    b = [Math.min(b[0], q[0]), Math.max(b[1], q[1]), Math.min(b[2], q[2]), Math.max(b[3], q[3]), Math.min(b[4], q[4]), Math.max(b[5], q[5])];
  }
  for (const m of marks) {
    const [x, y, z] = pointOf(m);
    b = [Math.min(b[0], x - 2), Math.max(b[1], x + 3), Math.min(b[2], y - 2), Math.max(b[3], y + 3), Math.min(b[4], z - 2), Math.max(b[5], z + 3)];
  }
  const pad = 3;
  return (
    <div className="op-preview">
      <View title="Plan (from above, north up)" h={[b[0] - pad, b[1] + pad]} v={[b[4] - pad, b[5] + pad]} axes={['x (east)', 'z (south)']} flipV={false}>
        {(sx, sy, k) => (
          <>
            {shapes.map((s, i) => {
              const [x, , z] = off(s);
              const fill = s.mode === 'carve' ? 'none' : colorOf(s.block);
              const stroke = s.mode === 'carve' ? '#d54309' : '#1b1b1b';
              const dash = s.mode === 'carve' ? '4 3' : s.mode === 'replace_solid' ? '1 3' : null;
              if (s.shape === 'box') {
                const [a, , c] = Array.isArray(s.size) ? s.size.map((n) => num(n, 1)) : [1, 1, 1];
                return <rect key={i} x={sx(x)} y={sy(z)} width={a * k} height={c * k} fill={fill} fillOpacity={0.55} stroke={stroke} strokeDasharray={dash} />;
              }
              const r = num(s.radius, 1);
              return (
                <g key={i}>
                  <circle cx={sx(x)} cy={sy(z)} r={r * k} fill={fill} fillOpacity={0.55} stroke={stroke} strokeDasharray={dash} />
                  {s.inner ? <circle cx={sx(x)} cy={sy(z)} r={num(s.inner) * k} fill="#fff" fillOpacity={0.8} stroke={stroke} strokeDasharray="2 2" /> : null}
                </g>
              );
            })}
            {marks.map((m, i) => {
              const [x, , z] = pointOf(m);
              return <rect key={`m${i}`} x={sx(x)} y={sy(z)} width={k} height={k} fill={m.lectern ? '#c9a227' : '#7a5a33'} stroke="#000" />;
            })}
            <Find sx={sx} sy={sy} k={k} at={findOffset} r={findRadius} plan />
          </>
        )}
      </View>
      <View title="Section (from the south)" h={[b[0] - pad, b[1] + pad]} v={[b[2] - pad, b[3] + pad]} axes={['x (east)', 'y (up)']} flipV>
        {(sx, sy, k) => (
          <>
            <line x1={sx(b[0] - pad)} x2={sx(b[1] + pad)} y1={sy(0)} y2={sy(0)} stroke="#8a6d3b" strokeWidth={2} />
            <text x={sx(b[0] - pad) + 4} y={sy(0) - 4} className="op-preview__label">ground</text>
            {shapes.map((s, i) => {
              const [x, y] = off(s);
              const fill = s.mode === 'carve' ? 'none' : colorOf(s.block);
              const stroke = s.mode === 'carve' ? '#d54309' : '#1b1b1b';
              const dash = s.mode === 'carve' ? '4 3' : s.mode === 'replace_solid' ? '1 3' : null;
              const common = { fill, fillOpacity: 0.55, stroke, strokeDasharray: dash };
              const r = num(s.radius, 1);
              if (s.shape === 'box') {
                const [a, h] = Array.isArray(s.size) ? s.size.map((n) => num(n, 1)) : [1, 1];
                return <rect key={i} x={sx(x)} y={sy(y + h)} width={a * k} height={h * k} {...common} />;
              }
              if (s.shape === 'cylinder' || s.shape === 'ring') {
                const h = num(s.height, 1);
                return (
                  <g key={i}>
                    <rect x={sx(x - r)} y={sy(y + h)} width={2 * r * k} height={h * k} {...common} />
                    {s.inner ? <rect x={sx(x - num(s.inner))} y={sy(y + h)} width={2 * num(s.inner) * k} height={h * k} fill="#fff" fillOpacity={0.8} stroke={stroke} strokeDasharray="2 2" /> : null}
                  </g>
                );
              }
              if (s.shape === 'sphere') return <circle key={i} cx={sx(x)} cy={sy(y + r)} r={r * k} {...common} />;
              if (s.shape === 'dome') {
                const d = `M ${sx(x - r)} ${sy(y)} A ${r * k} ${r * k} 0 0 1 ${sx(x + r)} ${sy(y)} Z`;
                return <path key={i} d={d} {...common} />;
              }
              if (s.shape === 'cone') {
                const h = num(s.height, 1);
                return <polygon key={i} points={`${sx(x - r)},${sy(y)} ${sx(x + r)},${sy(y)} ${sx(x)},${sy(y + h)}`} {...common} />;
              }
              return null;
            })}
            {marks.map((m, i) => {
              const [x, y] = pointOf(m);
              return <rect key={`m${i}`} x={sx(x)} y={sy(y + 1)} width={k} height={k} fill={m.lectern ? '#c9a227' : '#7a5a33'} stroke="#000" />;
            })}
            <Find sx={sx} sy={sy} k={k} at={findOffset} r={findRadius} />
          </>
        )}
      </View>
      <p className="op-hint">
        Filled shapes are tinted by their first block; red dashes carve. Gold is a lectern, brown a shelf, the dotted circle is
        where a player logs it.
      </p>
    </div>
  );
}

function Find({ sx, sy, k, at, r, plan }) {
  const [x, y, z] = Array.isArray(at) ? at.map((n) => num(n)) : [0, 0, 0];
  const rad = num(r, 6);
  return <circle cx={sx(x + 0.5)} cy={plan ? sy(z + 0.5) : sy(y + 0.5)} r={rad * k} fill="none" stroke="#005ea2" strokeDasharray="2 4" />;
}

function View({ title, h, v, axes, flipV, children }) {
  const W = 320;
  const span = Math.max(h[1] - h[0], v[1] - v[0]);
  const k = W / span;
  const H = Math.max(120, Math.min(320, (v[1] - v[0]) * k));
  const kk = Math.min(k, H / (v[1] - v[0]));
  const sx = (x) => (x - h[0]) * kk;
  const sy = flipV ? (y) => H - (y - v[0]) * kk : (z) => (z - v[0]) * kk;
  return (
    <figure className="op-preview__view">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title}>
        <rect width={W} height={H} fill="#f7f7f5" />
        <line x1={sx(0)} x2={sx(0)} y1={0} y2={H} stroke="#dfe1e2" />
        {!flipV ? <line y1={sy(0)} y2={sy(0)} x1={0} x2={W} stroke="#dfe1e2" /> : null}
        {children(sx, sy, kk)}
        <circle cx={sx(0.5)} cy={flipV ? sy(0.5) : sy(0.5)} r={3} fill="#d54309" />
      </svg>
      <div className="op-preview__axes">
        {axes[0]} · {axes[1]} · 1 block = {kk.toFixed(kk < 1 ? 2 : 1)} px · span {Math.round(span)} blocks
      </div>
    </figure>
  );
}
