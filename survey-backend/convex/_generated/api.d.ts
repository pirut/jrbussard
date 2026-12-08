/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as code from "../code.js";
import type * as content from "../content.js";
import type * as entryFormat from "../entryFormat.js";
import type * as finds from "../finds.js";
import type * as http from "../http.js";
import type * as limits from "../limits.js";
import type * as portal from "../portal.js";
import type * as reportFormat from "../reportFormat.js";
import type * as reports from "../reports.js";
import type * as survey from "../survey.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  code: typeof code;
  content: typeof content;
  entryFormat: typeof entryFormat;
  finds: typeof finds;
  http: typeof http;
  limits: typeof limits;
  portal: typeof portal;
  reportFormat: typeof reportFormat;
  reports: typeof reports;
  survey: typeof survey;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
