/* /survey/admin: the operator console. Loaded lazily, so Clerk and the map
   never reach public visitors. Sign-in is Clerk (the same app as the rest of
   jrbussard.com); the backend lets in only verified emails listed in
   SURVEY_ADMIN_EMAILS and checks again on every call (portal.ts). */
import React, { useMemo } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { ClerkProvider, useAuth, useClerk } from '@clerk/react';
import { ConvexReactClient, useConvexAuth, useQuery } from 'convex/react';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { portalApi } from '../api';
import Seal from '../Seal';
import { useTitle } from '../useTitle';
import PointList from './PointList';
import PointEditor from './PointEditor';
import Reports from './Reports';
import Inbox from './Inbox';
import './admin.css';

const backendUrl = process.env.REACT_APP_SURVEY_CONVEX_URL;
const clerkKey = process.env.REACT_APP_CLERK_PUBLISHABLE_KEY;

function Frame({ children, email, onSignOut }) {
  return (
    <div className="cs op">
      <div className="op-bar">
        <div className="op-bar__inner">
          <Link to="/survey/admin" className="op-bar__brand">
            <Seal size={32} />
            <span>Discrepancy Research Program · Operator Console</span>
          </Link>
          <span className="op-bar__restricted">Restricted</span>
          {email ? (
            <span className="op-bar__who">
              {email}
              {onSignOut ? <button type="button" className="op-linkbtn op-linkbtn--light" onClick={onSignOut}>Sign out</button> : null}
            </span>
          ) : null}
        </div>
      </div>
      <main className="op-main">{children}</main>
    </div>
  );
}

function Message({ title, children }) {
  return (
    <div className="op-gate">
      <h1>{title}</h1>
      {children}
      <p className="op-muted"><Link to="/survey">Back to the public site</Link></p>
    </div>
  );
}

export default function AdminRoot() {
  useTitle('Operator Console');
  const client = useMemo(() => (backendUrl ? new ConvexReactClient(backendUrl) : null), []);
  if (!client) {
    return <Frame><Message title="Not configured">REACT_APP_SURVEY_CONVEX_URL is not set on this copy of the site.</Message></Frame>;
  }
  if (!clerkKey) {
    return <Frame><Message title="Sign-in is not set up">REACT_APP_CLERK_PUBLISHABLE_KEY is not set on this copy of the site.</Message></Frame>;
  }
  return (
    <ClerkProvider publishableKey={clerkKey}>
      <ConvexProviderWithClerk client={client} useAuth={useAuth}>
        <ClerkGate />
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}

function ClerkGate() {
  const { isLoaded, isSignedIn } = useAuth();
  const clerk = useClerk();
  const signOut = () => clerk.signOut({ redirectUrl: '/survey/admin' });
  if (!isLoaded) return <Frame><Message title="Checking sign-in…" /></Frame>;
  if (!isSignedIn) {
    const back = window.location.href;
    return (
      <Frame>
        <Message title="Operators only">
          <p>Sign in with an operator account to continue.</p>
          <button type="button" className="op-btn" onClick={() => clerk.openSignIn({ forceRedirectUrl: back, signUpForceRedirectUrl: back })}>
            Sign in
          </button>
        </Message>
      </Frame>
    );
  }
  return <Gate onSignOut={signOut} />;
}

function Gate({ onSignOut }) {
  const { isLoading } = useConvexAuth();
  const me = useQuery(portalApi.me, isLoading ? 'skip' : {});
  if (me === undefined) return <Frame><Message title="Checking access…" /></Frame>;
  if (!me.allowed) {
    return (
      <Frame email={me.email} onSignOut={onSignOut}>
        <Message title="Not an operator">
          <p>{me.signedIn ? 'This account is signed in but is not on the operator list.' : 'The backend did not accept the sign-in.'}</p>
        </Message>
      </Frame>
    );
  }
  return (
    <Frame email={me.email} onSignOut={onSignOut}>
      <Console />
    </Frame>
  );
}

function Console() {
  const rows = useQuery(portalApi.entries, {});
  return (
    <>
      <nav className="op-nav" aria-label="Console">
        <NavLink to="/survey/admin" end>Points</NavLink>
        <NavLink to="/survey/admin/reports">Field reports</NavLink>
        <NavLink to="/survey/admin/inbox">Correspondence</NavLink>
        <a href="/survey/list.json" target="_blank" rel="noreferrer">Public list</a>
      </nav>
      {rows === undefined ? (
        <p className="op-muted">Loading…</p>
      ) : (
        <Routes>
          <Route index element={<PointList rows={rows} />} />
          <Route path="new" element={<NewPoint rows={rows} />} />
          <Route path="points/:sid" element={<EditPoint rows={rows} />} />
          <Route path="reports" element={<Reports />} />
          <Route path="inbox" element={<Inbox />} />
          <Route path="*" element={<Message title="Not found" />} />
        </Routes>
      )}
    </>
  );
}

function NewPoint({ rows }) {
  const { search } = useLocation();
  const anchor = new URLSearchParams(search).get('anchor') || undefined;
  return <PointEditor key={`new-${anchor || ''}`} rows={rows} anchor={anchor} />;
}

function EditPoint({ rows }) {
  const { sid } = useParams();
  const row = rows.find((r) => r.key === sid.toLowerCase());
  if (!row) return <Message title="No such point">{sid} does not exist (or was deleted).</Message>;
  return <PointEditor key={row.key} rows={rows} row={row} />;
}
