import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from 'convex/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { surveyApi } from './api';
import { useTitle } from './useTitle';
import { when } from './format';

/* A black bar about as long as a title would be. */
function Redacted({ serial }) {
  const len = 10 + ((serial.charCodeAt(serial.length - 1) || 0) % 14);
  return (
    <span className="sv-redact" aria-label="Title withheld">
      {'█'.repeat(len)}
    </span>
  );
}

export function Archive() {
  useTitle('Archive');
  const files = useQuery(surveyApi.archive, {});
  if (files === undefined) return <p className="sv-dim">Pulling the drawers…</p>;
  return (
    <section className="sv-card">
      <h1>Archive</h1>
      <p>
        The Commission's papers. A file opens for everyone once its condition is met, and stays open. Some are not
        listed until then.
      </p>
      {files.length === 0 ? (
        <p className="sv-dim">The drawers are empty.</p>
      ) : (
        <ul className="sv-files">
          {files.map((f) => (
            <li key={f.serial} className={f.open ? 'is-open' : 'is-shut'}>
              <span className="sv-serial">{f.serial}</span>
              {f.open ? (
                <Link to={`/survey/archive/${f.slug}`}>{f.title}</Link>
              ) : (
                <Redacted serial={f.serial} />
              )}
              <span className="sv-dim sv-files__note">
                {f.open ? (f.declassifiedAt ? `opened ${when(f.declassifiedAt)}` : '') : f.clearance}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ArchiveDoc() {
  const { slug } = useParams();
  const doc = useQuery(surveyApi.doc, { slug });
  useTitle(doc ? doc.title : 'Archive');
  if (doc === undefined) return <p className="sv-dim">Pulling the file…</p>;
  if (doc === null) {
    return (
      <section className="sv-card">
        <h1>Withheld.</h1>
        <p>
          That file is not open, or there is no such file. <Link to="/survey/archive">Back to the archive.</Link>
        </p>
      </section>
    );
  }
  return (
    <article className="sv-card sv-doc">
      <p className="sv-kicker">
        File {doc.serial}
        {doc.declassifiedAt && (
          <>
            {' '}
            · opened {when(doc.declassifiedAt)}
            {doc.declassifiedBy && <> by {doc.declassifiedBy}</>}
          </>
        )}
      </p>
      <h1>{doc.title}</h1>
      <div className="sv-prose">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{doc.body}</ReactMarkdown>
      </div>
      <p>
        <Link to="/survey/archive">← Archive</Link>
      </p>
    </article>
  );
}
