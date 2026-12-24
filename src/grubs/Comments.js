import React, { useEffect, useId, useRef, useState } from 'react';
import { boardApi, errorText, store, useBoard, useBoardAction } from './api';
import { Stitches } from './bits';
import { Ago } from './time';

const STATE = { new: ['Sent', 0], seen: ['Seen', 1], doing: ['Working on it', 2], done: ['Done', 3] };
const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/* A text box whose words survive a reload, a lost connection and a closed
   sheet. `draft` names where they are kept. */
export function Composer({ draft, label, placeholder, button = 'Send', onSend, onCancel, initial = '', autoFocus }) {
  const slot = `draft:${draft}`;
  const [text, setText] = useState(() => store.get(slot) ?? initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // One key per written comment: sending again after a failure is not a second one.
  const key = useRef(newKey());
  const box = useRef(null);
  const id = useId();

  useEffect(() => {
    const el = box.current;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 420)}px`;
  }, [text]);
  useEffect(() => {
    if (autoFocus) box.current.focus();
  }, [autoFocus]);

  const write = (value) => {
    setText(value);
    store.set(slot, value === initial ? null : value);
  };
  const send = async (e) => {
    e?.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await onSend(text, key.current);
      store.set(slot, null);
      key.current = newKey();
      setText('');
      onCancel?.();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="gb-composer" onSubmit={send}>
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        ref={box}
        rows={2}
        value={text}
        placeholder={placeholder}
        onChange={(e) => write(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(e);
        }}
      />
      <div className="gb-composer__row">
        <button type="submit" className="gb-button" disabled={busy || !text.trim()}>
          {busy ? 'Sending…' : button}
        </button>
        {onCancel && (
          <button
            type="button"
            className="gb-text"
            onClick={() => {
              store.set(slot, null);
              onCancel();
            }}
          >
            Cancel
          </button>
        )}
        <span role="alert" className="gb-error">
          {error}
        </span>
      </div>
    </form>
  );
}

function One({ c, root }) {
  const edit = useBoardAction(boardApi.editComment);
  const remove = useBoardAction(boardApi.deleteComment);
  const [mode, setMode] = useState(() => (store.get(`draft:edit:${c.id}`) !== null ? 'edit' : ''));
  const [error, setError] = useState('');
  const jr = c.author === 'jr';
  const [word, step] = STATE[c.state] ?? STATE.new;
  return (
    <div className={`gb-comment${jr ? '' : ' gb-comment--lead'}`}>
      <p className="gb-comment__head">
        <b>{jr ? 'You' : 'Lead'}</b> <Ago at={c.at} />
        {c.editedAt ? ', edited' : ''}
        {jr && (
          <span className="gb-comment__state">
            <Stitches count={3} value={(step / 3) * 100} label="" /> {word}
          </span>
        )}
      </p>
      {mode === 'edit' ? (
        <Composer draft={`edit:${c.id}`} label="Change your comment" initial={c.body} button="Save" autoFocus onCancel={() => setMode('')} onSend={(body) => edit({ id: c.id, body })} />
      ) : (
        <p className="gb-comment__body">{c.body}</p>
      )}
      {jr && mode !== 'edit' && (
        <p className="gb-comment__tools">
          {mode === 'delete' ? (
            <>
              <span>{root && c.replies?.length ? 'Delete this and its replies?' : 'Delete this comment?'}</span>
              <button type="button" className="gb-text gb-text--red" onClick={() => remove({ id: c.id }).catch((e) => setError(errorText(e)))}>
                Delete
              </button>
              <button type="button" className="gb-text" onClick={() => setMode('')}>
                Keep
              </button>
            </>
          ) : (
            <>
              <button type="button" className="gb-text" onClick={() => setMode('edit')}>
                Edit
              </button>
              <button type="button" className="gb-text" onClick={() => setMode('delete')}>
                Delete
              </button>
            </>
          )}
          <span role="alert" className="gb-error">
            {error}
          </span>
        </p>
      )}
    </div>
  );
}

export function CommentTree({ c }) {
  const send = useBoardAction(boardApi.comment);
  const [answering, setAnswering] = useState(() => store.get(`draft:reply:${c.id}`) !== null);
  return (
    <li>
      <One c={c} root />
      {c.replies.map((r) => (
        <One key={r.id} c={r} />
      ))}
      {c.replies.length > 0 &&
        (answering ? (
          <div className="gb-comment--answer">
            <Composer
              draft={`reply:${c.id}`}
              label="Write back"
              autoFocus
              onCancel={() => setAnswering(false)}
              onSend={(body, clientKey) => send({ kind: 'general', key: '', body, clientKey, replyTo: c.id })}
            />
          </div>
        ) : (
          <button type="button" className="gb-text gb-comment__answer" onClick={() => setAnswering(true)}>
            Write back
          </button>
        ))}
    </li>
  );
}

export function Comments({ kind, id, label = 'Your comment' }) {
  const list = useBoard(boardApi.thread, { kind, key: id });
  const send = useBoardAction(boardApi.comment);
  return (
    <section className="gb-comments" aria-label="Comments">
      {list?.length > 0 && (
        <ul>
          {list.map((c) => (
            <CommentTree key={c.id} c={c} />
          ))}
        </ul>
      )}
      <Composer key={`${kind}:${id}`} draft={`${kind}:${id}`} label={label} onSend={(body, clientKey) => send({ kind, key: id, body, clientKey })} />
    </section>
  );
}
