import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useConvexConnectionState, useMutation } from 'convex/react';
import { boardApi, sessionApi, store, useBoard, useBoardAction } from './api';
import Top from './Top';
import Wall, { First } from './Wall';
import Parts from './Parts';
import Road from './Road';
import Feed from './Feed';
import Music, { MusicPlayer } from './Music';
import Lightbox from './Lightbox';
import Sheet, { Notes } from './Sheet';

/* A live page must say when it is not. Short gaps are normal and stay quiet. */
function Connection() {
  const { isWebSocketConnected } = useConvexConnectionState();
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (isWebSocketConnected) {
      setLost(false);
      return undefined;
    }
    const t = setTimeout(() => setLost(true), 5000);
    return () => clearTimeout(t);
  }, [isWebSocketConnected]);
  return (
    <p role="status" className={lost ? 'gb-lost' : 'gb-sr'}>
      {lost ? 'No connection. This is how the board looked a moment ago.' : ''}
    </p>
  );
}

function Out({ token, onOut }) {
  const signOut = useMutation(sessionApi.signOut);
  const everywhere = useBoardAction(sessionApi.signOutEverywhere);
  const [sure, setSure] = useState(false);
  const [failed, setFailed] = useState(false);
  const leave = (run) => () => run().then(onOut, () => setFailed(true));
  return (
    <footer className="gb-foot">
      <button type="button" className="gb-text" onClick={leave(() => signOut({ token }))}>
        Sign out
      </button>
      {sure ? (
        <button type="button" className="gb-text gb-text--red" onClick={leave(everywhere)}>
          Yes, sign out on every device
        </button>
      ) : (
        <button type="button" className="gb-text" onClick={() => setSure(true)}>
          Sign out everywhere
        </button>
      )}
      <span role="alert" className="gb-error">
        {failed ? 'Could not sign out. Try again.' : ''}
      </span>
    </footer>
  );
}

export default function Board({ token, onOut }) {
  const { kind, id } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [limit, setLimit] = useState(12);
  const top = useBoard(boardApi.top);
  const wall = useBoard(boardApi.pictures, { limit });
  const parts = useBoard(boardApi.parts);
  const milestones = useBoard(boardApi.milestones);
  const songs = useBoard(boardApi.songs);

  const waiting = top ? top.waiting.length + (top.newReplies ? 1 : 0) : 0;
  useEffect(() => {
    document.title = waiting ? `(${waiting}) Grubs` : 'Grubs';
  }, [waiting]);

  const close = useCallback(() => (state?.inside ? navigate(-1) : navigate('/grubs', { replace: true })), [navigate, state]);
  const go = useCallback((key) => navigate(`/grubs/picture/${encodeURIComponent(key)}`, { replace: true, state }), [navigate, state]);
  const pictures = useMemo(() => wall?.items ?? [], [wall]);
  const openNotes = () => navigate('/grubs/notes', { state: { inside: true } });

  if (!top || !wall || !parts || !milestones || !songs)
    return (
      <main className="gb gb-door" role="status">
        <p>Opening the board…</p>
      </main>
    );
  const links = [['pictures', 'Pictures'], ['board', 'Board'], milestones.length && ['road', 'Road'], ['feed', 'Feed'], songs.length && ['music', 'Music']].filter(Boolean);
  return (
    <MusicPlayer>
      <div className="gb gb-page">
        <a className="gb-skip" href="#gb-main">
          Skip to the board
        </a>
        <Connection />
        <nav className="gb-nav" aria-label="Sections">
          <span className="gb-nav__name">Grubs</span>
          <span className="gb-nav__links">
            {links.map(([to, label]) => (
              <a key={to} href={`#${to}`}>
                {label}
              </a>
            ))}
          </span>
        </nav>
        <main id="gb-main">
          <Top top={top}>
            <First items={pictures} />
          </Top>
          <Wall data={wall} onMore={() => setLimit((n) => n + 18)} />
          <Parts parts={parts} />
          <Road milestones={milestones} />
          <div className={songs.length ? 'gb-last gb-last--two' : 'gb-last'}>
            <Feed />
            <Music songs={songs} />
          </div>
        </main>
        <Out token={token} onOut={onOut} />
        <button type="button" className={`gb-button gb-write${top.newReplies ? ' gb-write--reply' : ''}`} onClick={openNotes}>
          {top.newReplies ? `${top.newReplies === 1 ? 'A reply' : `${top.newReplies} replies`} for you` : 'Write a note'}
        </button>
      </div>
      {kind === 'picture' && id && <Lightbox id={id} wall={pictures} keys={state?.keys} onClose={close} onGo={go} />}
      {kind === 'notes' && <Notes onClose={close} />}
      {kind && id && kind !== 'picture' && kind !== 'notes' && <Sheet key={`${kind}:${id}`} kind={kind} id={id} onClose={close} />}
    </MusicPlayer>
  );
}

export function forgetSession({ drafts }) {
  store.set('token', null);
  if (drafts) store.clearDrafts();
}
