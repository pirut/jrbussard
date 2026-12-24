import React, { useState } from 'react';
import { boardApi, useBoard } from './api';
import { Markdown, Open, notesText } from './bits';
import { clock, dayName, useNow } from './time';

const SHOW = [
  ['all', 'Everything'],
  ['update', 'Updates'],
  ['picture', 'Pictures'],
  ['decision', 'Decisions'],
  ['note', 'Notes'],
  ['commit', 'Commits'],
];
const KIND = { decision: 'Decided', note: 'Note' };

/* Commits next to each other become one entry. */
export function bundle(items) {
  const out = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (it.type === 'commit' && last?.type === 'commits') last.commits.push(it);
    else if (it.type === 'commit') out.push({ type: 'commits', at: it.at, id: it.hash, commits: [it] });
    else out.push({ ...it, id: it.key });
  }
  return out;
}

const Commit = ({ c }) => (
  <li>
    <span>{c.message}</span> <code>{c.branch}</code>
  </li>
);

function Commits({ commits }) {
  if (commits.length < 3)
    return (
      <ul className="gb-commits">
        {commits.map((c) => (
          <Commit key={c.hash} c={c} />
        ))}
      </ul>
    );
  const branches = [...new Set(commits.map((c) => c.branch))];
  return (
    <details className="gb-commits">
      <summary>
        {commits.length} commits <span>on {branches.length > 3 ? `${branches.length} branches` : branches.join(', ')}</span>
      </summary>
      <ul>
        {commits.map((c) => (
          <Commit key={c.hash} c={c} />
        ))}
      </ul>
    </details>
  );
}

export function PostBody({ p, link = true }) {
  const keys = p.pictures.map((x) => x.key);
  return (
    <>
      {p.title && (
        <h4>
          {KIND[p.kind] && <span className="gb-kind">{KIND[p.kind]}</span>}
          {link ? (
            <Open kind="post" id={p.key}>
              {p.title}
            </Open>
          ) : (
            p.title
          )}
        </h4>
      )}
      <Markdown>{p.body}</Markdown>
      {p.pictures.length > 0 && (
        <div className="gb-strip">
          {p.pictures.map((x) => (
            <Open key={x.key} kind="picture" id={x.key} keys={keys} aria-label={`Open picture: ${x.caption || x.alt || x.key}`}>
              <img src={x.url} alt={x.alt} width={x.width} height={x.height} loading="lazy" decoding="async" />
            </Open>
          ))}
        </div>
      )}
      {link && (p.part || p.comments > 0) && (
        <p className="gb-small">
          {p.part && (
            <Open kind="part" id={p.part.key}>
              {p.part.title}
            </Open>
          )}
          {p.comments > 0 && <span>{notesText(p.comments)}</span>}
        </p>
      )}
    </>
  );
}

export function Timeline({ items }) {
  const now = useNow(60_000);
  const days = [];
  for (const it of bundle(items)) {
    const name = dayName(it.at, now);
    if (days[days.length - 1]?.name !== name) days.push({ name, list: [] });
    days[days.length - 1].list.push(it);
  }
  return days.map((d) => (
    <section key={d.name} className="gb-day" aria-label={d.name}>
      <h3>{d.name}</h3>
      <ol>
        {d.list.map((it) => (
          <li key={it.id} className={`gb-entry gb-entry--${it.type === 'commits' ? 'commits' : it.kind}`}>
            <time dateTime={new Date(it.at).toISOString()}>{clock(it.at)}</time>
            <div>{it.type === 'commits' ? <Commits commits={it.commits} /> : <PostBody p={it} />}</div>
          </li>
        ))}
      </ol>
    </section>
  ));
}

export default function Feed() {
  const [show, setShow] = useState('all');
  const [limit, setLimit] = useState(20);
  const feed = useBoard(boardApi.feed, { show, limit });
  return (
    <section id="feed" className="gb-section gb-feed" aria-labelledby="gb-feed">
      <h2 id="gb-feed">What happened</h2>
      <div className="gb-filter" role="group" aria-label="Show">
        {SHOW.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={show === k}
            onClick={() => {
              setShow(k);
              setLimit(20);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {feed && feed.items.length === 0 && <p className="gb-none">Nothing here yet.</p>}
      {feed && <Timeline items={feed.items} />}
      {feed?.more && (
        <button type="button" className="gb-more" onClick={() => setLimit((n) => n + 30)}>
          Show older entries
        </button>
      )}
    </section>
  );
}
