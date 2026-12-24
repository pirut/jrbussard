import React, { lazy, Suspense } from "react";
import World from "./pages/World";
import NotFound from "./pages/NotFound";
import { microfrontends } from "./microfrontends/registry";
import { isPrayerHost } from './prayer/location';
const Prayer = lazy(() => import('./prayer/PrayerRoot'));
const Nest = lazy(() => import('./nest/NestRoot'));
const nestElement = <Suspense fallback={<div role="status" style={{background:'#1a1418',color:'#f6ecd6',height:'100vh',display:'grid',placeItems:'center'}}>Opening the nest…</div>}><Nest /></Suspense>;
const Survey = lazy(() => import('./survey/SurveyRoot'));
const surveyElement = <Suspense fallback={<div role="status" style={{background:'#fff',color:'#565c65',height:'100vh',display:'grid',placeItems:'center',fontFamily:'Helvetica, Arial, sans-serif'}}>Loading…</div>}><Survey /></Suspense>;
const ContactPage = lazy(() => import('./contact/ContactPage'));
const contactElement = <Suspense fallback={<div role="status" style={{background:'#101713',color:'#e8e6d3',height:'100vh'}} />}><ContactPage /></Suspense>;
const Grubs = lazy(() => import('./grubs/GrubsRoot'));
const grubsElement = <Suspense fallback={<div role="status" style={{background:'#e4dac6',color:'#2b241d',height:'100vh',display:'grid',placeItems:'center'}}>Opening…</div>}><Grubs /></Suspense>;
const prayerElement = <Suspense fallback={<div role="status" style={{background:'#faf8f3',color:'#284f43',height:'100%',display:'grid',placeItems:'center'}}>Opening Together…</div>}><Prayer /></Suspense>;

export const routes = isPrayerHost(window.location.hostname) ? [
    { path: '/*', element: prayerElement },
] : [
    { path: '/prayer/*', element: prayerElement },
    { path: '/nest/*', element: nestElement },
    { path: '/survey/*', element: surveyElement },
    { path: '/grubs/*', element: grubsElement },
    { path: '/contact', element: contactElement },
    { path: '/contact/:slug', element: contactElement },
    {
        path: "/",
        element: <World />,
    },
    ...microfrontends.map((app) => ({ path: app.route, element: app.element })),
    { path: "*", element: <NotFound /> },
];
