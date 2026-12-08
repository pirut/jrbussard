/* Serves the Survey backend's public feeds on the site's own domain:
   /survey/list.json and /survey/status.json (see vercel.json). The Survey
   mod reads the list from here, so the backend can move without a new jar.

   The backend's HTTP URL comes from SURVEY_CONVEX_SITE_URL, or else from
   REACT_APP_SURVEY_CONVEX_URL with .convex.cloud turned into .convex.site. */

const FEEDS = new Set(['list.json', 'status.json']);

function siteUrl() {
  if (process.env.SURVEY_CONVEX_SITE_URL) return process.env.SURVEY_CONVEX_SITE_URL.replace(/\/$/, '');
  const cloud = process.env.REACT_APP_SURVEY_CONVEX_URL;
  return cloud ? cloud.replace(/\/$/, '').replace(/\.convex\.cloud$/, '.convex.site') : null;
}

module.exports = async function handler(req, res) {
  const feed = String((req.query && req.query.feed) || '');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (!FEEDS.has(feed)) {
    res.status(404).json({ error: 'no such feed' });
    return;
  }
  const base = siteUrl();
  if (!base) {
    res.status(503).json({ error: 'the field office is not connected' });
    return;
  }
  try {
    const upstream = await fetch(`${base}/${feed}`, { headers: { accept: 'application/json' } });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    // The CDN keeps it for five minutes, so a server full of players costs one fetch.
    res.setHeader('Cache-Control', upstream.ok ? 'public, s-maxage=300, stale-while-revalidate=600' : 'no-store');
    res.send(text);
  } catch {
    res.status(502).json({ error: 'the field office did not answer' });
  }
};
