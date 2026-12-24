/* One picture, full screen: swipe or arrow keys, zoom, before and after, and
   comments beside it. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { boardApi, useBoard } from './api';
import { Open, Verdict, notesText } from './bits';
import { Comments } from './Comments';
import { Ago } from './time';

const MAX = 6;
const NONE = { scale: 1, x: 0, y: 0 };
const wide = () => window.matchMedia('(min-width: 900px)').matches;
const typing = (el) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

function Stage({ p, comparing, view, setView, onStep }) {
  const box = useRef(null);
  const pointers = useRef(new Map());
  const start = useRef(null);
  const lastTap = useRef(0);
  const [split, setSplit] = useState(50);
  const [slide, setSlide] = useState(0);

  /* Zoom about a point, and never lose the picture off the edge. */
  const zoom = useCallback(
    (scale, cx, cy, from) => {
      const r = box.current.getBoundingClientRect();
      setView((now) => {
        const v = from ?? now;
        const s = Math.min(MAX, Math.max(1, typeof scale === 'function' ? scale(v.scale) : scale));
        if (s === 1) return NONE;
        const px = (cx ?? r.left + r.width / 2) - r.left - r.width / 2;
        const py = (cy ?? r.top + r.height / 2) - r.top - r.height / 2;
        const k = s / v.scale;
        return hold({ scale: s, x: px - (px - v.x) * k, y: py - (py - v.y) * k }, r);
      });
    },
    [setView],
  );

  useEffect(() => {
    const el = box.current;
    const wheel = (e) => {
      e.preventDefault();
      zoom((s) => s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoom]);

  const splitTo = (x) => {
    const r = box.current.querySelector('.gb-stage__fit').getBoundingClientRect();
    setSplit(Math.min(100, Math.max(0, ((x - r.left) / r.width) * 100)));
  };
  const two = () => {
    const [a, b] = [...pointers.current.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  };
  const down = (e) => {
    if (e.target.closest('input')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setSlide(0);
    start.current = pointers.current.size === 2 ? { pinch: two(), view } : { x: e.clientX, y: e.clientY, view, moved: false };
    if (comparing && view.scale === 1 && pointers.current.size === 1) splitTo(e.clientX);
  };
  const move = (e) => {
    if (!pointers.current.has(e.pointerId) || !start.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = start.current;
    if (s.pinch && pointers.current.size === 2) {
      const now = two();
      zoom(s.view.scale * (now.d / s.pinch.d), now.cx, now.cy, { ...s.view, x: s.view.x + now.cx - s.pinch.cx, y: s.view.y + now.cy - s.pinch.cy });
      return;
    }
    if (s.pinch) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.hypot(dx, dy) > 8) s.moved = true;
    if (s.view.scale > 1) setView(hold({ ...s.view, x: s.view.x + dx, y: s.view.y + dy }, box.current.getBoundingClientRect()));
    else if (comparing) splitTo(e.clientX);
    else if (e.pointerType !== 'mouse' && Math.abs(dx) > Math.abs(dy)) setSlide(dx);
  };
  const up = (e) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const s = start.current;
    if (pointers.current.size > 0) {
      // One finger of a pinch stays down: do not let it jump or turn into a swipe.
      start.current = { pinch: true, view };
      return;
    }
    start.current = null;
    setSlide(0);
    if (!s || s.pinch) return;
    const dx = e.clientX - s.x;
    if (s.view.scale === 1 && !comparing && e.pointerType !== 'mouse' && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
      onStep(dx < 0 ? 1 : -1);
      return;
    }
    if (!s.moved && e.type === 'pointerup') {
      const quick = e.timeStamp - lastTap.current < 320;
      lastTap.current = quick ? 0 : e.timeStamp;
      if (quick && (!comparing || view.scale > 1)) zoom(view.scale > 1 ? 1 : 2.5, e.clientX, e.clientY);
    }
  };

  const img = (x, more) => <img src={x.url} alt={x.alt} width={x.width} height={x.height} draggable={false} {...more} />;
  return (
    <div className={`gb-stage${view.scale > 1 ? ' gb-stage--zoomed' : ''}`} ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div
        className="gb-stage__fit"
        style={{ '--ratio': p.width / p.height, transform: `translate(${view.x + slide}px, ${view.y}px) scale(${view.scale})`, transition: slide || view.scale > 1 ? 'none' : undefined }}
      >
        {img(p)}
        {comparing && (
          <>
            {img(p.compare, { className: 'gb-stage__before', style: { clipPath: `inset(0 ${100 - split}% 0 0)` } })}
            <span className="gb-stage__line" style={{ left: `${split}%` }} />
            <span className="gb-stage__tag gb-stage__tag--before" style={{ opacity: split > 14 ? 1 : 0 }}>Before</span>
            <span className="gb-stage__tag gb-stage__tag--after" style={{ opacity: split < 86 ? 1 : 0 }}>After</span>
            <input type="range" min="0" max="100" value={split} onChange={(e) => setSplit(Number(e.target.value))} aria-label="How much of the earlier picture shows" className="gb-stage__range" />
          </>
        )}
      </div>
    </div>
  );
}
function hold(v, r) {
  const mx = (r.width * (v.scale - 1)) / 2;
  const my = (r.height * (v.scale - 1)) / 2;
  return { scale: v.scale, x: Math.min(mx, Math.max(-mx, v.x)), y: Math.min(my, Math.max(-my, v.y)) };
}

export default function Lightbox({ id, wall, keys, onClose, onGo }) {
  const live = useBoard(boardApi.onePicture, { key: id });
  const p = live === undefined ? wall.find((x) => x.key === id) : live;
  const list = keys?.includes(id) ? keys : wall.map((x) => x.key);
  const at = list.indexOf(id);
  const [view, setView] = useState(NONE);
  const [compare, setCompare] = useState(true);
  const [panel, setPanel] = useState(wide);
  const step = useCallback(
    (d) => {
      const next = list[at + d];
      if (at >= 0 && next) onGo(next);
    },
    [list, at, onGo],
  );
  useEffect(() => setView(NONE), [id, compare]);

  /* The next and previous ones are ready before the swipe. */
  useEffect(() => {
    [at - 1, at + 1].forEach((i) => {
      const x = wall.find((y) => y.key === list[i]);
      if (x) new Image().src = x.url;
    });
  }, [at, list, wall]);

  const onKeyDown = (e) => {
    if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const zoomTo = (f) => setView((v) => (v.scale * f <= 1 ? NONE : { scale: Math.min(MAX, v.scale * f), x: v.x * f, y: v.y * f }));
    const act = { ArrowLeft: () => step(-1), ArrowRight: () => step(1), '+': () => zoomTo(1.5), '=': () => zoomTo(1.5), '-': () => zoomTo(1 / 1.5), 0: () => setView(NONE) }[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  };
  const comparing = !!p?.compare && compare;
  const zoomed = view.scale > 1;
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Content className={`gb gb-box${panel ? ' gb-box--panel' : ''}`} aria-describedby={undefined} onKeyDown={onKeyDown}>
          <Dialog.Title className="gb-sr">{p ? p.caption || p.alt || 'Picture' : 'Picture'}</Dialog.Title>
          <div className="gb-box__stage">
            {p && <Stage key={id} p={p} comparing={comparing} view={view} setView={setView} onStep={step} />}
            {live === null && <p className="gb-box__gone">This picture was taken down.</p>}
          </div>
          <div className="gb-box__bar">
            <button type="button" onClick={() => step(-1)} disabled={at <= 0} aria-label="Newer picture">
              ←
            </button>
            <button type="button" onClick={() => step(1)} disabled={at < 0 || at >= list.length - 1} aria-label="Older picture">
              →
            </button>
            <button type="button" onClick={() => setView(zoomed ? NONE : { scale: 2.5, x: 0, y: 0 })}>
              {zoomed ? 'Fit' : 'Zoom'}
            </button>
            {p?.compare && (
              <button type="button" aria-pressed={compare} onClick={() => setCompare(!compare)}>
                {compare ? 'Only this one' : 'Before and after'}
              </button>
            )}
            <button type="button" aria-expanded={panel} onClick={() => setPanel(!panel)} className="gb-box__talk">
              {panel ? 'Picture only' : p?.comments ? notesText(p.comments) : 'Comment'}
            </button>
            <Dialog.Close>Close</Dialog.Close>
          </div>
          {p && panel && (
            <aside className="gb-box__panel">
              {p.caption && <p className="gb-box__caption">{p.caption}</p>}
              <p className="gb-pic__facts">
                <Verdict value={p.verdict} />
                {p.part && (
                  <Open kind="part" id={p.part.key}>
                    {p.part.title}
                  </Open>
                )}
                <Ago at={p.at} />
              </p>
              <Comments kind="picture" id={id} label="Say what you see" />
            </aside>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
