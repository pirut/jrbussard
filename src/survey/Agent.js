import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { surveyApi } from './api';
import { useTitle } from './useTitle';
import { ordinal, when } from './format';

export default function Agent() {
  const { name } = useParams();
  const a = useQuery(surveyApi.agent, { name });
  useTitle(a ? a.name : 'Surveyor');
  if (a === undefined) return <p className="sv-dim">Finding the page…</p>;
  if (a === null) {
    return (
      <section className="sv-card">
        <h1>{name}</h1>
        <p>No entries under this name yet.</p>
      </section>
    );
  }
  return (
    <section className="sv-card">
      <p className="sv-kicker">Surveyor · in the field since {when(a.since).slice(0, 10)}</p>
      <h1>{a.name}</h1>
      <ol className="sv-ledger">
        {a.finds
          .slice()
          .sort((x, y) => x.at - y.at)
          .map((f) => (
            <li key={f.sid}>
              <span className="sv-stamp">{when(f.at)}</span>
              <b>{f.sid}</b>
              <em>{f.title}</em>
              <span className="sv-dim">{f.rank === 1 ? 'first' : ordinal(f.rank)}</span>
            </li>
          ))}
      </ol>
      <p>
        <Link to="/survey/map">Map</Link>
      </p>
    </section>
  );
}
