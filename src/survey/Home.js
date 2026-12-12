import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { surveyApi } from './api';
import { useTitle } from './useTitle';
import { date, ordinal } from './format';

// Only show a download once there is a public release of the full pack.
const packUrl = process.env.REACT_APP_SURVEY_PACK_URL;

export default function Home() {
  useTitle('Field assignments');
  const navigate = useNavigate();
  const s = useQuery(surveyApi.status, {});

  function lookUp(event) {
    event.preventDefault();
    const name = event.currentTarget.elements.namedItem('participant').value.trim();
    navigate(`/survey/participants/${encodeURIComponent(name)}`);
  }

  return (
    <>
      <div className="cs-office">
        <section aria-labelledby="cs-assignment">
          <p className="cs-eyebrow">Initial assignment</p>
          <h1 id="cs-assignment">Case 001</h1>
          <p className="cs-lead">
            Walk the area marked in the register. If you hear anything, note the time and where you were standing.
          </p>
          <p>Compare your observations with the <Link to="/survey/journal">field journal</Link> on your return.</p>
          <Link className="cs-btn" to="/survey/cases">View the case register</Link>
        </section>

        <section className="cs-lookup" aria-labelledby="cs-lookup-title">
          <h2 id="cs-lookup-title">Participant records</h2>
          <p>Find the visits filed under a participant’s name.</p>
          <form onSubmit={lookUp}>
            <label htmlFor="cs-participant">Player name</label>
            <div className="cs-lookup-row">
              <input id="cs-participant" name="participant" required pattern="[A-Za-z0-9_]{3,16}"
                title="Use 3 to 16 letters, numbers or underscores." maxLength={16}
                autoComplete="off" autoCapitalize="none" spellCheck={false} />
              <button className="cs-btn cs-btn--outline" type="submit">Look up</button>
            </div>
          </form>
        </section>
      </div>

      <section className="cs-equipment" aria-labelledby="cs-equipment-title">
        <h2 id="cs-equipment-title">Field equipment</h2>
        <div>
          <p>
            {packUrl ? <a href={packUrl}>Download The Survey modpack</a> : <>Use <em>The Survey</em> modpack</>}{' '}
            and create an Earth world. Use <strong>Customize</strong> to choose your starting point.
          </p>
          <p className="cs-muted">Visits are logged automatically. Your player name and recorded cases are public.</p>
        </div>
      </section>

      <details className="cs-entries cs-office-log">
        <summary>Notices and recent entries</summary>
        <div className="cs-grid">
          <section className="cs-section" aria-labelledby="cs-notices">
            <h2 id="cs-notices">Notices</h2>
            {!s ? (
              <p className="cs-muted">Loading…</p>
            ) : s.transmissions.length === 0 ? (
              <p className="cs-muted">No notices have been issued.</p>
            ) : (
              <ul className="cs-notices">
                {s.transmissions.map((t, i) => (
                  <li key={`${t.at}-${i}`}>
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
      </details>

      {s && s.board.length > 0 && (
        <details className="cs-entries cs-office-log">
          <summary>Participant totals <span>{s.agents} registered</span></summary>
          <section className="cs-section" aria-labelledby="cs-board">
            <h2 id="cs-board">Cases by participant</h2>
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
        </details>
      )}
    </>
  );
}
