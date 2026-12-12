import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { surveyApi } from './api';
import { useTitle } from './useTitle';
import { date, ordinal } from './format';

// Only show a download once there is a public release of the full pack.
const packUrl = process.env.REACT_APP_SURVEY_PACK_URL;

export default function Home() {
  useTitle('');
  const s = useQuery(surveyApi.status, {});
  return (
    <>
      <section className="cs-hero cs-briefing">
        <div>
          <p className="cs-eyebrow">Field instructions{s && ` · Season ${s.season}`}</p>
          <h1>Begin with Case 001</h1>
          <p className="cs-lead">
            The Commission made a full-scale copy of the Earth. At Place 001, the copy and the ground disagree.
            We need a second reading.
          </p>
          <div className="cs-hero__actions">
            <Link className="cs-btn" to="/survey/cases">View the case register</Link>
            <Link className="cs-btn cs-btn--outline" to="/survey/journal">Read the field journal</Link>
          </div>
        </div>
        <aside className="cs-dispatch" aria-label="Extract from File 001">
          <p className="cs-eyebrow">File 001 &nbsp; / &nbsp; Reel 8</p>
          <blockquote>“The operator has since been reassigned and his desk is in order.”</blockquote>
          <a href="https://www.youtube.com/shorts/ERTn5e7fn_Y">Watch the operator’s report</a>
        </aside>
      </section>

      <section className="cs-instructions" aria-labelledby="cs-how">
        <h2 id="cs-how">How to take a reading</h2>
        <ol>
          <li>
            <strong>Check the map</strong>
            Look for the rings inside the shaded area. A dot means someone has already logged the case.
          </li>
          <li>
            <strong>Visit the site in the game</strong>
            Create an Earth world in <em>The Survey</em> modpack.
            The pack logs your visit automatically under your public player name.
          </li>
          <li>
            <strong>Compare both accounts</strong>
            Read the books you find in the game alongside the field journal here. Each new page opens for everyone,
            in order, as cases are logged.
          </li>
        </ol>
        {packUrl && <p><a className="cs-btn" href={packUrl}>Get The Survey modpack</a></p>}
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

      <details className="cs-entries">
        <summary>Notices and recent entries <span>May reveal case details</span></summary>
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
