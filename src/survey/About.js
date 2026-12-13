import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTitle } from './useTitle';
import Breadcrumb from './Breadcrumb';
import R from './Redacted';

export default function About() {
  useTitle('About the Program');
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  return (
    <article className="cs-page cs-about">
      <Breadcrumb trail={[['About']]} />
      <h1>About the Program</h1>
      <p className="cs-lead">
        The Commission for the Survey of the Earth maintains the reference survey, a full-scale record of the planet's
        terrain, coastlines and built structures. The Discrepancy Research Program investigates places where the ground
        no longer agrees with that record.
      </p>

      <h2 id="history">History</h2>
      <p>
        The Commission was established in <R n={4} /> under <R n={22} />. Its charter directed it to walk the whole of
        the Earth and set down what is there, without correction. The first field journals record measurements taken on
        foot, with a barometer and a chain, across <R n={9} />.
      </p>
      <p>
        Field work was suspended in <R n={4} /> after <R n={34} />. The reference survey was sealed, and the journals
        were moved to the Commission archive. <R n={2} /> of the original journals have not been released.
      </p>
      <p>
        The Program was reopened in 2026 following <R n={28} />. Its present mandate is limited to locating and
        documenting discrepancies. Field participants are not told how the documentation is used.
      </p>

      <h2 id="method">Method</h2>
      <p>
        Field work takes place inside a full-scale model of the Earth built from public elevation and land-cover data,
        issued to field participants as <em>The Survey</em> modpack. The Commission opens a case wherever the
        model and the reference survey disagree.
      </p>
      <p>
        Field visits are recorded automatically and filed in order. Participants compare the books held on site
        with the clerk’s journal. The Office of Records makes each new page available to all participants.
      </p>

      <h2 id="organization">Organization</h2>
      <div className="cs-tablewrap">
        <table className="cs-table">
          <thead>
            <tr>
              <th scope="col">Office</th>
              <th scope="col">Function</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Office of the Reference Survey</td>
              <td>Maintains the reference survey.</td>
            </tr>
            <tr>
              <td>Discrepancy Research Program</td>
              <td>Field program. Operates this site and the case register.</td>
            </tr>
            <tr>
              <td>Office of Records</td>
              <td>Reviews records and releases them when their conditions are met.</td>
            </tr>
            <tr>
              <td>
                <R n={18} />
              </td>
              <td>
                <R n={40} />
              </td>
            </tr>
            <tr>
              <td>Field Office 7</td>
              <td>
                Closed in <R n={4} />. <R n={26} /> Personal effects, transfer receipt 4/117 (see reverse).
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 id="records">Records</h2>
      <p>
        Each record has its own release terms. The Office of Records files field reports in the order received.
        Some documents require a release phrase from earlier correspondence.
      </p>

      <h2 id="reports">Reports</h2>
      <p>
        Reports are filed from inside the field environment with the bug report tool. The tool shows the complete report
        before it is sent, and nothing is sent until the participant confirms. Each report receives a reference number
        in the form FR-000123. Reports go to Commission staff and are not published.
      </p>

      <h2 id="data">Data Handling</h2>
      <p>
        The register publishes the player name, case and time of each visit. Reports are kept with the details
        the participant chose to send. Looking up a name requires no personal account.
        Field notes are stored only in the current browser. Delete the text to remove the stored copy.
      </p>

    </article>
  );
}
