import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation } from 'convex/react';
import { surveyApi, errorText } from './api';
import { AGENT_RE, loadAgent, saveAgent } from './agentName';
import { useTitle } from './useTitle';

/* A field report. Bug Courier in the game opens this page with the title and
   body filled in (?title=…&body=…&source=bugcourier). Reports go to the
   operator only; nothing here is shown to other visitors. */
export default function Report() {
  useTitle('Report');
  const [params] = useSearchParams();
  const send = useMutation(surveyApi.report);
  const [title, setTitle] = useState(() => params.get('title') || '');
  const [body, setBody] = useState(() => params.get('body') || '');
  const [agent, setAgent] = useState(() => params.get('agent') || loadAgent());
  const [contact, setContact] = useState('');
  const [website, setWebsite] = useState('');
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  const fromGame = params.get('source') === 'bugcourier';
  const agentOk = agent.trim() === '' || AGENT_RE.test(agent.trim());

  async function submit(e) {
    e.preventDefault();
    if (state === 'busy' || !agentOk || (!title.trim() && !body.trim())) return;
    setState('busy');
    setError('');
    try {
      await send({
        title,
        body,
        agent: agent.trim() || undefined,
        contact: contact.trim() || undefined,
        source: fromGame ? 'bugcourier' : 'web',
        website: website || undefined,
      });
      if (agent.trim()) saveAgent(agent.trim());
      setState('sent');
    } catch (err) {
      setError(errorText(err));
      setState('idle');
    }
  }

  if (state === 'sent') {
    return (
      <section className="sv-card">
        <h1>Received.</h1>
        <p>Your report is on the operator's desk. Thank you for writing it down.</p>
      </section>
    );
  }

  return (
    <section className="sv-card">
      <h1>Field report</h1>
      <p>
        Something wrong with the survey, the pack, or this office? Say what you saw, where, and what you expected. Only
        the operator reads these.
      </p>
      {fromGame && <p className="sv-kicker">Filled in from the game. Read it over before you send it.</p>}
      <form onSubmit={submit} className="sv-form">
        <label>
          <span>What happened</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required={!body} />
        </label>
        <label>
          <span>Details</span>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} maxLength={20000} />
        </label>
        <label>
          <span>Your name in the game (optional)</span>
          <input
            value={agent}
            onChange={(e) => setAgent(e.target.value)}
            maxLength={16}
            spellCheck={false}
            aria-invalid={!agentOk}
          />
        </label>
        <label>
          <span>How to reach you, if you want an answer (optional)</span>
          <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} />
        </label>
        <label className="sv-honey" aria-hidden="true">
          <span>Website</span>
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
        {!agentOk && <p className="sv-warn">3 to 16 letters, digits or underscores, as in the game.</p>}
        <button className="sv-button" type="submit" disabled={state === 'busy' || !agentOk || (!title.trim() && !body.trim())}>
          {state === 'busy' ? 'Sending…' : 'Send report'}
        </button>
      </form>
      {error && (
        <p className="sv-warn" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
