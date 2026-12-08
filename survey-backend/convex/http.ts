import { httpRouter } from 'convex/server';
import { httpAction } from './_generated/server';
import { internal } from './_generated/api';

const http = httpRouter();

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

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

export default http;
