import { httpRouter } from 'convex/server';
import { httpAction } from './_generated/server';
import { internal } from './_generated/api';
import { cleanReport, ReportInput } from './reportFormat';

const http = httpRouter();

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/* The remote list the Survey mod reads: released discrepancies, never codes.
   Served on the site at /survey/list.json (see api/survey-feed.js). */
http.route({
  path: '/list.json',
  method: 'GET',
  handler: httpAction(async (ctx) => {
    const list = await ctx.runQuery(internal.admin.list, {});
    return new Response(JSON.stringify(list), {
      status: 200,
      headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
    });
  }),
});

/* Totals for anything that wants them (an in-game line, a widget). */
http.route({
  path: '/status.json',
  method: 'GET',
  handler: httpAction(async (ctx) => {
    const ds = await ctx.runQuery(internal.admin.overview, {});
    const body = {
      format: 1,
      logged: ds.discrepancies.filter((d) => d.finds > 0).length,
      released: ds.discrepancies.filter((d) => d.released).length,
    };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' },
    });
  }),
});

/* Direct submission of a field report in the standard format (format 1).
   Bug Courier's "post:" tracker sends here; so can anything else. */
http.route({
  path: '/report',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const text = await req.text();
    if (text.length > 600_000) return json({ ok: false, error: 'Report is too large.' }, 413);
    let body: ReportInput;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ ok: false, error: 'Body must be JSON.' }, 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ ok: false, error: 'Body must be a JSON object.' }, 400);
    let clean;
    try {
      clean = cleanReport({ ...body, source: body.source || 'api' });
    } catch (e) {
      return json({ ok: false, error: (e as Error).message }, 400);
    }
    try {
      const ref = await ctx.runMutation(internal.reports.submit, { report: clean });
      return json({ ok: true, ref }, 201);
    } catch (e) {
      const data = (e as { data?: { message?: string } }).data;
      return json({ ok: false, error: data?.message ?? 'Could not file the report.' }, data ? 429 : 500);
    }
  }),
});

http.route({
  path: '/report',
  method: 'OPTIONS',
  handler: httpAction(async () => new Response(null, { status: 204, headers: cors })),
});

export default http;
