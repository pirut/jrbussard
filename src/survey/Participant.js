import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { surveyApi } from './api';
import { useTitle } from './useTitle';
import Breadcrumb from './Breadcrumb';
import { date, ordinal } from './format';

export default function Participant() {
  const { name } = useParams();
  const a = useQuery(surveyApi.agent, { name });
  useTitle(a ? a.name : 'Participant');
  if (a === undefined) return <p className="cs-muted">Loading…</p>;
  if (a === null) {
    return (
      <section className="cs-page">
        <Breadcrumb trail={[['Participants'], [name]]} />
        <h1>{name}</h1>
        <p>No cases are logged under this name. An entry appears after the first visit.</p>
        <p><Link to="/survey/cases">View the case register</Link> · <Link to="/survey">Look up another name</Link></p>
      </section>
    );
  }
  return (
    <section className="cs-page">
      <Breadcrumb trail={[['Participants'], [a.name]]} />
      <h1>{a.name}</h1>
      <p className="cs-lead">
        Field participant since {date(a.since)}. {a.finds.length} case{a.finds.length === 1 ? '' : 's'} logged.
      </p>
      <div className="cs-tablewrap">
        <table className="cs-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Case</th>
              <th scope="col">Title</th>
              <th scope="col">Order</th>
            </tr>
          </thead>
          <tbody>
            {a.finds
              .slice()
              .sort((x, y) => x.at - y.at)
              .map((f) => (
                <tr key={f.sid}>
                  <td className="cs-nowrap">{date(f.at)}</td>
                  <td className="cs-mono">{f.sid}</td>
                  <td>{f.title}</td>
                  <td>{f.rank === 1 ? 'First' : ordinal(f.rank)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="cs-more">
        <Link to="/survey/cases">View the case register</Link> · <Link to="/survey/journal">Read the field journal</Link>
      </p>
    </section>
  );
}
