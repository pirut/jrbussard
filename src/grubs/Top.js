/* "Right now", and what waits for JR. */
import React, { useState } from 'react';
import { boardApi, errorText, store, useBoardAction } from './api';
import { Markdown, Open, notesText } from './bits';
import { Composer } from './Comments';
import { Ago } from './time';

export function Question({ q, big }) {
  const answer = useBoardAction(boardApi.answer);
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState('');
  const [changing, setChanging] = useState(false);
  const [own, setOwn] = useState(() => !q.options.length || store.get(`draft:answer:${q.key}`) !== null);
  const say = (text) => answer({ key: q.key, answer: text });
  const pick = async (text) => {
    setPicked(text);
    setError('');
    try {
      await say(text);
      setChanging(false);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setPicked(null);
    }
  };
  const Title = big ? 'h2' : 'h3';
  const open = q.status === 'open' || changing;
  return (
    <div className="gb-question">
      <Title>{q.title}</Title>
      <Markdown>{q.body}</Markdown>
      {!open && (
        <p className="gb-question__said">
          <b>{q.answeredBy === 'lead' ? 'Settled:' : 'You said:'}</b> {q.answer}{' '}
          <button type="button" className="gb-text" onClick={() => setChanging(true)}>
            Change
          </button>
        </p>
      )}
      {open && (
        <>
          {q.options.length > 0 && (
            <ul className="gb-options">
              {q.options.map((o) => (
                <li key={o}>
                  <button type="button" disabled={picked !== null} aria-busy={picked === o} onClick={() => pick(o)}>
                    {o}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p role="alert" className="gb-error">
            {error}
          </p>
          {own ? (
            <Composer
              draft={`answer:${q.key}`}
              label="Your answer"
              button="Answer"
              autoFocus={q.options.length > 0 && store.get(`draft:answer:${q.key}`) === null}
              onSend={say}
              onCancel={changing || q.options.length ? () => (q.options.length ? setOwn(false) : setChanging(false)) : undefined}
            />
          ) : (
            <button type="button" className="gb-text" onClick={() => setOwn(true)}>
              Answer in my own words
            </button>
          )}
        </>
      )}
      {!big && q.comments > 0 && (
        <p className="gb-small">
          <Open kind="question" id={q.key}>
            {notesText(q.comments)}
          </Open>
        </p>
      )}
    </div>
  );
}

export default function Top({ top, children }) {
  const { now, waiting, answered, changedAt } = top;
  const n = now?.agentsRunning;
  return (
    <div className={`gb-top${waiting.length ? ' gb-top--waiting' : ''}`}>
      <div className="gb-now">
        <h1>{now ? now.headline : 'Nothing is up yet.'}</h1>
        {now?.body && <Markdown>{now.body}</Markdown>}
        {!now && <p>The first line, pictures and parts show here the moment they are posted.</p>}
        <p className="gb-now__facts">
          {n !== undefined && <span>{n === 0 ? 'Nobody is working right now' : n === 1 ? '1 agent is working' : `${n} agents are working`}</span>}
          {changedAt > 0 && (
            <span>
              Last change <Ago at={changedAt} />
            </span>
          )}
        </p>
        {answered.length > 0 && (
          <ul className="gb-answered">
            {answered.map((q) => (
              <li key={q.key}>
                <Open kind="question" id={q.key}>
                  {q.title}
                </Open>{' '}
                You said: {q.answer}
              </li>
            ))}
          </ul>
        )}
      </div>
      {waiting.length > 0 && (
        <section className="gb-waiting" aria-label="Waiting for you">
          <h2 className="gb-waiting__title">{waiting.length === 1 ? 'One question for you' : `${waiting.length} questions for you`}</h2>
          {waiting.map((q) => (
            <Question key={q.key} q={q} />
          ))}
        </section>
      )}
      {children}
    </div>
  );
}
