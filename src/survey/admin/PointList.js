/* Every point on one map and in one table. */
import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import WorldMap, { MAP_COLORS } from './WorldMap';
import { lockedStatus } from './entryForm';
import { date as fmtDate } from '../format';

export default function PointList({ rows }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const shown = useMemo(
    () =>
      rows.filter((r) =>
        filter === 'all' ? true : filter === 'draft' ? r.origin === 'portal' && !r.released : filter === 'live' ? r.released : r.origin === 'pack',
      ),
    [rows, filter],
  );
  const released = rows.filter((r) => r.released).length;
  return (
    <>
      <div className="op-editor__head">
        <div>
          <h1>Points</h1>
          <p className="op-meta">
            {rows.length} points · {released} in the public list · {rows.filter((r) => r.finds > 0).length} logged by players
          </p>
        </div>
        <div className="op-actions">
          <Link className="op-btn" to="/survey/admin/new">New point</Link>
        </div>
      </div>
      <WorldMap points={rows} onSelect={(sid) => navigate(`/survey/admin/points/${encodeURIComponent(sid)}`)} height={380} />
      <p className="op-legend">
        <span><i style={{ background: MAP_COLORS.released }} /> Released</span>
        <span><i style={{ background: MAP_COLORS.draft }} /> Draft</span>
        <span><i style={{ background: MAP_COLORS.pack }} /> From the pack</span>
      </p>
      <div className="op-tabs" role="tablist">
        {[['all', 'All'], ['draft', 'Drafts'], ['live', 'In the list'], ['pack', 'Pack']].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      <table className="op-table">
        <thead>
          <tr>
            <th>Id</th>
            <th>Title</th>
            <th>Kind</th>
            <th>Where</th>
            <th>Status</th>
            <th className="op-num">Logged</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.key}>
              <td><Link to={`/survey/admin/points/${encodeURIComponent(r.sid)}`}>{r.sid}</Link></td>
              <td>{r.title}</td>
              <td>{r.entry && r.entry.kind}{r.entry && r.entry.kind === 'site' && r.entry.payload ? ` · ${r.entry.payload.steps.length} steps` : ''}</td>
              <td>{r.anchor ? <>inside {r.anchor}</> : `${r.lat.toFixed(3)}, ${r.lon.toFixed(3)}`}</td>
              <td><span className={`op-tag op-tag--${r.origin === 'pack' ? 'pack' : r.released ? 'live' : 'draft'}`}>{lockedStatus(r)}</span></td>
              <td className="op-num">{r.finds}</td>
              <td>{fmtDate(r.updatedAt)}</td>
            </tr>
          ))}
          {shown.length === 0 ? (
            <tr><td colSpan={7} className="op-muted">Nothing here.</td></tr>
          ) : null}
        </tbody>
      </table>
    </>
  );
}
