import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from 'convex/react';
import { surveyApi, errorText } from './api';
import { AGENT_RE, loadAgent, saveAgent } from './agentName';
import { useTitle } from './useTitle';
import { ordinal } from './format';

function Outcome({ r, agent }) {
  if (r.result === 'filed') {
    return (
      <div className="sv-result sv-result--ok" role="status">
        <p className="sv-kicker">Entered in the ledger</p>
        <h2>
          {r.sid} · {r.title}
        </h2>
        <p>
          {r.rank === 1
            ? 'You are the first to stand there. Your name goes at the head of the entry.'
            : `You are the ${ordinal(r.rank)} surveyor to log it.`}
        </p>
        {r.opened.length > 0 && <Opened slugs={r.opened} />}
        <p>
          <Link to={`/survey/agent/${encodeURIComponent(agent)}`}>Your ledger</Link> ·{' '}
          <Link to="/survey/map">See it on the map</Link>
        </p>
      </div>
    );
  }
  if (r.result === 'already') {
    return (
      <div className="sv-result" role="status">
        <p>
          Already in the ledger: {r.sid} · {r.title}, logged {ordinal(r.rank)}.
        </p>
      </div>
    );
  }
  if (r.result === 'phrase') {
    return (
      <div className="sv-result sv-result--ok" role="status">
        <p className="sv-kicker">{r.first ? 'The archive answers' : 'The archive knows that word'}</p>
        <h2>
          File {r.serial}: {r.title}
        </h2>
        <p>
          {r.first ? 'You opened it for everyone. ' : 'Someone said it before you. '}
          <Link to={`/survey/archive/${r.slug}`}>Read it.</Link>
        </p>
      </div>
    );
  }
  return (
    <div className="sv-result sv-result--no" role="status">
      <p>The office has no record of that. Check the code, and that it was given to you under this name.</p>
    </div>
  );
}

function Opened({ slugs }) {
  return (
    <p className="sv-opened">
      Declassified by your entry:{' '}
      {slugs.map((s, i) => (
        <React.Fragment key={s}>
          {i > 0 && ', '}
          <Link to={`/survey/archive/${s}`}>{s}</Link>
        </React.Fragment>
      ))}
    </p>
  );
}

export default function FileCode() {
  useTitle('File a code');
  const [params] = useSearchParams();
  const fileCode = useMutation(surveyApi.file);
  const [agent, setAgent] = useState(() => params.get('agent') || loadAgent());
  const [code, setCode] = useState(() => params.get('code') || '');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const agentOk = AGENT_RE.test(agent.trim());

  async function submit(e) {
    e.preventDefault();
    if (!agentOk || !code.trim() || busy) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const r = await fileCode({ agent: agent.trim(), code: code.trim() });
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
    <section className="sv-card sv-file">
      <h1>File a code</h1>
      <p>
        Codes come from the survey in the game, when you stand at a discrepancy. Each code is made for one surveyor, so
        file it under the name you play as. The office also listens for certain words.
      </p>
      <form onSubmit={submit} className="sv-form">
        <label>
          <span>Your name in the game</span>
          <input
            value={agent}
            onChange={(e) => setAgent(e.target.value)}
            autoComplete="username"
            spellCheck={false}
            maxLength={16}
            aria-invalid={agent !== '' && !agentOk}
            placeholder="Steve"
          />
        </label>
        <label>
          <span>Code or word</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            autoCapitalize="characters"
            maxLength={200}
            placeholder="001-XXXX-XXXX"
            className="sv-codein"
          />
        </label>
        {agent !== '' && !agentOk && <p className="sv-warn">3 to 16 letters, digits or underscores, as in the game.</p>}
        <button className="sv-button" type="submit" disabled={!agentOk || !code.trim() || busy}>
          {busy ? 'Filing…' : 'File it'}
        </button>
      </form>
      {error && (
        <p className="sv-warn" role="alert">
          {error}
        </p>
      )}
      {result && <Outcome r={result} agent={agent.trim()} />}
    </section>
  );
}
