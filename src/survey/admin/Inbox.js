/* Contact form messages, with a place to keep an answer (written by hand or
   drafted with AI and pasted in). Nothing is sent from here yet. */
import React, { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { portalApi, errorText } from '../api';
import { dateTime } from '../format';

export default function Inbox() {
  const [status, setStatus] = useState('new');
  const [open, setOpen] = useState(null);
  const rows = useQuery(portalApi.inquiries, { status });
  return (
    <>
      <div className="op-editor__head">
        <div>
          <h1>Correspondence</h1>
          <p className="op-meta">Messages from the contact form. Newest first, 100 at a time.</p>
        </div>
      </div>
      <div className="op-tabs" role="tablist">
        {[['new', 'New'], ['read', 'Read'], ['answered', 'Answered'], ['closed', 'Closed']].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={status === k} onClick={() => { setStatus(k); setOpen(null); }}>{l}</button>
        ))}
      </div>
      {rows === undefined ? <p className="op-muted">Loading…</p> : null}
      {rows && rows.length === 0 ? <p className="op-muted">No {status} messages.</p> : null}
      {rows && rows.length ? (
        <table className="op-table">
          <thead>
            <tr><th>Ref</th><th>Received</th><th>Subject</th><th>From</th></tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <React.Fragment key={m._id}>
                <tr>
                  <td><button type="button" className="op-linkbtn" onClick={() => setOpen(open === m._id ? null : m._id)}>{m.ref}</button></td>
                  <td>{dateTime(m.at)}</td>
                  <td>{m.subject}</td>
                  <td>
                    {m.name || m.player || <span className="op-muted">anonymous</span>}
                    {m.email ? <span className="op-muted"> · {m.email}</span> : null}
                  </td>
                </tr>
                {open === m._id ? (
                  <tr><td colSpan={4}><Message m={m} /></td></tr>
                ) : null}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      ) : null}
    </>
  );
}

function Message({ m }) {
  const update = useMutation(portalApi.updateInquiry);
  const [reply, setReply] = useState(m.reply || '');
  const [note, setNote] = useState(m.note || '');
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const save = async (status) => {
    setError(null);
    setSaved(false);
    try {
      await update({ id: m._id, reply, note, ...(status ? { status } : {}) });
      setSaved(true);
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <div className="op-report">
      {error ? <div className="op-alert op-alert--err">{error}</div> : null}
      <dl className="op-dl">
        {m.name ? <><dt>Name</dt><dd>{m.name}</dd></> : null}
        {m.email ? <><dt>Email</dt><dd><a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject} [${m.ref}]`)}`}>{m.email}</a></dd></> : null}
        {m.player ? <><dt>Player</dt><dd>{m.player}</dd></> : null}
        {m.repliedAt ? <><dt>Answer saved</dt><dd>{dateTime(m.repliedAt)}</dd></> : null}
      </dl>
      <pre className="op-pre">{m.body}</pre>
      <label className="op-field op-field--wide">
        <span className="op-field__label">Answer</span>
        <textarea rows={6} value={reply} onChange={(e) => setReply(e.target.value)} />
        <span className="op-field__hint">Kept with the message. Send it yourself (the email link above opens a reply) until automatic replies are added.</span>
      </label>
      <label className="op-field op-field--wide">
        <span className="op-field__label">Private note</span>
        <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="op-actions op-actions--left">
        <button type="button" className="op-btn" onClick={() => save(reply.trim() ? 'answered' : 'read')}>Save{reply.trim() ? ' as answered' : ''}</button>
        {m.status !== 'closed' ? <button type="button" className="op-btn op-btn--quiet" onClick={() => save('closed')}>Close</button> : null}
        {m.status !== 'new' ? <button type="button" className="op-btn op-btn--quiet" onClick={() => save('new')}>Back to new</button> : null}
        {saved ? <span className="op-muted" role="status">Saved.</span> : null}
      </div>
    </div>
  );
}
