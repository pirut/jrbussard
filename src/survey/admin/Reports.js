/* Field reports sent from the game (Bug Courier's post: tracker). */
import React, { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { portalApi, errorText } from '../api';
import { dateTime, latLon } from '../format';

export default function Reports() {
  const [status, setStatus] = useState('new');
  const [open, setOpen] = useState(null);
  const rows = useQuery(portalApi.reports, { status });
  return (
    <>
      <div className="op-editor__head">
        <div>
          <h1>Field reports</h1>
          <p className="op-meta">Sent from the game. Newest first, 100 at a time.</p>
        </div>
      </div>
      <div className="op-tabs" role="tablist">
        {[['new', 'New'], ['read', 'Read'], ['closed', 'Closed']].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={status === k} onClick={() => { setStatus(k); setOpen(null); }}>{l}</button>
        ))}
      </div>
      {rows === undefined ? <p className="op-muted">Loading…</p> : null}
      {rows && rows.length === 0 ? <p className="op-muted">No {status} reports.</p> : null}
      {rows && rows.length ? (
        <table className="op-table">
          <thead>
            <tr><th>Ref</th><th>Received</th><th>Type</th><th>Summary</th><th>From</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <React.Fragment key={r._id}>
                <tr>
                  <td><button type="button" className="op-linkbtn" onClick={() => setOpen(open === r._id ? null : r._id)}>{r.ref}</button></td>
                  <td>{dateTime(r.at)}</td>
                  <td>{r.type}</td>
                  <td>{r.summary}</td>
                  <td>{r.player || <span className="op-muted">anonymous</span>}{r.mod ? <span className="op-muted"> · {r.mod.name || r.mod.id} {r.mod.version}</span> : null}</td>
                </tr>
                {open === r._id ? (
                  <tr><td colSpan={5}><ReportDetail id={r._id} /></td></tr>
                ) : null}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      ) : null}
    </>
  );
}

function ReportDetail({ id }) {
  const r = useQuery(portalApi.report, { id });
  const setStatus = useMutation(portalApi.setReportStatus);
  const [error, setError] = useState(null);
  if (r === undefined) return <p className="op-muted">Loading…</p>;
  if (!r) return <p className="op-muted">Gone.</p>;
  const move = async (status) => {
    try {
      await setStatus({ id, status });
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <div className="op-report">
      {error ? <div className="op-alert op-alert--err">{error}</div> : null}
      <dl className="op-dl">
        {r.case ? <><dt>Case</dt><dd>{r.case}</dd></> : null}
        {typeof r.lat === 'number' ? <><dt>Place</dt><dd>{latLon(r.lat, r.lon)}</dd></> : null}
        {r.contact ? <><dt>Contact</dt><dd>{r.contact}</dd></> : null}
        <dt>Source</dt><dd>{r.source}</dd>
        {r.labels && r.labels.length ? <><dt>Labels</dt><dd>{r.labels.join(', ')}</dd></> : null}
        {r.environment ? <><dt>Environment</dt><dd>{Object.entries(r.environment).map(([k, v]) => `${k}: ${v}`).join(' · ')}</dd></> : null}
      </dl>
      <pre className="op-pre">{r.details}</pre>
      {(r.attachments || []).map((a) => (
        <details key={a.name} className="op-attach">
          <summary>{a.name} ({Math.round(a.text.length / 1000)} KB)</summary>
          <pre className="op-pre">{a.text}</pre>
        </details>
      ))}
      <div className="op-actions op-actions--left">
        {r.status !== 'read' ? <button type="button" className="op-btn op-btn--quiet" onClick={() => move('read')}>Mark read</button> : null}
        {r.status !== 'closed' ? <button type="button" className="op-btn op-btn--quiet" onClick={() => move('closed')}>Close</button> : null}
        {r.status !== 'new' ? <button type="button" className="op-btn op-btn--quiet" onClick={() => move('new')}>Back to new</button> : null}
      </div>
    </div>
  );
}
