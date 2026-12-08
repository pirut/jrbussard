import type { AuthConfig } from 'convex/server';

/* Who Convex accepts sign-ins from. Only the operator console
   (/survey/admin) signs in; players never do. It is the same Clerk app as
   the rest of jrbussard.com (JWT template "convex"), and only verified
   emails listed in SURVEY_ADMIN_EMAILS get in (see portal.ts).

   CLERK_JWT_ISSUER_DOMAIN is the Clerk Frontend API URL. Set it with
   `npx convex env set` BEFORE pushing: Convex refuses to push any functions
   while it is missing. */
export default {
  providers: [{ domain: process.env.CLERK_JWT_ISSUER_DOMAIN!, applicationID: 'convex' }],
} satisfies AuthConfig;
