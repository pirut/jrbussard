import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { surveyApi } from './api';
import { useTitle } from './useTitle';
import { date, ordinal } from './format';

export default function Home() {
  useTitle('');
  const s = useQuery(surveyApi.status, {});
  return (
    <>
      <section className="cs-hero">
        <p className="cs-eyebrow">Season {s ? s.season : '–'}</p>
        <h1>Discrepancy Research Program</h1>
        <p className="cs-lead">
          The Commission records locations where the terrain or structures on the ground differ from the reference
          survey. Each such location is a case. When a field participant reaches a case location, the survey issues a
          field code and enters the case in the public register under that participant's name.
        </p>
        <div className="cs-hero__actions">
          <Link className="cs-btn" to="/survey/cases">
            View the case register
          </Link>
          <Link className="cs-btn cs-btn--outline" to="/survey/journal">
            Read the field journal
          </Link>
        </div>
      </section>

      <dl className="cs-stats">
        <div>
          <dt>Cases logged</dt>
          <dd>{s ? s.logged : '–'}</dd>
        </div>
        <div>
          <dt>Cases on the public list</dt>
          <dd>{s ? s.released : '–'}</dd>
        </div>
        <div>
          <dt>Field participants</dt>
          <dd>{s ? s.agents : '–'}</dd>
        </div>
      </dl>

      <div className="cs-grid">
        <section className="cs-section" aria-labelledby="cs-notices">
          <h2 id="cs-notices">Notices</h2>
          {!s ? (
            <p className="cs-muted">Loading…</p>
          ) : s.transmissions.length === 0 ? (
            <p className="cs-muted">No notices have been issued.</p>
          ) : (
            <ul className="cs-notices">
              {s.transmissions.map((t) => (
                <li key={t.at}>
                  <time>{date(t.at)}</time>
                  <p>{t.text}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="cs-section" aria-labelledby="cs-recent">
          <h2 id="cs-recent">Recent Register Entries</h2>
          {!s ? (
            <p className="cs-muted">Loading…</p>
          ) : s.recent.length === 0 ? (
            <p className="cs-muted">No cases have been logged.</p>
          ) : (
            <div className="cs-tablewrap">
              <table className="cs-table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Case</th>
                    <th scope="col">Participant</th>
                    <th scope="col">Order</th>
                  </tr>
                </thead>
                <tbody>
                  {s.recent.map((r) => (
                    <tr key={`${r.sid}-${r.agent}`}>
                      <td className="cs-nowrap">{date(r.at)}</td>
                      <td>
                        <span className="cs-case">{r.sid}</span> {r.title}
                      </td>
                      <td>
                        <Link to={`/survey/participants/${encodeURIComponent(r.agent)}`}>{r.agent}</Link>
                      </td>
                      <td>{r.rank === 1 ? 'First' : ordinal(r.rank)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="cs-more">
            <Link to="/survey/cases">View the full case register</Link>
          </p>
        </section>
      </div>

      {s && s.board.length > 0 && (
        <section className="cs-section" aria-labelledby="cs-board">
          <h2 id="cs-board">Participants by Cases Logged</h2>
          <div className="cs-tablewrap">
            <table className="cs-table cs-table--narrow">
              <thead>
                <tr>
                  <th scope="col">Participant</th>
                  <th scope="col" className="cs-num">
                    Cases
                  </th>
                </tr>
              </thead>
              <tbody>
                {s.board.map((b) => (
                  <tr key={b.name}>
                    <td>
                      <Link to={`/survey/participants/${encodeURIComponent(b.name)}`}>{b.name}</Link>
                    </td>
                    <td className="cs-num">{b.finds}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
