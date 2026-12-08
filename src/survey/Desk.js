import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { surveyApi } from './api';
import { useTitle } from './useTitle';
import { ordinal, when } from './format';

/* Types the newest transmission out, a character at a time. */
function Teletype({ text }) {
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [n, setN] = useState(reduce ? text.length : 0);
  useEffect(() => {
    if (reduce) return undefined;
    setN(0);
    const id = setInterval(() => setN((x) => (x >= text.length ? x : x + 1)), 28);
    return () => clearInterval(id);
  }, [text, reduce]);
  return (
    <p className="sv-teletype" aria-label={text}>
      <span aria-hidden="true">{text.slice(0, n)}</span>
      <span className="sv-caret" aria-hidden="true" />
    </p>
  );
}

export default function Desk() {
  useTitle('');
  const s = useQuery(surveyApi.status, {});
  if (s === undefined) return <p className="sv-dim">Opening the ledger…</p>;
  const [latest, ...older] = s.transmissions;
  return (
    <div className="sv-desk">
      <section className="sv-card sv-intro">
        <p className="sv-kicker">Season {s.season}</p>
        <h1>The record and the ground do not agree.</h1>
        <p>
          The Commission's charge is to walk the whole of the Earth and set down what is there. Out in the world are
          places where what stands there is not what the old figures say. We call them discrepancies.
        </p>
        <p>
          Stand at one and the survey gives you a code. File it here under your name, and what you found goes into the
          ledger for everyone. Some files in the archive will not open until enough of the Earth has been walked.
        </p>
        <div className="sv-tally" role="group" aria-label="Totals">
          <div>
            <strong>{s.logged}</strong>
            <span>discrepancies logged</span>
          </div>
          <div>
            <strong>{s.agents}</strong>
            <span>surveyors in the field</span>
          </div>
          <div>
            <strong>{s.released}</strong>
            <span>on the open list</span>
          </div>
        </div>
        <p className="sv-actions">
          <Link className="sv-button" to="/survey/file">
            File a code
          </Link>
          <Link to="/survey/archive">Read the archive</Link>
        </p>
      </section>

      <section className="sv-card sv-tx" aria-labelledby="sv-tx-h">
        <h2 id="sv-tx-h">Transmissions</h2>
        {latest ? (
          <>
            <p className="sv-stamp">{when(latest.at)}</p>
            <Teletype text={latest.text} />
            {older.length > 0 && (
              <ol className="sv-txlog">
                {older.map((t) => (
                  <li key={t.at}>
                    <span className="sv-stamp">{when(t.at)}</span> {t.text}
                  </li>
                ))}
              </ol>
            )}
          </>
        ) : (
          <p className="sv-dim">Static. Nothing on the line yet.</p>
        )}
      </section>

      <section className="sv-card" aria-labelledby="sv-recent-h">
        <h2 id="sv-recent-h">Latest entries in the ledger</h2>
        {s.recent.length === 0 ? (
          <p className="sv-dim">The ledger is empty. Someone has to be first.</p>
        ) : (
          <ol className="sv-ledger">
            {s.recent.map((r) => (
              <li key={`${r.sid}-${r.agent}`}>
                <span className="sv-stamp">{when(r.at)}</span>
                <Link to={`/survey/agent/${encodeURIComponent(r.agent)}`}>{r.agent}</Link>
                <span>
                  logged <b>{r.sid}</b> {r.title && <em>{r.title}</em>}
                </span>
                <span className="sv-dim">{r.rank === 1 ? 'first to stand there' : ordinal(r.rank)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {s.board.length > 0 && (
        <section className="sv-card" aria-labelledby="sv-board-h">
          <h2 id="sv-board-h">Most ground covered</h2>
          <ol className="sv-board">
            {s.board.map((b) => (
              <li key={b.name}>
                <Link to={`/survey/agent/${encodeURIComponent(b.name)}`}>{b.name}</Link>
                <span>{b.finds}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
