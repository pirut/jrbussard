import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from 'convex/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { surveyApi, errorText } from './api';
import { useTitle } from './useTitle';
import Breadcrumb from './Breadcrumb';
import { date } from './format';

export function Records() {
  useTitle('Records');
  const files = useQuery(surveyApi.archive, {});
  return (
    <section className="cs-page">
      <Breadcrumb trail={[['Records']]} />
      <h1>Records</h1>
      <p className="cs-lead">
        Commission records are released to the public when their release condition is met. A released record stays
        public. Some records are not listed until they are released. The clerk's day book from Field Office 7 is
        catalogued separately as the <Link to="/survey/journal">field journal</Link>.
      </p>
      {files === undefined ? (
        <p className="cs-muted">Loading…</p>
      ) : files.length === 0 ? (
        <p className="cs-muted">No records are listed.</p>
      ) : (
        <div className="cs-tablewrap">
          <table className="cs-table">
            <thead>
              <tr>
                <th scope="col">Record</th>
                <th scope="col">Title</th>
                <th scope="col">Status</th>
                <th scope="col">Released</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f) => (
                <tr key={f.serial}>
                  <td className="cs-nowrap cs-mono">{f.serial}</td>
                  <td>
                    {f.open ? (
                      <Link to={`/survey/records/${f.slug}`}>{f.title}</Link>
                    ) : (
                      <>
                        <span className="cs-withheld">Withheld</span>
                        <span className="cs-cond">{f.clearance}</span>
                      </>
                    )}
                  </td>
                  <td>
                    <span className={`cs-tag ${f.open ? 'cs-tag--open' : 'cs-tag--shut'}`}>
                      {f.open ? 'Released' : 'Withheld'}
                    </span>
                  </td>
                  <td className="cs-nowrap">{f.open && f.declassifiedAt ? date(f.declassifiedAt) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PhraseForm />
    </section>
  );
}

export function RecordPage() {
  const { slug } = useParams();
  const doc = useQuery(surveyApi.doc, { slug });
  useTitle(doc ? doc.title : 'Records');
  if (doc === undefined) return <p className="cs-muted">Loading…</p>;
  if (doc === null) {
    return (
      <section className="cs-page">
        <Breadcrumb trail={[['Records', '/survey/records'], ['Withheld']]} />
        <h1>Record Withheld</h1>
        <p>
          This record has not been released, or does not exist. <Link to="/survey/records">Return to Records.</Link>
        </p>
      </section>
    );
  }
  return (
    <article className="cs-page">
      <Breadcrumb trail={[['Records', '/survey/records'], [doc.serial]]} />
      <div className="cs-doc">
        <table className="cs-doc__head">
          <tbody>
            <tr>
              <th scope="row">Record</th>
              <td className="cs-mono">{doc.serial}</td>
            </tr>
            <tr>
              <th scope="row">Status</th>
              <td>Released</td>
            </tr>
            {doc.declassifiedAt && (
              <tr>
                <th scope="row">Release date</th>
                <td>{date(doc.declassifiedAt)}</td>
              </tr>
            )}
            {doc.declassifiedBy && doc.declassifiedBy !== 'the office' && (
              <tr>
                <th scope="row">Released on submission by</th>
                <td>{doc.declassifiedBy}</td>
              </tr>
            )}
          </tbody>
        </table>
        <h1>{doc.title}</h1>
        <div className="cs-prose">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{doc.body}</ReactMarkdown>
        </div>
      </div>
      <p>
        <Link to="/survey/records">Back to Records</Link>
      </p>
    </article>
  );
}

/* Some records are released by a phrase that appears in Commission material. */
function PhraseForm() {
  const release = useMutation(surveyApi.phrase);
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);
  const [error, setError] = useState('');
  async function onSubmit(e) {
    e.preventDefault();
    if (!phrase.trim() || busy) return;
    setBusy(true);
    setError('');
    setR(null);
    try {
      const res = await release({ phrase });
      setR(res);
      if (res.result === 'phrase') setPhrase('');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="cs-phrase" aria-labelledby="cs-phrase-h">
      <h2 id="cs-phrase-h">Release by phrase</h2>
      <p>A phrase can release an archive record. To log a case, visit the site in <em>The Survey</em> modpack.
        The game records your find automatically.</p>
      <form onSubmit={onSubmit} className="cs-form cs-form--inline" noValidate>
        <div className="cs-field">
          <label htmlFor="cs-phrase">Release phrase</label>
          <input id="cs-phrase" value={phrase} onChange={(e) => setPhrase(e.target.value)} maxLength={200} spellCheck={false} />
        </div>
        <button className="cs-btn" type="submit" disabled={!phrase.trim() || busy}>
          {busy ? 'Checking…' : 'Submit'}
        </button>
      </form>
      {error && <div className="cs-alert cs-alert--error" role="alert"><p>{error}</p></div>}
      {r && r.result === 'phrase' && (
        <div className="cs-alert cs-alert--success" role="status">
          <p>
            Record {r.serial} {r.first ? 'is now released' : 'was already released'}:{' '}
            <Link to={`/survey/records/${r.slug}`}>{r.title}</Link>
          </p>
        </div>
      )}
      {r && r.result === 'unknown' && (
        <div className="cs-alert cs-alert--error" role="status"><p>That phrase does not release any record.</p></div>
      )}
    </section>
  );
}
