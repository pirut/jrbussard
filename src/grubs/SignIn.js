import React, { useState } from 'react';
import { useAction } from 'convex/react';
import { errorText, passwordsApi, store } from './api';

export default function SignIn({ unset, onToken }) {
  const signIn = useAction(passwordsApi.signIn);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (unset)
    return (
      <main className="gb gb-door">
        <h1>Grubs</h1>
        <p>Not set up yet.</p>
      </main>
    );
  const submit = async (e) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError('');
    try {
      const { token, device } = await signIn({ password, device: store.get('device') ?? undefined });
      store.set('device', device);
      onToken(token);
    } catch (err) {
      setError(err?.data ? errorText(err) : 'Could not reach the board. Try again.');
      setBusy(false);
    }
  };
  return (
    <main className="gb gb-door">
      <h1>Grubs</h1>
      <form onSubmit={submit}>
        <label htmlFor="gb-password">Password</label>
        <input id="gb-password" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error} aria-describedby="gb-password-error" />
        <button type="submit" className="gb-button" disabled={busy || !password}>
          {busy ? 'Opening…' : 'Open'}
        </button>
        <p id="gb-password-error" role="alert" className="gb-error">
          {error}
        </p>
      </form>
    </main>
  );
}
