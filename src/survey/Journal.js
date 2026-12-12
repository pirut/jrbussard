import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from 'convex/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { surveyApi } from './api';
import { useTitle } from './useTitle';
import Breadcrumb from './Breadcrumb';
import { date } from './format';

/* The field journal: a day book kept by the Field Office 7 clerk. Each page
   arrives when its case is logged in the game and points at the next one.
   Shut pages show only their number and what they are waiting for. */
export default function Journal() {
  useTitle('Field Journal');
  const pages = useQuery(surveyApi.journal, {});
  const received = pages ? pages.filter((p) => p.open).length : 0;
  return (
    <section className="cs-page">
      <Breadcrumb trail={[['Records', '/survey/records'], ['Field Journal']]} />
      <h1>Field Journal, Field Office 7</h1>
      <p className="cs-lead">
        A day book kept by the clerk of Field Office 7 after the office was closed. The Office of Records receives its
        pages one at a time, as participants log the cases they describe. Released pages are reproduced as received.
      </p>
      {pages && (
        <p className="cs-field-note">
          {received === 0 ? (
            <>Begin with <Link to="/survey/cases">Case 001</Link> in <em>The Survey</em> modpack.
              The first find opens the first page for everyone.</>
          ) : (
            <>Compare each page with the books at the corresponding site in the game.{' '}
              <Link to="/survey/cases">Return to the case register</Link>.</>
          )}
        </p>
      )}
      {pages === undefined ? (
        <p className="cs-muted">Loading…</p>
      ) : pages.length === 0 ? (
        <p className="cs-muted">No pages have been catalogued.</p>
      ) : (
        <>
          <p className="cs-jcount">
            {received} of {pages.length} pages received.
          </p>
          <ol className="cs-journal">
            {pages.map((p) =>
              p.open ? (
                <li key={p.serial} className="cs-leaf" id={p.serial}>
                  <div className="cs-leaf__meta">
                    <span className="cs-mono">{p.serial}</span>
                    {p.dated && <span>{p.dated}</span>}
                  </div>
                  <h2 className="cs-leaf__title">{p.title}</h2>
                  <div className="cs-leaf__body">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{p.body}</ReactMarkdown>
                  </div>
                  {p.openedAt && (
                    <p className="cs-leaf__foot">
                      Received {date(p.openedAt)}
                      {p.openedBy && p.openedBy !== 'the office' ? `, after a case logged by ${p.openedBy}` : ''}.
                    </p>
                  )}
                </li>
              ) : (
                <li key={p.serial} className="cs-leaf cs-leaf--missing">
                  <div className="cs-leaf__meta">
                    <span className="cs-mono">{p.serial}</span>
                  </div>
                  <p className="cs-leaf__gone">{p.clearance}</p>
                </li>
              ),
            )}
          </ol>
        </>
      )}
    </section>
  );
}
