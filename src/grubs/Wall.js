/* The newest pictures, hung in rows that fill the wall without cropping. */
import React, { useEffect, useRef, useState } from 'react';
import { Open, Verdict, notesText } from './bits';
import { Ago } from './time';

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    const read = () => setWidth(el.clientWidth);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width];
}

/* Fill each row to the full width at about `target` high. A last row that
   cannot fill stays at the target height instead of blowing up. */
export function rows(pictures, width, target, gap) {
  const out = [];
  let row = [];
  let sum = 0;
  for (const p of pictures) {
    const ratio = Math.min(Math.max(p.width / p.height, 0.5), 3.2);
    row.push({ p, ratio });
    sum += ratio;
    if (sum * target + gap * (row.length - 1) >= width) {
      out.push({ height: (width - gap * (row.length - 1)) / sum, row });
      row = [];
      sum = 0;
    }
  }
  if (row.length) out.push({ height: Math.min(target * 1.15, (width - gap * (row.length - 1)) / sum), row });
  return out;
}

export function Picture({ p, keys, style, eager, sizes }) {
  return (
    <figure className={`gb-pic gb-pic--${p.verdict ?? 'none'}`} style={style}>
      <Open kind="picture" id={p.key} keys={keys} className="gb-pic__open" aria-label={`Open picture: ${p.caption || p.alt || p.key}`}>
        <img src={p.url} alt={p.alt} width={p.width} height={p.height} loading={eager ? 'eager' : 'lazy'} decoding="async" sizes={sizes} />
      </Open>
      <figcaption>
        {p.caption && <span className="gb-pic__caption">{p.caption}</span>}
        <span className="gb-pic__facts">
          <Verdict value={p.verdict} />
          {p.part && (
            <Open kind="part" id={p.part.key}>
              {p.part.title}
            </Open>
          )}
          <Ago at={p.at} />
          {p.compare && <span>Before and after</span>}
          {p.comments > 0 && <span>{notesText(p.comments)}</span>}
        </span>
      </figcaption>
    </figure>
  );
}

/* The newest one, large, at the top of the page. */
export function First({ items }) {
  const first = items[0];
  return (
    <div id="pictures" className={`gb-first${first && first.width < first.height ? ' gb-first--tall' : ''}`}>
      {first ? <Picture p={first} keys={items.map((p) => p.key)} eager /> : <p className="gb-none">No pictures yet.</p>}
    </div>
  );
}

export default function Wall({ data, onMore }) {
  const [ref, width] = useWidth();
  const phone = width < 640;
  const rest = data.items.slice(1);
  const keys = data.items.map((p) => p.key);
  const gap = 28;
  return (
    <section className="gb-wall" aria-label="Newest pictures" ref={ref}>
      {width > 0 &&
        (phone
          ? rest.map((p) => <Picture key={p.key} p={p} keys={keys} />)
          : rows(rest, width, width > 1100 ? 330 : 250, gap).map(({ height, row }) => (
              <div className="gb-wall__row" key={row[0].p.key} style={{ gap }}>
                {row.map(({ p, ratio }) => (
                  <Picture key={p.key} p={p} keys={keys} style={{ width: height * ratio, '--h': `${height}px` }} />
                ))}
              </div>
            )))}
      {data.more && (
        <button type="button" className="gb-more" onClick={onMore}>
          Show older pictures
        </button>
      )}
    </section>
  );
}
