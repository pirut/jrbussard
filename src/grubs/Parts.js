import React from 'react';
import { Open, STATUS, Stitches, notesText } from './bits';
import { Ago } from './time';

const FULL = ['blocked', 'working', 'review', 'planned'];
const SHORT = ['joined', 'dropped'];

function Card({ p }) {
  return (
    <li>
      <Open kind="part" id={p.key} className="gb-card">
        {p.picture && <img src={p.picture.url} alt="" loading="lazy" decoding="async" />}
        <span className="gb-card__text">
          <span className="gb-card__title">{p.title}</span>
          {p.summary && <span className="gb-card__summary">{p.summary}</span>}
          {p.progress !== undefined && p.status !== 'planned' && (
            <span className="gb-card__progress">
              <Stitches value={p.progress} label={`${Math.round(p.progress)} percent`} />
              <span aria-hidden="true">{Math.round(p.progress)}%</span>
            </span>
          )}
          <span className="gb-card__facts">
            {(p.who || p.where) && <span>{[p.who, p.where].filter(Boolean).join(', ')}</span>}
            <Ago at={p.updatedAt} />
            {p.comments > 0 && <span>{notesText(p.comments)}</span>}
          </span>
        </span>
      </Open>
    </li>
  );
}

export default function Parts({ parts }) {
  const of = (s) => parts.filter((p) => p.status === s);
  return (
    <section id="board" className="gb-section" aria-labelledby="gb-board">
      <h2 id="gb-board">The board</h2>
      {parts.length === 0 && <p className="gb-none">No parts yet.</p>}
      <div className="gb-groups">
        {FULL.filter((s) => of(s).length).map((s) => (
          <section key={s} className={`gb-group gb-group--${s}`} aria-label={STATUS[s]} style={{ '--n': of(s).length }}>
            <h3>
              {STATUS[s]} <span>{of(s).length}</span>
            </h3>
            <ul className="gb-cards">
              {of(s).map((p) => (
                <Card key={p.key} p={p} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {SHORT.filter((s) => of(s).length).map((s) => (
        <section key={s} className={`gb-group gb-group--${s}`} aria-label={STATUS[s]}>
          <h3>
            {STATUS[s]} <span>{of(s).length}</span>
          </h3>
          <ul className="gb-index">
            {of(s).map((p) => (
              <li key={p.key}>
                <Open kind="part" id={p.key}>
                  {p.title}
                </Open>
                {p.comments > 0 && <span> {notesText(p.comments)}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
