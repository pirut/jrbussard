/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agent from "../agent.js";
import type * as board from "../board.js";
import type * as crons from "../crons.js";
import type * as crypto from "../crypto.js";
import type * as github from "../github.js";
import type * as http from "../http.js";
import type * as lib from "../lib.js";
import type * as opFormat from "../opFormat.js";
import type * as passwords from "../passwords.js";
import type * as session from "../session.js";
import type * as targets from "../targets.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  agent: typeof agent;
  board: typeof board;
  crons: typeof crons;
  crypto: typeof crypto;
  github: typeof github;
  http: typeof http;
  lib: typeof lib;
  opFormat: typeof opFormat;
  passwords: typeof passwords;
  session: typeof session;
  targets: typeof targets;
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
