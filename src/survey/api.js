/* Function references for the survey backend (survey-backend/convex).
   CRA refuses imports from outside src/, so `anyApi` builds the same
   "module:function" references from names at run time. The names are
   checked against the backend by survey-backend/tests/contract.test.ts. */
import { anyApi } from 'convex/server';

export const surveyApi = anyApi.survey;
/* The operator console (survey-backend/convex/portal.ts). */
export const portalApi = anyApi.portal;

/* A ConvexError's own words, or a plain fallback. */
export function errorText(err) {
  const data = err && err.data;
  if (data && typeof data === 'object' && typeof data.message === 'string') return data.message;
  return 'The line to the field office dropped. Try again.';
}
