import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { surveyApi } from './api';
import { useTitle } from './useTitle';
import { LAND, LAND_COLS, LAND_ROWS } from './landmask';
import { latLon, when } from './format';

/* Equirectangular, 360 x 180 units: x = lon + 180, y = 90 - lat. */
const CW = 360 / LAND_COLS;
const CH = 180 / LAND_ROWS;

function landPath(ch) {
  let d = '';
  const s = ch === '#' ? 1.1 : 0.7;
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

export default function SurveyMap() {
  useTitle('Map');
  const m = useQuery(surveyApi.map, {});
  const [pick, setPick] = useState(null);
  const land = useMemo(() => [landPath('#'), landPath('+')], []);
  const chosen = m && pick ? m.found.find((f) => f.sid === pick) : null;

  return (
    <section className="sv-card sv-mapcard">
      <h1>Map</h1>
      <p>
        Every discrepancy someone has stood at. The faint squares are on the open list but nobody has found them yet;
        each holds one somewhere inside it.
      </p>
      <div className="sv-map">
        <svg viewBox="0 0 360 180" role="img" aria-label="World map of logged discrepancies">
          <rect width="360" height="180" className="sv-map__sea" />
          {[-60, -30, 0, 30, 60].map((lat) => (
            <line key={`la${lat}`} x1="0" x2="360" y1={90 - lat} y2={90 - lat} className="sv-map__grid" />
          ))}
          {[-120, -60, 0, 60, 120].map((lon) => (
            <line key={`lo${lon}`} y1="0" y2="180" x1={lon + 180} x2={lon + 180} className="sv-map__grid" />
          ))}
          <path d={land[1]} className="sv-map__coast" />
          <path d={land[0]} className="sv-map__land" />
          {m &&
            m.signals.map((s, i) => (
              <rect
                key={`s${i}`}
                x={s.lon0 + 180}
                y={90 - (s.lat0 + s.size)}
                width={s.size}
                height={s.size}
                className="sv-map__signal"
              />
            ))}
          {m &&
            m.found.map((f) => (
              <g
                key={f.sid}
                transform={`translate(${f.lon + 180} ${90 - f.lat})`}
                className={`sv-map__pt${pick === f.sid ? ' is-picked' : ''}`}
                tabIndex={0}
                role="button"
                aria-label={`${f.sid}, ${f.title}`}
                onClick={() => setPick(f.sid)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPick(f.sid);
                  }
                }}
              >
                <circle r="3.2" className="sv-map__ring" />
                <circle r="1.3" />
              </g>
            ))}
        </svg>
      </div>
      {m === undefined && <p className="sv-dim">Unrolling the sheet…</p>}
      {m && (
        <p className="sv-dim">
          {m.found.length} logged · {m.unseen} not yet stood at
        </p>
      )}
      {chosen && (
        <div className="sv-result" role="status">
          <p className="sv-kicker">
            {chosen.sid} · season {chosen.season}
          </p>
          <h2>{chosen.title}</h2>
          <p className="sv-mono">{latLon(chosen.lat, chosen.lon)}</p>
          <p>
            Logged by {chosen.finds} surveyor{chosen.finds === 1 ? '' : 's'}.
            {chosen.firstBy && (
              <>
                {' '}
                First: <Link to={`/survey/agent/${encodeURIComponent(chosen.firstBy)}`}>{chosen.firstBy}</Link>,{' '}
                {when(chosen.firstAt)}.
              </>
            )}
          </p>
        </div>
      )}
      {m && m.found.length > 0 && (
        <ul className="sv-files">
          {m.found.map((f) => (
            <li key={f.sid}>
              <span className="sv-serial">{f.sid}</span>
              <button type="button" className="sv-linkish" onClick={() => setPick(f.sid)}>
                {f.title}
              </button>
              <span className="sv-dim sv-files__note">{latLon(f.lat, f.lon)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
