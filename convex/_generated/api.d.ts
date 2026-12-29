/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as app from "../app.js";
import type * as assist from "../assist.js";
import type * as claude from "../claude.js";
import type * as connector from "../connector.js";
import type * as crons from "../crons.js";
import type * as data from "../data.js";
import type * as http from "../http.js";
import type * as inbox from "../inbox.js";
import type * as lib from "../lib.js";
import type * as mcpserver from "../mcpserver.js";
import type * as notify from "../notify.js";
import type * as planner from "../planner.js";
import type * as prompts from "../prompts.js";
import type * as transcribe from "../transcribe.js";
import type * as webpush from "../webpush.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  app: typeof app;
  assist: typeof assist;
  claude: typeof claude;
  connector: typeof connector;
  crons: typeof crons;
  data: typeof data;
  http: typeof http;
  inbox: typeof inbox;
  lib: typeof lib;
  mcpserver: typeof mcpserver;
  notify: typeof notify;
  planner: typeof planner;
  prompts: typeof prompts;
  transcribe: typeof transcribe;
  webpush: typeof webpush;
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
