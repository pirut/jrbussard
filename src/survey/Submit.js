import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from 'convex/react';
import { surveyApi, errorText } from './api';
import { AGENT_RE, loadAgent, saveAgent } from './agentName';
import { useTitle } from './useTitle';
import Breadcrumb from './Breadcrumb';
import { ordinal } from './format';

function Result({ r, agent }) {
  if (r.result === 'filed') {
    return (
      <div className="cs-alert cs-alert--success" role="status">
        <h2>Case {r.sid} entered in the register</h2>
        <p>
          {r.title}.{' '}
          {r.rank === 1
            ? 'You are the first participant to log this case.'
            : `You are the ${ordinal(r.rank)} participant to log this case.`}
        </p>
        {r.opened.length > 0 && (
          <p>
            This submission released{' '}
            {r.opened.map((s, i) => (
              <React.Fragment key={s}>
                {i > 0 && ', '}
                <Link to={`/survey/records/${s}`}>a record</Link>
              </React.Fragment>
            ))}
            .
          </p>
        )}
        <p>
          <Link to={`/survey/participants/${encodeURIComponent(agent)}`}>View your entries</Link>
        </p>
      </div>
    );
  }
  if (r.result === 'already') {
    return (
      <div className="cs-alert cs-alert--info" role="status">
        <h2>Already in the register</h2>
        <p>
          Case {r.sid} was logged under this name. You were the {ordinal(r.rank)} participant to log it.
        </p>
      </div>
    );
  }
  if (r.result === 'phrase') {
    return (
      <div className="cs-alert cs-alert--success" role="status">
        <h2>Record {r.serial} {r.first ? 'released' : 'already released'}</h2>
        <p>
          <Link to={`/survey/records/${r.slug}`}>{r.title}</Link>
        </p>
      </div>
    );
  }
  return (
    <div className="cs-alert cs-alert--error" role="status">
      <h2>No match</h2>
      <p>Check the code, and check that you entered the player name it was issued to.</p>
    </div>
  );
}

export default function Submit() {
  useTitle('Submit a Field Code');
  const [params] = useSearchParams();
  const submit = useMutation(surveyApi.file);
  const [agent, setAgent] = useState(() => params.get('agent') || loadAgent());
  const [code, setCode] = useState(() => params.get('code') || '');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const agentOk = AGENT_RE.test(agent.trim());

  async function onSubmit(e) {
    e.preventDefault();
    if (!agentOk || !code.trim() || busy) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const r = await submit({ agent: agent.trim(), code: code.trim() });
      saveAgent(agent.trim());
      setResult(r);
      if (r.result !== 'unknown') setCode('');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="cs-page">
      <Breadcrumb trail={[['Submit a Field Code']]} />
      <h1>Submit a Field Code</h1>
      <p className="cs-lead">
        Field codes are issued in the game when you reach a case location. Each code is issued to one player name, so
        enter the name exactly as it appears in the game. Release phrases go in the same field.
      </p>
      <form onSubmit={onSubmit} className="cs-form" noValidate>
        <div className="cs-field">
          <label htmlFor="cs-agent">Player name</label>
          <span className="cs-hint">3 to 16 letters, numbers or underscores</span>
          <input
            id="cs-agent"
            value={agent}
            onChange={(e) => setAgent(e.target.value)}
            autoComplete="username"
            spellCheck={false}
            maxLength={16}
            aria-invalid={agent !== '' && !agentOk}
          />
        </div>
        <div className="cs-field">
          <label htmlFor="cs-code">Field code or release phrase</label>
          <span className="cs-hint">Example: 001-AB12-CD34</span>
          <input
            id="cs-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            autoCapitalize="characters"
            maxLength={200}
            className="cs-mono"
          />
        </div>
        <button className="cs-btn" type="submit" disabled={!agentOk || !code.trim() || busy}>
          {busy ? 'Submitting…' : 'Submit'}
        </button>
      </form>
      {error && (
        <div className="cs-alert cs-alert--error" role="alert">
          <p>{error}</p>
        </div>
      )}
      {result && <Result r={result} agent={agent.trim()} />}
    </section>
  );
}
