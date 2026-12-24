/* /grubs: a private, live development board with its own Convex project
   (grubs-backend). Everything behind the password comes from checked queries;
   this public code holds none of it. See docs/grubs-board.md. */
import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ConvexProvider, ConvexReactClient, useQuery } from 'convex/react';
import './grubs.css';
import { DEFAULT_CONVEX_URL } from './config';
import { SessionContext, errorText, isSignedOut, sessionApi, store } from './api';
import Board, { forgetSession } from './Board';
import SignIn from './SignIn';

const backendUrl = process.env.REACT_APP_GRUBS_CONVEX_URL || DEFAULT_CONVEX_URL;
const client = backendUrl ? new ConvexReactClient(backendUrl) : null;

/* The page's own icon, colours and "do not index", only while it is open. */
function useHead() {
  useEffect(() => {
    const undo = [];
    const change = (selector, attr, value) => {
      const el = document.querySelector(selector);
      if (!el) return;
      const old = el.getAttribute(attr);
      el.setAttribute(attr, value);
      undo.push(() => el.setAttribute(attr, old));
    };
    const title = document.title;
    document.title = 'Grubs';
    change('meta[name="theme-color"]', 'content', '#e4dac6');
    change('meta[name="color-scheme"]', 'content', 'light');
    change('link[rel="icon"]', 'href', '/grubs-icon.svg');
    change('link[rel="alternate icon"]', 'href', '/grubs-icon-180.png');
    change('link[rel="apple-touch-icon"]', 'href', '/grubs-icon-180.png');
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow';
    document.head.appendChild(robots);
    return () => {
      undo.forEach((f) => f());
      robots.remove();
      document.title = title;
    };
  }, []);
}

/* A session that ends elsewhere makes the live queries fail while they are on
   screen. That is a sign-out, not a crash. */
class Guard extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    if (isSignedOut(error)) this.props.onOut();
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (isSignedOut(error)) return null;
    return (
      <main className="gb gb-door">
        <h1>Grubs</h1>
        <p role="alert">{errorText(error) === 'That did not reach the board. Try again.' ? 'Something on this page broke.' : errorText(error)}</p>
        <button type="button" className="gb-button" onClick={() => window.location.reload()}>
          Load it again
        </button>
      </main>
    );
  }
}

function Gate() {
  const [token, setToken] = useState(() => store.get('token'));
  const state = useQuery(sessionApi.check, token ? { token } : {});
  const signedIn = useCallback((t) => {
    store.set('token', t);
    setToken(t);
  }, []);
  // Drafts outlive an expired session; they go only when JR signs out.
  const out = useCallback((drafts) => {
    forgetSession({ drafts: drafts === true });
    setToken(null);
  }, []);
  useEffect(() => {
    if (state === 'out' && token) out();
  }, [state, token, out]);

  if (state === undefined)
    return (
      <main className="gb gb-door" role="status">
        <p>Opening…</p>
      </main>
    );
  if (state !== 'in' || !token) return <SignIn unset={state === 'unset'} onToken={signedIn} />;
  return (
    <Guard key={token} onOut={out}>
      <SessionContext.Provider value={token}>
        <Routes>
          {/* One route, so the board (and a playing song) stays put when a sheet opens. */}
          <Route path=":kind?/:id?" element={<Board token={token} onOut={() => out(true)} />} />
          <Route path="*" element={<Navigate to="/grubs" replace />} />
        </Routes>
      </SessionContext.Provider>
    </Guard>
  );
}

export default function GrubsRoot() {
  useHead();
  if (!client) return <SignIn unset />;
  return (
    <ConvexProvider client={client}>
      <Gate />
    </ConvexProvider>
  );
}
