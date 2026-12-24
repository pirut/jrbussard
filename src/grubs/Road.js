import React from 'react';
import { Open, notesText } from './bits';

const WORD = { done: 'Done', now: 'We are here', ahead: 'Ahead' };

export default function Road({ milestones }) {
  if (!milestones.length) return null;
  return (
    <section id="road" className="gb-section" aria-labelledby="gb-road">
      <h2 id="gb-road">The long road</h2>
      <ol className="gb-road">
        {milestones.map((m) => (
          <li key={m.key} className={`gb-road__stop gb-road__stop--${m.status}`} aria-current={m.status === 'now' ? 'step' : undefined}>
            <Open kind="milestone" id={m.key}>
              <span className={m.status === 'now' ? 'gb-road__here' : 'gb-sr'}>{WORD[m.status]}</span>
              <span className="gb-road__title">{m.title}</span>
            </Open>
            {m.summary && <p>{m.summary}</p>}
            {m.comments > 0 && <p className="gb-small">{notesText(m.comments)}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
