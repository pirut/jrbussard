/* Serves the Survey backend's public endpoints on the site's own domain
   (see vercel.json), so the backend can move without a new mod build:

     GET  /survey/list.json     the remote list the Survey mod reads
     GET  /survey/status.json   totals
     POST /survey/api/report    a field report in the standard format
     POST /survey/api/find      the Survey mod logging a find

   The backend's HTTP URL comes from SURVEY_CONVEX_SITE_URL, or else from
   REACT_APP_SURVEY_CONVEX_URL with .convex.cloud turned into .convex.site. */

const ROUTES = {
  'list.json': { method: 'GET', path: '/list.json', cache: 'public, s-maxage=300, stale-while-revalidate=600' },
  'status.json': { method: 'GET', path: '/status.json', cache: 'public, s-maxage=60, stale-while-revalidate=120' },
  report: { method: 'POST', path: '/report', cache: 'no-store' },
  find: { method: 'POST', path: '/find', cache: 'no-store' },
};

function siteUrl() {
  if (process.env.SURVEY_CONVEX_SITE_URL) return process.env.SURVEY_CONVEX_SITE_URL.replace(/\/$/, '');
  const cloud = process.env.REACT_APP_SURVEY_CONVEX_URL;
  return cloud ? cloud.replace(/\/$/, '').replace(/\.convex\.cloud$/, '.convex.site') : null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  const route = ROUTES[String((req.query && req.query.feed) || '')];
  if (!route) {
    res.status(404).json({ ok: false, error: 'Not found.' });
    return;
  }
  if (req.method !== route.method) {
    res.setHeader('Allow', route.method);
    res.status(405).json({ ok: false, error: `Use ${route.method}.` });
    return;
  }
  const base = siteUrl();
  if (!base) {
    res.status(503).json({ ok: false, error: 'Service unavailable.' });
    return;
  }
  try {
    const init = { method: route.method, headers: { accept: 'application/json' } };
    if (route.method === 'POST') {
      init.headers['content-type'] = 'application/json';
      init.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
    }
    const upstream = await fetch(base + route.path, init);
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', upstream.ok ? route.cache : 'no-store');
    res.send(text);
  } catch {
    res.status(502).json({ ok: false, error: 'Service unavailable.' });
  }
};
