/* A shared story prop, never a player account. No credentials, thread text
   or future clues ship in the public repository or the client bundle. */
const { createHash, timingSafeEqual } = require('node:crypto');
const { ConvexHttpClient } = require('convex/browser');
const { anyApi } = require('convex/server');

function digest(member, phrase) {
  const clean = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return createHash('sha256').update(JSON.stringify([clean(member), clean(phrase)])).digest();
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }
  if ((req.headers['content-type'] || '').split(';')[0].trim() !== 'application/json') {
    return res.status(415).end();
  }
  const { member, phrase } = req.body || {};
  if (typeof member !== 'string' || typeof phrase !== 'string' || member.length > 64 || phrase.length > 100) {
    return res.status(400).end();
  }
  const url = process.env.REACT_APP_SURVEY_CONVEX_URL;
  const raw = process.env.SURVEY_MEMBERS_ARCHIVE;
  if (!raw || !url) return res.status(403).end();
  try {
    const archive = JSON.parse(raw);
    if (!archive.member || !archive.phrase || !archive.afterCase || !Array.isArray(archive.threads)) {
      return res.status(403).end();
    }
    if (!timingSafeEqual(digest(member, phrase), digest(archive.member, archive.phrase))) {
      return res.status(401).end();
    }
    // Read the same public map as the register. Never write a find or grant a case here.
    const map = await new ConvexHttpClient(url).query(anyApi.survey.map, {});
    if (!map.found.some((item) => item.sid === archive.afterCase)) return res.status(403).end();
    return res.status(200).json({ threads: archive.threads });
  } catch {
    return res.status(503).end();
  }
};
