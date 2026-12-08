import React, { useState } from 'react';
import { useMutation } from 'convex/react';
import { surveyApi, errorText } from './api';
import { useTitle } from './useTitle';
import Breadcrumb from './Breadcrumb';

/* The public contact form. Messages are read and answered from the operator
   console; nothing is emailed automatically. */
export default function Contact() {
  useTitle('Contact the Commission');
  const send = useMutation(surveyApi.contact);
  const [f, setF] = useState({ name: '', email: '', player: '', subject: '', body: '', trap: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ref, setRef] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = f.subject.trim().length >= 3 && f.body.trim().length >= 10;

  async function onSubmit(e) {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await send({
        subject: f.subject,
        body: f.body,
        ...(f.name.trim() ? { name: f.name } : {}),
        ...(f.email.trim() ? { email: f.email } : {}),
        ...(f.player.trim() ? { player: f.player } : {}),
        ...(f.trap ? { trap: f.trap } : {}),
      });
      setRef(r.ref);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (ref) {
    return (
      <section className="cs-page">
        <Breadcrumb trail={[['Contact']]} />
        <h1>Contact the Commission</h1>
        <div className="cs-alert cs-alert--success" role="status">
          <h2>Message received</h2>
          <p>
            Your reference number is <span className="cs-mono">{ref}</span>. The Office of Records reviews correspondence
            in the order received. If you gave an email address, any reply will come from the Commission.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="cs-page">
      <Breadcrumb trail={[['Contact']]} />
      <h1>Contact the Commission</h1>
      <p className="cs-lead">
        Questions about the Discrepancy Research Program, its records or a case may be sent to the Office of Records.
        Field codes do not need to be sent: the survey logs them when a case is reached.
      </p>
      <form onSubmit={onSubmit} className="cs-form" noValidate>
        <div className="cs-field">
          <label htmlFor="cs-subject">Subject</label>
          <input id="cs-subject" value={f.subject} onChange={set('subject')} maxLength={150} />
        </div>
        <div className="cs-field">
          <label htmlFor="cs-body">Message</label>
          <span className="cs-hint">Up to 5,000 characters</span>
          <textarea id="cs-body" rows={8} value={f.body} onChange={set('body')} maxLength={5000} />
        </div>
        <div className="cs-field">
          <label htmlFor="cs-name">Name (optional)</label>
          <input id="cs-name" value={f.name} onChange={set('name')} maxLength={100} autoComplete="name" />
        </div>
        <div className="cs-field">
          <label htmlFor="cs-email">Email (optional)</label>
          <span className="cs-hint">Only needed if you would like a reply</span>
          <input id="cs-email" type="email" value={f.email} onChange={set('email')} maxLength={200} autoComplete="email" />
        </div>
        <div className="cs-field">
          <label htmlFor="cs-player">Player name (optional)</label>
          <input id="cs-player" value={f.player} onChange={set('player')} maxLength={16} spellCheck={false} />
        </div>
        <div className="cs-trap" aria-hidden="true">
          <label htmlFor="cs-website">Website</label>
          <input id="cs-website" tabIndex={-1} autoComplete="off" value={f.trap} onChange={set('trap')} />
        </div>
        <button className="cs-btn" type="submit" disabled={!ok || busy}>
          {busy ? 'Sending…' : 'Send message'}
        </button>
      </form>
      {error && (
        <div className="cs-alert cs-alert--error" role="alert">
          <p>{error}</p>
        </div>
      )}
      <p className="cs-muted cs-small">
        Messages are kept by the Commission and are not published. Do not send passwords or other private information.
      </p>
    </section>
  );
}
