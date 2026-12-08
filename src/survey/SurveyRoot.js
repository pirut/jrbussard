/* /survey/*: the web side of The Survey, the Pirut Pack's alternate-reality
   game. Its own Convex client (survey-backend), no accounts: a visitor files
   under their in-game name. Every secret (codes, phrases, the files in the
   archive) lives in the backend's database, loaded from the private pack, so
   nothing in this public repository gives an answer away. */

import React, { useEffect } from 'react';
import { Routes, Route, NavLink, Link } from 'react-router-dom';
import { ConvexProvider, ConvexReactClient } from 'convex/react';
import './survey.css';
import Desk from './Desk';
import FileCode from './FileCode';
import { Archive, ArchiveDoc } from './Archive';
import SurveyMap from './SurveyMap';
import Report from './Report';
import Agent from './Agent';

const backendUrl = process.env.REACT_APP_SURVEY_CONVEX_URL;
const client = backendUrl ? new ConvexReactClient(backendUrl) : null;

let greeted = false;
function greet() {
  if (greeted || typeof console === 'undefined') return;
  greeted = true;
  // For the ones who open the console. There is nothing hidden in the code; look in the world.
  console.log(
    '%cTHE SURVEY%c\nField office terminal. Source is not ground.\nThe answers are not in this page. Walk the Earth.',
    'font: bold 16px monospace; letter-spacing: .3em; color: #d9822b',
    'font: 12px monospace; color: #9c9682',
  );
}

export function SurveyShell({ children }) {
  useEffect(() => {
    greet();
    const prev = document.body.style.background;
    document.body.style.background = '#0d120f';
    return () => {
      document.body.style.background = prev;
    };
  }, []);
  return (
    <div className="sv">
      <a className="sv-skip" href="#sv-main">Skip to the page</a>
      <header className="sv-head">
        <Link to="/survey" className="sv-mast">
          <span className="sv-mast__title">THE SURVEY</span>
          <span className="sv-mast__sub">Commission for the Survey of the Earth · Field Office</span>
        </Link>
        <nav className="sv-nav" aria-label="Field office">
          <NavLink end to="/survey">Desk</NavLink>
          <NavLink to="/survey/file">File a code</NavLink>
          <NavLink to="/survey/archive">Archive</NavLink>
          <NavLink to="/survey/map">Map</NavLink>
          <NavLink to="/survey/report">Report</NavLink>
        </nav>
      </header>
      <main id="sv-main" className="sv-main">{children}</main>
      <footer className="sv-foot">
        <span>Set down what is there.</span>
        <span>
          Part of the <a href="https://github.com/pirut/mc-mods">Pirut Pack</a> · <Link to="/">jrbussard.com</Link>
        </span>
      </footer>
    </div>
  );
}

function Offline() {
  return (
    <section className="sv-card sv-offline">
      <h1>The line is down.</h1>
      <p>The field office cannot be reached from this copy of the site. Its records are kept elsewhere.</p>
      <p className="sv-dim">Builds without REACT_APP_SURVEY_CONVEX_URL show this page.</p>
    </section>
  );
}

export default function SurveyRoot() {
  if (!client) {
    return (
      <SurveyShell>
        <Offline />
      </SurveyShell>
    );
  }
  return (
    <ConvexProvider client={client}>
      <SurveyShell>
        <Routes>
          <Route index element={<Desk />} />
          <Route path="file" element={<FileCode />} />
          <Route path="archive" element={<Archive />} />
          <Route path="archive/:slug" element={<ArchiveDoc />} />
          <Route path="map" element={<SurveyMap />} />
          <Route path="report" element={<Report />} />
          <Route path="agent/:name" element={<Agent />} />
          <Route
            path="*"
            element={
              <section className="sv-card">
                <h1>No such room.</h1>
                <p>
                  This office has no door here. <Link to="/survey">Back to the desk.</Link>
                </p>
              </section>
            }
          />
        </Routes>
      </SurveyShell>
    </ConvexProvider>
  );
}
