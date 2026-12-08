import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from 'convex/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { surveyApi } from './api';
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
        public. Some records are not listed until they are released.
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
