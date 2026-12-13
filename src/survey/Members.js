import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTitle } from './useTitle';

export default function Members() {
  useTitle('Members’ Archive');
  const [threads, setThreads] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function openArchive(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch('/api/survey-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ member: data.get('member'), phrase: data.get('phrase') }),
        cache: 'no-store',
        credentials: 'omit',
      });
      if (response.status === 401) {
        setNotice('That entry does not match the membership card.');
      } else if (response.status === 403) {
        setNotice('The reading copy is currently unavailable.');
      } else {
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!Array.isArray(result.threads)) throw new Error();
        setThreads(result.threads);
      }
    } catch {
      setNotice('The archive could not be reached. Please try again later.');
    } finally {
      form.reset();
      setBusy(false);
    }
  }

  return (
    <section className="cs-page cs-members">
      <p className="cs-eyebrow">Former staff association</p>
      <h1>Members’ Archive</h1>
      {threads ? (
        <>
          <p role="status">Signed in to the reading copy. These discussions are closed to replies.</p>
          <button type="button" className="cs-linkbtn" onClick={() => setThreads(null)}>Sign out</button>
          {threads.map((thread) => (
            <details key={thread.title} className="cs-thread">
              <summary>{thread.title} <span>{thread.posts.length} posts</span></summary>
              {thread.posts.map((post, index) => (
                <article key={index}>
                  <header><strong>{post.by}</strong> · {post.date}</header>
                  <p>{post.body}</p>
                </article>
              ))}
            </details>
          ))}
        </>
      ) : (
        <>
          <p className="cs-lead">The association keeps a reading copy of the old discussion board.
            All threads are closed to new replies.</p>
          <p>Use the details on your association card. Please do not use a personal password.</p>
          <form className="cs-form" autoComplete="off" onSubmit={openArchive}>
            <div className="cs-field">
              <label htmlFor="cs-member">Member name</label>
              <input id="cs-member" name="member" autoCapitalize="none" spellCheck={false} maxLength={64} required />
            </div>
            <div className="cs-field">
              <label htmlFor="cs-phrase-member">Passphrase on card</label>
              <input id="cs-phrase-member" name="phrase" autoCapitalize="none" spellCheck={false} maxLength={100} required />
            </div>
            <button className="cs-btn" disabled={busy} type="submit">{busy ? 'Checking…' : 'Sign in'}</button>
            <p className="cs-member-notice" role="status">{notice}</p>
          </form>
        </>
      )}
      <p><Link to="/survey">Return to field assignments</Link></p>
    </section>
  );
}
