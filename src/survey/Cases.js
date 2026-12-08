import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { surveyApi } from './api';
import { useTitle } from './useTitle';
import Breadcrumb from './Breadcrumb';
import { LAND, LAND_COLS, LAND_ROWS } from './landmask';
import { date, latLon } from './format';

/* Equirectangular, 360 x 180 units: x = lon + 180, y = 90 - lat. */
const CW = 360 / LAND_COLS;
const CH = 180 / LAND_ROWS;

function landPath(ch) {
  let d = '';
  const s = ch === '#' ? 1.5 : 1.0;
  for (let r = 0; r < LAND_ROWS; r++) {
    const row = LAND[r];
    for (let c = 0; c < LAND_COLS; c++) {
      if (row[c] !== ch) continue;
      const x = (c + 0.5) * CW - s / 2;
      const y = (r + 0.5) * CH - s / 2;
      d += `M${x.toFixed(2)} ${y.toFixed(2)}h${s}v${s}h-${s}z`;
    }
  }
  return d;
}

export default function Cases() {
  useTitle('Case Register');
  const m = useQuery(surveyApi.map, {});
  const [pick, setPick] = useState(null);
  const land = useMemo(() => [landPath('#'), landPath('+')], []);
  const chosen = m && pick ? m.found.find((f) => f.sid === pick) : null;

  return (
    <section className="cs-page">
      <Breadcrumb trail={[['Case Register']]} />
      <h1>Case Register</h1>
      <p className="cs-lead">
        A case appears on the map once a participant has submitted its field code. Shaded squares mark cases on the
        public list that no one has logged yet; each square contains one case location.
      </p>
      <figure className="cs-map">
        <svg viewBox="0 0 360 180" role="img" aria-label="Map of logged cases">
          <rect width="360" height="180" className="cs-map__sea" />
          {[-60, -30, 0, 30, 60].map((lat) => (
            <line key={`la${lat}`} x1="0" x2="360" y1={90 - lat} y2={90 - lat} className="cs-map__grid" />
          ))}
          {[-120, -60, 0, 60, 120].map((lon) => (
            <line key={`lo${lon}`} y1="0" y2="180" x1={lon + 180} x2={lon + 180} className="cs-map__grid" />
          ))}
          <path d={land[1]} className="cs-map__coast" />
          <path d={land[0]} className="cs-map__land" />
          {m &&
            m.signals.map((s, i) => (
              <rect
                key={`s${i}`}
                x={s.lon0 + 180}
                y={90 - (s.lat0 + s.size)}
                width={s.size}
                height={s.size}
                className="cs-map__signal"
              />
            ))}
          {m &&
            m.found.map((f) => (
              <g
                key={f.sid}
                transform={`translate(${f.lon + 180} ${90 - f.lat})`}
                className={`cs-map__pt${pick === f.sid ? ' is-picked' : ''}`}
                tabIndex={0}
                role="button"
                aria-label={`Case ${f.sid}, ${f.title}`}
                onClick={() => setPick(f.sid)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPick(f.sid);
                  }
                }}
              >
                <circle r="2.6" />
              </g>
            ))}
        </svg>
        <figcaption>
          <span className="cs-key cs-key--pt" /> Logged case <span className="cs-key cs-key--sig" /> Unlogged case,
          approximate area
        </figcaption>
      </figure>

      {chosen && (
        <div className="cs-alert cs-alert--info" role="status">
          <h2>
            Case {chosen.sid}: {chosen.title}
          </h2>
          <p>
            {latLon(chosen.lat, chosen.lon)}. Season {chosen.season}. Logged by {chosen.finds} participant
            {chosen.finds === 1 ? '' : 's'}
            {chosen.firstBy && (
              <>
                ; first logged by{' '}
                <Link to={`/survey/participants/${encodeURIComponent(chosen.firstBy)}`}>{chosen.firstBy}</Link> on{' '}
                {date(chosen.firstAt)}
              </>
            )}
            .
          </p>
        </div>
      )}

      {m === undefined ? (
        <p className="cs-muted">Loading…</p>
      ) : (
        <>
          <p className="cs-muted">
            {m.found.length} case{m.found.length === 1 ? '' : 's'} logged. {m.unseen} not yet logged.
          </p>
          {m.found.length > 0 && (
            <div className="cs-tablewrap">
              <table className="cs-table">
                <thead>
                  <tr>
                    <th scope="col">Case</th>
                    <th scope="col">Title</th>
                    <th scope="col">Location</th>
                    <th scope="col">First logged by</th>
                    <th scope="col">Date</th>
                    <th scope="col" className="cs-num">
                      Logs
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {m.found.map((f) => (
                    <tr key={f.sid} className={pick === f.sid ? 'is-picked' : undefined}>
                      <td className="cs-mono">{f.sid}</td>
                      <td>
                        <button type="button" className="cs-linkbtn" onClick={() => setPick(f.sid)}>
                          {f.title}
                        </button>
                      </td>
                      <td className="cs-nowrap">{latLon(f.lat, f.lon)}</td>
                      <td>
                        {f.firstBy && (
                          <Link to={`/survey/participants/${encodeURIComponent(f.firstBy)}`}>{f.firstBy}</Link>
                        )}
                      </td>
                      <td className="cs-nowrap">{date(f.firstAt)}</td>
                      <td className="cs-num">{f.finds}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
