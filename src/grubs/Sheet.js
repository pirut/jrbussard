/* One part, post, question, milestone or song, opened over the board. */
import React, { useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { boardApi, useBoard, useBoardAction } from './api';
import { Markdown, Open, STATUS, Stitches } from './bits';
import { Ago } from './time';
import { CommentTree, Comments, Composer } from './Comments';
import { PostBody, Timeline } from './Feed';
import { Picture } from './Wall';
import { Question } from './Top';
import { Song } from './Music';

function Frame({ title, over, children, onClose }) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="gb-shade" />
        <Dialog.Content className="gb gb-sheet" aria-describedby={undefined}>
          <div className="gb-sheet__bar">
            <span>{over}</span>
            <Dialog.Close className="gb-text">Close</Dialog.Close>
          </div>
          <Dialog.Title className="gb-sheet__title">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const Loading = (p) => (
  <Frame title="Opening…" {...p}>
    <p />
  </Frame>
);
const Gone = (p) => (
  <Frame title="Not on the board" {...p}>
    <p>This was taken down, or the address is wrong.</p>
  </Frame>
);

const Links = ({ label, list }) =>
  list.length > 0 && (
    <div>
      <dt>{label}</dt>
      <dd>
        {list.map((x) => (
          <Open key={x.key} kind="part" id={x.key} className="gb-link">
            {x.title}
            {x.status === 'joined' ? ' (in the game)' : ''}
          </Open>
        ))}
      </dd>
    </div>
  );

function Part({ id, onClose }) {
  const p = useBoard(boardApi.part, { key: id });
  if (p === undefined) return <Loading onClose={onClose} />;
  if (!p) return <Gone onClose={onClose} />;
  const keys = p.pictures.map((x) => x.key);
  return (
    <Frame title={p.title} over={[STATUS[p.status], p.area].filter(Boolean).join(', ')} onClose={onClose}>
      {p.summary && <p className="gb-lead">{p.summary}</p>}
      <dl className="gb-facts">
        {p.progress !== undefined && (
          <div>
            <dt>Progress</dt>
            <dd className="gb-card__progress">
              <Stitches value={p.progress} count={14} label={`${Math.round(p.progress)} percent`} /> <span aria-hidden="true">{Math.round(p.progress)}%</span>
            </dd>
          </div>
        )}
        {(p.who || p.where) && (
          <div>
            <dt>Who</dt>
            <dd>{[p.who, p.where].filter(Boolean).join(', ')}</dd>
          </div>
        )}
        <div>
          <dt>Last change</dt>
          <dd>
            <Ago at={p.updatedAt} />
          </dd>
        </div>
        <Links label="Needs" list={p.needs} />
        <Links label="Needed by" list={p.neededBy} />
      </dl>
      <Markdown>{p.detail}</Markdown>
      {p.pictures.length > 0 && (
        <section className="gb-sheet__pics" aria-label="Pictures">
          {p.pictures.map((x) => (
            <Picture key={x.key} p={{ ...x, part: null }} keys={keys} />
          ))}
        </section>
      )}
      <h3>Comments</h3>
      <Comments kind="part" id={id} label="What do you think of it?" />
      {p.history.length > 0 && (
        <>
          <h3>What happened here</h3>
          <Timeline items={p.history.map((h) => ({ ...h, part: null }))} />
        </>
      )}
    </Frame>
  );
}

function Post({ id, onClose }) {
  const p = useBoard(boardApi.onePost, { key: id });
  if (p === undefined) return <Loading onClose={onClose} />;
  if (!p) return <Gone onClose={onClose} />;
  return (
    <Frame title={p.title} over={<Ago at={p.at} />} onClose={onClose}>
      <div className="gb-post">
        <PostBody p={{ ...p, title: '' }} link={false} />
      </div>
      {p.part && (
        <p>
          Part of{' '}
          <Open kind="part" id={p.part.key} className="gb-link">
            {p.part.title}
          </Open>
        </p>
      )}
      <h3>Comments</h3>
      <Comments kind="post" id={id} />
    </Frame>
  );
}

function OneQuestion({ id, onClose }) {
  const q = useBoard(boardApi.oneQuestion, { key: id });
  if (q === undefined) return <Loading onClose={onClose} />;
  if (!q) return <Gone onClose={onClose} />;
  return (
    <Frame title="A question for you" over={<Ago at={q.at} />} onClose={onClose}>
      <Question q={q} big />
      <h3>Comments</h3>
      <Comments kind="question" id={id} />
    </Frame>
  );
}

function Milestone({ id, onClose }) {
  const all = useBoard(boardApi.milestones);
  if (all === undefined) return <Loading onClose={onClose} />;
  const m = all.find((x) => x.key === id);
  if (!m) return <Gone onClose={onClose} />;
  return (
    <Frame title={m.title} over={{ done: 'Done', now: 'We are here', ahead: 'Ahead' }[m.status]} onClose={onClose}>
      {m.summary && <p className="gb-lead">{m.summary}</p>}
      <Comments kind="milestone" id={id} />
    </Frame>
  );
}

function OneSong({ id, onClose }) {
  const all = useBoard(boardApi.songs);
  if (all === undefined) return <Loading onClose={onClose} />;
  const s = all.find((x) => x.key === id);
  if (!s) return <Gone onClose={onClose} />;
  return (
    <Frame title={s.title} over="Music" onClose={onClose}>
      <Song s={s} link={false} />
      <Comments kind="song" id={id} />
    </Frame>
  );
}

/* Everything JR wrote, and one box for whatever is on their mind. */
export function Notes({ onClose }) {
  const notes = useBoard(boardApi.notes, { limit: 100 });
  const top = useBoard(boardApi.top);
  const send = useBoardAction(boardApi.comment);
  const seen = useBoardAction(boardApi.repliesSeen);
  const fresh = top?.newReplies ?? 0;
  useEffect(() => {
    if (fresh) seen().catch(() => {});
  }, [fresh, seen]);
  return (
    <Frame title="Your notes" onClose={onClose}>
      <Composer draft="general:" label="Tell the lead anything" onSend={(body, clientKey) => send({ kind: 'general', key: '', body, clientKey })} />
      <section className="gb-comments" aria-label="All your comments">
        <ul>
          {notes?.items.map((c) => (
            <React.Fragment key={c.id}>
              {c.on.kind !== 'general' && (
                <li className="gb-comments__on">
                  On{' '}
                  {c.on.title ? (
                    <Open kind={c.on.kind} id={c.on.key}>
                      {c.on.title}
                    </Open>
                  ) : (
                    'something no longer on the board'
                  )}
                </li>
              )}
              <CommentTree c={c} />
            </React.Fragment>
          ))}
        </ul>
        {notes?.items.length === 0 && <p>What you write here, or on any picture or part, goes to the lead. You will see when it was read and what came of it.</p>}
      </section>
    </Frame>
  );
}

const KINDS = { part: Part, post: Post, question: OneQuestion, milestone: Milestone, song: OneSong };
export default function Sheet({ kind, id, onClose }) {
  const Kind = KINDS[kind] ?? Gone;
  return <Kind id={id} onClose={onClose} />;
}
