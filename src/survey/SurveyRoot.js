/* /survey/*: the web side of The Survey, the Pirut Pack's alternate-reality
   game, presented as the site of a fictional agency. Its own Convex client
   (survey-backend), no accounts: the Survey mod logs finds itself.
   Codes, phrases and record texts live only in the backend's database,
   loaded from the private pack, so this public repository holds no answers. */

import React, { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, NavLink, Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { ConvexProvider, ConvexReactClient } from 'convex/react';
import './survey.css';
import Seal from './Seal';
import Home from './Home';
import Contact from './Contact';
import { Records, RecordPage } from './Records';
import Cases from './Cases';
import Participant from './Participant';
import About from './About';
import Journal from './Journal';
import Members from './Members';
import { useSurveyIcons } from './useSurveyIcons';

/* The operator console has its own sign-in and client; see admin/AdminRoot.js. */
const AdminRoot = lazy(() => import('./admin/AdminRoot'));

const backendUrl = process.env.REACT_APP_SURVEY_CONVEX_URL;
const client = backendUrl ? new ConvexReactClient(backendUrl) : null;

const NAV = [
  ['/survey', 'Home', true],
  ['/survey/cases', 'Case Register'],
  ['/survey/records', 'Records'],
  ['/survey/journal', 'Field Journal'],
  ['/survey/about', 'About'],
  ['/survey/contact', 'Contact'],
];

export function SurveyShell({ children }) {
  const { pathname } = useLocation();
  useSurveyIcons();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="cs">
      <a className="cs-skip" href="#cs-main">
        Skip to main content
      </a>
      <div className="cs-banner">Official website of the Commission for the Survey of the Earth</div>
      <header className="cs-header">
        <div className="cs-wrap cs-header__inner">
          <Link to="/survey" className="cs-brand">
            <Seal size={60} />
            <span>
              <span className="cs-brand__org">Commission for the Survey of the Earth</span>
              <span className="cs-brand__prog">Discrepancy Research Program</span>
            </span>
          </Link>
        </div>
        <nav className="cs-nav" aria-label="Main">
          <div className="cs-wrap">
            {NAV.map(([to, label, end]) => (
              <NavLink key={to} to={to} end={!!end}>
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>
      <main id="cs-main" className="cs-main">
        <div className="cs-wrap">{children}</div>
      </main>
      <footer className="cs-footer">
        <div className="cs-wrap cs-footer__inner">
          <div className="cs-footer__brand">
            <Seal size={40} />
            <span>Commission for the Survey of the Earth</span>
          </div>
          <nav aria-label="Footer">
            <Link to="/survey/about">About the Program</Link>
            <Link to="/survey/contact">Contact</Link>
            <Link to="/survey/about#data">Data Handling</Link>
            <a href="/">jrbussard.com</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function Unavailable() {
  return (
    <section className="cs-page">
      <h1>Service Unavailable</h1>
      <p>The case register is not available on this copy of the site.</p>
    </section>
  );
}

function OldParticipant() {
  const { name } = useParams();
  return <Navigate to={`/survey/participants/${encodeURIComponent(name)}`} replace />;
}

function OldRecord() {
  const { slug } = useParams();
  return <Navigate to={`/survey/records/${slug}`} replace />;
}


export default function SurveyRoot() {
  const { pathname } = useLocation();
  if (pathname === '/survey/admin' || pathname.startsWith('/survey/admin/')) {
    return (
      <Suspense fallback={<div style={{ padding: '2rem', fontFamily: 'sans-serif' }}>Loading…</div>}>
        <Routes>
          <Route path="admin/*" element={<AdminRoot />} />
        </Routes>
      </Suspense>
    );
  }
  if (!client) {
    return (
      <SurveyShell>
        <Unavailable />
      </SurveyShell>
    );
  }
  return (
    <ConvexProvider client={client}>
      <SurveyShell>
        <Routes>
          <Route index element={<Home />} />
          <Route path="cases" element={<Cases />} />
          <Route path="records" element={<Records />} />
          <Route path="records/:slug" element={<RecordPage />} />
          <Route path="journal" element={<Journal />} />
          <Route path="members" element={<Members />} />
          <Route path="contact" element={<Contact />} />
          <Route path="submit" element={<Navigate to="/survey/records" replace />} />
          <Route path="report" element={<Navigate to="/survey/about#reports" replace />} />
          <Route path="participants/:name" element={<Participant />} />
          <Route path="about" element={<About />} />
          {/* Earlier addresses. */}
          <Route path="file" element={<Navigate to="/survey/records" replace />} />
          <Route path="map" element={<Navigate to="/survey/cases" replace />} />
          <Route path="archive" element={<Navigate to="/survey/records" replace />} />
          <Route path="archive/:slug" element={<OldRecord />} />
          <Route path="agent/:name" element={<OldParticipant />} />
          <Route
            path="*"
            element={
              <section className="cs-page">
                <h1>Page Not Found</h1>
                <p>
                  The page you requested does not exist. <Link to="/survey">Return to the home page.</Link>
                </p>
              </section>
            }
          />
        </Routes>
      </SurveyShell>
    </ConvexProvider>
  );
}
