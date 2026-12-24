/* Function references for the board's own backend (grubs-backend/convex).
   CRA refuses imports from outside src/, so names are resolved at run time;
   grubs-backend/tests/board.test.ts checks that each one exists. */
import { createContext, useCallback, useContext, useRef } from 'react';
import { anyApi } from 'convex/server';
import { useMutation, useQuery } from 'convex/react';

export const boardApi = anyApi.board;
export const sessionApi = anyApi.session;
export const passwordsApi = anyApi.passwords;

export const SessionContext = createContext(null);

/* Live data for the signed-in page. While new arguments load (say, "show
   more"), the earlier answer stays on screen. */
export function useBoard(fn, args = {}) {
  const token = useContext(SessionContext);
  const fresh = useQuery(fn, args === 'skip' ? 'skip' : { token, ...args });
  const last = useRef({ id: undefined, value: undefined });
  const { limit, ...what } = args === 'skip' ? { skip: true } : args;
  const id = JSON.stringify(what);
  if (fresh !== undefined || last.current.id !== id) last.current = { id, value: fresh };
  return last.current.value;
}

export function useBoardAction(fn) {
  const token = useContext(SessionContext);
  const run = useMutation(fn);
  return useCallback((args = {}) => run({ token, ...args }), [run, token]);
}

/* The server's own words, or a plain fallback. */
export function errorText(err) {
  const message = err && err.data && err.data.message;
  return typeof message === 'string' ? message : 'That did not reach the board. Try again.';
}
export const isSignedOut = (err) => !!(err && err.data && err.data.code === 'signed-out');

/* Browser storage can be missing or full; the page works without it. */
export const store = {
  get(key) {
    try {
      return window.localStorage.getItem(`grubs:${key}`);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      if (value === null || value === '') window.localStorage.removeItem(`grubs:${key}`);
      else window.localStorage.setItem(`grubs:${key}`, value);
    } catch {
      /* keep going */
    }
  },
  clearDrafts() {
    try {
      Object.keys(window.localStorage)
        .filter((k) => k.startsWith('grubs:draft:'))
        .forEach((k) => window.localStorage.removeItem(k));
    } catch {
      /* keep going */
    }
  },
};
