import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Open, notesText } from './bits';

const Player = createContext(null);
const mmss = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '–:––');

/* One player for the whole page, so a song goes on while a sheet opens. */
export function MusicPlayer({ children }) {
  const audio = useRef(null);
  const [now, setNow] = useState({ key: null, playing: false, time: 0, length: NaN, error: false });
  useEffect(() => {
    const el = audio.current;
    return () => el.pause();
  }, []);
  const value = useMemo(
    () => ({
      now,
      toggle(song) {
        const el = audio.current;
        if (now.key === song.key && !now.error) {
          if (el.paused) el.play().catch(() => {});
          else el.pause();
          return;
        }
        el.src = song.url;
        setNow({ key: song.key, playing: false, time: 0, length: NaN, error: false });
        el.play().catch(() => {});
      },
      seek(t) {
        audio.current.currentTime = t;
        // Move the slider at once; the audio reports its own time a moment later.
        setNow((n) => ({ ...n, time: t }));
      },
    }),
    [now],
  );
  const read = (more) => (e) => {
    const el = e.currentTarget;
    setNow((n) => ({ ...n, time: el.currentTime, length: el.duration, playing: !el.paused, ...more }));
  };
  return (
    <Player.Provider value={value}>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={audio} preload="none" onPlay={read()} onPause={read()} onTimeUpdate={read()} onLoadedMetadata={read()} onError={() => setNow((n) => (n.key ? { ...n, playing: false, error: true } : n))} />
      {children}
    </Player.Provider>
  );
}

export function Song({ s, link = true }) {
  const { now, toggle, seek } = useContext(Player);
  const mine = now.key === s.key;
  const playing = mine && now.playing;
  return (
    <div className={`gb-song${mine ? ' gb-song--on' : ''}`}>
      <button type="button" className="gb-song__play" onClick={() => toggle(s)} disabled={!s.url} aria-label={`${playing ? 'Pause' : 'Play'} ${s.title}`}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path fill="currentColor" d={playing ? 'M6 4h4.5v16H6zM13.5 4H18v16h-4.5z' : 'M7 3.5v17L20.5 12z'} />
        </svg>
      </button>
      <div>
        <p className="gb-song__title">
          {link ? (
            <Open kind="song" id={s.key}>
              {s.title}
            </Open>
          ) : (
            s.title
          )}
        </p>
        {s.mood && <p>{s.mood}</p>}
        {mine && !now.error && (
          <p className="gb-song__time">
            {/* Shown once the length is known: a slider without a range cannot hold a value. */}
            {Number.isFinite(now.length) && (
              <input
                type="range"
                min="0"
                max={Math.floor(now.length)}
                step="1"
                value={Math.floor(now.time)}
                onChange={(e) => seek(Number(e.target.value))}
                aria-label={`Position in ${s.title}`}
                aria-valuetext={`${mmss(now.time)} of ${mmss(now.length)}`}
              />
            )}
            <span>
              {mmss(now.time)} / {mmss(now.length)}
            </span>
          </p>
        )}
        {mine && now.error && <p className="gb-error" role="alert">This song would not play. Try again.</p>}
        {link && s.comments > 0 && <p className="gb-small">{notesText(s.comments)}</p>}
      </div>
    </div>
  );
}

export default function Music({ songs }) {
  if (!songs.length) return null;
  return (
    <section id="music" className="gb-section gb-music" aria-labelledby="gb-music">
      <h2 id="gb-music">Music</h2>
      {songs.map((s) => (
        <Song key={s.key} s={s} />
      ))}
    </section>
  );
}
