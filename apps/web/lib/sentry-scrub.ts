import type { Breadcrumb, ErrorEvent, Event, ExhaustiveDataCollection, Log } from '@sentry/nextjs';

/**
 * PII scrubbing for Sentry events (V1-14a) — **the security-critical part of the Sentry wiring.**
 *
 * The wiring Sentry's own Next.js docs demonstrate would send three privileged things to a third party,
 * all verified against the SDK source rather than assumed:
 *
 *  1. **Clerk's session cookies — a bearer credential for the whole app.** `__session` is a JWT any
 *     holder can replay until it expires, and `__clerk_handshake` carries the OAuth exchange.
 *     `withServerActionInstrumentation(name, { headers }, cb)` copies EVERY header into the
 *     isolation scope. Sentry 10's `sendDefaultPii: false` still collected cookies, and Sentry 11
 *     replaced that switch with `dataCollection`, whose every field defaults to ON. So
 *     `SENTRY_DATA_COLLECTION` below turns each one off, and this scrubber is the second line. (We
 *     also never pass `headers`.)
 *     🔴 **The strip is by STRUCTURE, not by name** — the whole cookie bag and the whole `cookie`
 *     header go, so a cookie Clerk adds in a future version is covered without an edit here. That is
 *     why `1d` deleting `mp_gate` changed this file's PROSE and not its mechanism. ⚠️ A deny-list
 *     would have needed updating twice over: once when the gate's cookie arrived and once when it
 *     left. Do not reintroduce one.
 *  2. **A kid's bodyweight.** `withServerActionInstrumentation`'s `formData` option does
 *     `setExtra('server_action_form_data.' + key, value)`. `.github/SECURITY.md`: "Kid bodyweight is
 *     privileged … never logged." (We never pass `formData`; again, defence in depth.)
 *  3. **(Until `1d`, the plaintext access code**, by the same route on the gate action. The gate is
 *     deleted; the route it travelled is not, which is why items 1, 2 and 4 are unchanged.)
 *  4. **Query parameters, bodyweight included (SEC-3).** drizzle-orm's `DrizzleQueryError` message is
 *     `Failed query: <sql>\nparams: <values>`, and the instrumentation captures it on ANY driver
 *     failure (a timeout, a dropped connection) — so a weigh-in write that fails ships the weight.
 *     The SQL half has placeholders, not values, and is kept; everything from the `params:` line on
 *     goes. `extraErrorDataIntegration` (if ever enabled) would also copy the error's own `params`
 *     property into `contexts`/`extra`, so any key named `params` is dropped there too.
 *
 *  5. **The row a CHECK or a UNIQUE rejected (FAM-1 4a-i review).** Postgres puts it in the error's
 *     `detail`: `Failing row contains (…)` for a CHECK (23514) or a NOT NULL, `Key (…)=(…) already
 *     exists.` for a UNIQUE (23505), so a rejected row's household text (a program's name, an
 *     instruction) or a value rides on `detail`. node-postgres copies it onto the error as an own,
 *     enumerable property, so a normalized error (a breadcrumb's data, `extraErrorDataIntegration`'s
 *     contexts) carries it as a key, and a PRINTED error (`util.inspect`, which is what
 *     `console.error(err)` writes) carries it as `detail: '…'`, split into `'…' +` continuation lines
 *     when it is long. psql-style output writes `DETAIL: …` instead. Every key named `detail` is
 *     dropped, and every string loses the printed `detail:` entry, a `DETAIL:` line and Postgres's two
 *     detail sentences, continuation lines included. The SQLSTATE `code`, `constraint`, `table` and
 *     `column` are kept: they name the schema, not a person, and they make a CHECK failure diagnosable.
 *
 * Sentry 11's defaults also collect REQUEST BODIES (a Server Action's body is its form: a weight, a
 * movement name) and STACK-FRAME LOCAL VARIABLES (a writer's locals hold the row it was writing). Both
 * are off in `SENTRY_DATA_COLLECTION`, and both are stripped here too, so a future SDK default or a
 * config edit cannot reopen either on its own.
 *
 * So this runs on every error event and every transaction (spans included), and — through
 * `beforeBreadcrumbScrubbed` and `beforeSendLogScrubbed` — on every breadcrumb and every Sentry log. Its
 * test is the assertion that matters most in V1-14a. Not covered: spans sent standalone
 * (`beforeSendSpan`) or streamed, a transaction's query strings (only its ids are masked), and the
 * envelope's own header. We put no athlete's id in any of them today: `tracesSampler` in both runtime
 * configs refuses every trace, `traceLifecycle: 'static'` turns streaming off, and Next names its
 * request span by route pattern, not by path. It strips rather than redacts: none of this is
 * diagnostically useful, and a redacted marker would only tempt someone to "temporarily" turn it off.
 */

/**
 * What the Sentry SDK may collect on its own, set field by field (Sentry 11). Every field defaults to
 * ON, so an omitted field is a field that collects. That holds one level down too: the SDK fills in a
 * missing `genAI.outputs` with `true` even when `genAI.inputs` is set. The SDK's `ExhaustiveDataCollection`
 * requires every field, nested ones included, so a Sentry release that adds one at either level fails
 * the typecheck here until someone decides it. (A group set to `false` whole, like `httpHeaders`, is
 * already decided: it stays off.)
 * Both `sentry.server.config.ts` and `sentry.edge.config.ts` pass this one object.
 *
 * Left at its default: `frameContextLines` (source-code lines around a frame — code, not user data,
 * and minified anyway while source maps are off).
 */
export const SENTRY_DATA_COLLECTION: Omit<ExhaustiveDataCollection, 'frameContextLines'> = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  /**
   * Added by `@sentry/core@11.10.0`, which is exactly what this object's exhaustive type exists to
   * catch — the bump that introduced it failed `typecheck` here rather than silently collecting.
   * It records MCP tool-call ARGUMENTS and tool RESULTS, defaults to `{ inputs: true, outputs: true }`,
   * and is gated separately from `genAI` even though it lands on `gen_ai.*` attributes.
   *
   * Off, and deliberately off BEFORE there is anything to collect: this app runs no MCP server today,
   * so nothing is lost — but [SECURITY.md](../../../.github/SECURITY.md) plans a scoped MCP token, and
   * `wrapMcpServerWithSentry`'s own `recordInputs`/`recordOutputs` take precedence over this value.
   * Setting it now means the day an MCP server appears it is not collecting athletes' data by default.
   */
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
};

/** Request headers that must never leave the server, lower-cased for comparison. */
// `referer` since `Referrer-Policy: same-origin` (plan td-form-before-hydration): it now names the page
// a request came from, an athlete's public id and day included, and header values are not masked.
const DENIED_HEADERS = ['cookie', 'set-cookie', 'authorization', 'proxy-authorization', 'referer'];

/** The `extra` key prefix Sentry uses for Server Action form fields (`formData` option). */
const FORM_DATA_EXTRA_PREFIX = 'server_action_form_data.';

/**
 * A line starting `params:` and everything after it — drizzle's `DrizzleQueryError` tail (SEC-3).
 * Also after a LITERAL backslash-n, which is what the newline becomes once the message has been through
 * `JSON.stringify` (a serialized or re-logged error).
 */
const QUERY_PARAMS_TAIL = /(^|\n|\\n)[ \t]*params:[\s\S]*$/;

/**
 * A line starting `DETAIL:` and everything after it: how a printed Postgres error carries its
 * `detail` (the rejected row, item 5). Same newline handling as `QUERY_PARAMS_TAIL`.
 */
const DB_DETAIL_TAIL = /(^|\n|\\n)[ \t]*DETAIL:[\s\S]*$/;

/**
 * Postgres's own detail sentences, and `util.inspect`'s `detail: '…'` entry (inspect picks `'`, `"`
 * or a backtick to fit the string, so a row with an apostrophe prints in double quotes), wherever they appear
 * inside a longer string. Each is cut to the end of its line AND through every `'…' +` continuation
 * line that `util.inspect` splits a long value into: a row's text can itself hold `)` or a newline, so
 * no closing bracket or quote is trusted.
 */
const DB_DETAIL_PHRASE =
  /(Failing row contains \(|Key \(|detail: ['"`])(?:[^\n]*['"`] \+\n)*[^\n]*/g;

/** Object keys that carry values: drizzle's query `params`, and Postgres's `detail` (the row). */
const VALUE_KEYS = new Set(['params', 'detail']);

/** Cut a query's params and a database error's detail off a message, keeping the SQL. Non-strings
 *  pass through. */
function stripQueryParams<T>(value: T): T {
  return (
    typeof value === 'string'
      ? maskIds(value)
          .replace(QUERY_PARAMS_TAIL, '')
          .replace(DB_DETAIL_TAIL, '')
          .replace(DB_DETAIL_PHRASE, '')
      : value
  ) as T;
}

/**
 * 🔴 **No public id leaves in a string, except the one sent on purpose.** App routes carry an
 * athlete's public id in the PATH (`/p/<id>`), and the SDK copies the path into the request URL,
 * the transaction name (`GET /p/<id>`, `http/server-subscription.js`) and Next's
 * `contexts.nextjs.request_path` (set by `captureRequestError`); exception messages can carry a
 * row's `client_id` too. Before this,
 * every error report from an athlete's page carried their id (found in C11's review, 2026-11-16; it
 * predates C11). Masking by KEY missed `request_path` on the first try, so this masks every UUID in
 * every string the scrub walks, and `scrubSentryEvent` exempts the one deliberate id
 * (`contexts.scope_miss.resource`, from `reportScopeMiss`) by putting it back afterwards.
 */
const UUID_ANYWHERE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const UUID_EXACT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 🔴 **A login's identity never leaves in a string either (chunk 2w, PR 2w1; lane O's plan
 * `beta1-g1-5a-onboarding-and-ops.md`, item 6).** Setup is the app's first Backend API read
 * (`users.getUser`), and `@sentry/nextjs` keeps the outgoing-fetch breadcrumb, so a tagged event on
 * that path would carry `GET https://api.clerk.com/v1/users/user_…`. Two masks, applied wherever a
 * UUID is masked (every string the scrub walks, breadcrumb URLs and messages included):
 *
 * - **an email-shaped string** → `:email`, first, so an address whose local part looks like a
 *   Clerk id is masked whole. The local part takes every character of an unquoted address (RFC 5322's
 *   atom), so `o'brien@…` and `a!b#c@…` leave no fragment; a quoted local part (`"…"`, which
 *   `admissions_email_shape_check` would also store) or one over 64 characters can leave a prefix. 🔴 **Every quantifier is bounded** (64, 253, 63: the address limits): an
 *   unbounded run before a required `@` is quadratic, and this runs synchronously over every string
 *   of every event, a caller-chosen URL included (50,000 characters took 4.9 s; now milliseconds);
 * - **a Clerk user id** (`user_` and its base62 tail) → `:user`. ⚠️ `\b` before it, so a column
 *   name in a query's kept SQL (`"clerk_user_id"`) stays readable: inside a word, `_` is no
 *   boundary. A bare `user_id` is masked too, which costs a word and never an identity.
 */
const EMAIL_ANYWHERE =
  /[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,63}/g;
const CLERK_USER_ID_ANYWHERE = /\buser_[A-Za-z0-9]+/g;

export function maskIds<T>(value: T): T {
  return (
    typeof value === 'string'
      ? value
          .replace(UUID_ANYWHERE, ':id')
          .replace(EMAIL_ANYWHERE, ':email')
          .replace(CLERK_USER_ID_ANYWHERE, ':user')
      : value
  ) as T;
}

/**
 * A URL with its id masked and its query cut. ⚠️ **The query cut is a PRECAUTION, not a fix:** the
 * SDK already sends `request.url` through `filterUrlQuery` (`requestdata.js`), so the day page's
 * `?d=` never reached Sentry (verified in #498's review). It stays so that a path or a future
 * integration that writes a full URL cannot bring a query back.
 */
const URL_FIELDS = new Set(['url', 'from', 'to']);
function scrubUrl<T>(value: T): T {
  return (typeof value === 'string' ? maskIds(value).replace(/[?#][\s\S]*$/, '') : value) as T;
}

/**
 * Walk a plain object/array tree in place: delete every key named `params`, and cut the query params
 * off EVERY string it holds. Both halves matter — Sentry normalizes a logged error into an object whose
 * `params` key collapses to "[Array]" while its `message` and `stack` STRINGS still carry the values
 * (the console integration's breadcrumb `data.arguments`, for one).
 */
/** Deeper than Sentry's own `normalizeDepth`, so a normalized event is walked in full; the cap only
 *  bounds raw breadcrumb data, which arrives before normalization. */
const MAX_SCRUB_DEPTH = 20;

function scrubTree(node: unknown, seen = new Set<unknown>(), depth = 0): void {
  if (!node || typeof node !== 'object' || seen.has(node) || depth > MAX_SCRUB_DEPTH) return;
  seen.add(node);
  const record = node as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (VALUE_KEYS.has(key) && !Array.isArray(node)) {
      delete record[key];
      continue;
    }
    const value = record[key];
    if (typeof value === 'string') {
      // Write only when something changed: never touch a caller-owned object needlessly.
      const stripped = stripQueryParams(value);
      if (stripped !== value) record[key] = stripped;
    } else scrubTree(value, seen, depth + 1);
  }
}

/**
 * Strip credentials and PII from a Sentry event, in place-ish (returns the same object).
 * Exported separately from the config so it is unit-testable without booting the SDK.
 */
export function scrubSentryEvent<T extends Event>(event: T): T {
  // The one id sent on purpose (`reportScopeMiss`); every other id is masked below.
  const scopeMiss = event.contexts?.scope_miss as { resource?: unknown } | undefined;
  const deliberateId = scopeMiss?.resource;
  if (event.request) {
    // `cookies` is the SDK's parsed form; the raw `cookie` header is a SEPARATE copy — both go.
    delete event.request.cookies;
    if (event.request.headers) {
      for (const name of Object.keys(event.request.headers)) {
        if (DENIED_HEADERS.includes(name.toLowerCase())) delete event.request.headers[name];
      }
    }
    // A query string could carry a `from` redirect or future token; not worth the risk.
    delete event.request.query_string;
    // The request body: for a Server Action, its form fields (a weight, a movement name).
    delete event.request.data;
    // The page's address: its path names an athlete (see `maskIds`).
    event.request.url = scrubUrl(event.request.url);
  }
  // A transaction's name is the request path on some paths (`GET /p/<id>/…`).
  event.transaction = maskIds(event.transaction);
  for (const span of event.spans ?? []) span.description = maskIds(span.description);

  if (event.extra) {
    for (const key of Object.keys(event.extra)) {
      if (key.startsWith(FORM_DATA_EXTRA_PREFIX)) delete event.extra[key];
    }
  }

  // SEC-3: query params, wherever the message or an integration put them.
  for (const exception of event.exception?.values ?? []) {
    exception.value = stripQueryParams(exception.value);
    // Local variables captured per frame: a writer's locals hold the values it was writing.
    for (const frame of exception.stacktrace?.frames ?? []) delete frame.vars;
  }
  event.message = stripQueryParams(event.message);
  if (event.logentry) {
    event.logentry.message = stripQueryParams(event.logentry.message);
    scrubTree(event.logentry); // its own `params` are the message's format arguments — values too
  }
  for (const crumb of event.breadcrumbs ?? []) scrubBreadcrumb(crumb);
  scrubTree(event.extra);
  scrubTree(event.contexts);
  // A transaction's spans: Next records the error message as a span's status/description.
  scrubTree(event.spans);

  // 🔴 AUTH-1 1c-1 — the identified user never reaches Sentry.
  //
  // ⚠️ **Nothing populates `event.user` today, and an earlier version of this comment said Clerk did.**
  // Verified against the installed version rather than assumed, which is this file's own standard:
  // a recursive grep for `sentry` across the installed `@clerk/nextjs`'s `dist` returns ZERO hits
  // (last re-read at 7.10.10) — there is no Clerk→Sentry integration. What WOULD populate it is a
  // `Sentry.setUser` call, which nothing in this repo makes yet. So this closes the path BEFORE
  // anything can take it, rather than cleaning up after something that already does — and that
  // distinction matters, because a future reader who believes the scrub is already load-bearing
  // might relax `SENTRY_DATA_COLLECTION.userInfo` on the strength of it.
  //
  // When it is populated, the default payload is an id, an email and an IP. Email is the one piece of adult personal data
  // this app deliberately does NOT hold (`data-inventory.md` §7: it lives in Clerk, which is the
  // point of using Clerk) — so letting Sentry collect it would reintroduce, in the error pipeline,
  // exactly what the schema was designed to avoid.
  //
  // ⚠️ Deleted rather than masked: a masked field is still a field somebody can decide to unmask.
  // `contexts.user` is deleted too, because the SDK writes the same object in both places on some
  // paths and scrubbing one would leave the other.
  //
  // This lands in 1c-1, BEFORE any session exists, so there is no window in which an identified
  // event could be sent. `tags.scope_outcome` is unaffected — the observability this app does want,
  // and it names no one. (This said `householdId` too; nothing sends one.)
  delete event.user;
  if (event.contexts) delete event.contexts.user;

  // Contexts can carry a duplicate of the request under `contexts.request` on some paths.
  const requestContext = event.contexts?.request;
  if (requestContext) {
    delete requestContext.cookies;
    if (typeof requestContext.url === 'string') requestContext.url = scrubUrl(requestContext.url);
    const headers = requestContext.headers;
    if (headers && typeof headers === 'object') {
      for (const name of Object.keys(headers as Record<string, unknown>)) {
        if (DENIED_HEADERS.includes(name.toLowerCase())) {
          delete (headers as Record<string, unknown>)[name];
        }
      }
    }
  }

  // Only a well-formed UUID is put back: anything else stays scrubbed, whatever a caller passed.
  if (scopeMiss && typeof deliberateId === 'string' && UUID_EXACT.test(deliberateId)) {
    scopeMiss.resource = deliberateId;
  }

  return event;
}

/**
 * Scrub one breadcrumb in place. A `console` breadcrumb's `data.arguments` is the logged value itself —
 * Next logs a failed action with `console.error(err)` — so it is dropped outright (its `message` is
 * kept, stripped); everything else is walked.
 */
function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb {
  crumb.message = stripQueryParams(crumb.message);
  if (crumb.data) {
    for (const key of URL_FIELDS) {
      if (typeof crumb.data[key] === 'string') crumb.data[key] = scrubUrl(crumb.data[key]);
    }
  }
  if (crumb.category === 'console' && crumb.data) delete crumb.data.arguments;
  scrubTree(crumb.data);
  return crumb;
}

/** `beforeBreadcrumb` hook — scrubs at record time, before a breadcrumb can ride along on ANY event. */
export function beforeBreadcrumbScrubbed(breadcrumb: Breadcrumb): Breadcrumb | null {
  // Breadcrumb data is RAW (not yet normalized): a frozen object or a throwing getter would throw here,
  // and `addBreadcrumb` does not catch. Fail closed — drop the breadcrumb rather than keep it unscrubbed.
  // (A live Error's non-enumerable message/stack is missed here but re-walked, normalized, in beforeSend.)
  try {
    return scrubBreadcrumb(breadcrumb);
  } catch {
    return null;
  }
}

/**
 * `beforeSendLog` hook (Sentry logs). Inert until `enableLogs` is turned on (AGENTS.md → Observability
 * plans it), wired now so turning logs on cannot reopen SEC-3.
 */
export function beforeSendLogScrubbed(log: Log): Log {
  log.message = stripQueryParams(log.message);
  scrubTree(log.attributes);
  return log;
}

/** `beforeSend` hook (errors). Kept as a named export so the config reads declaratively. The SDK passes
 *  an `EventHint` second argument; it is deliberately not in the signature — a function of lower arity is
 *  assignable, and naming an unused parameter only invites a lint suppression. */
export function beforeSendScrubbed(event: ErrorEvent): ErrorEvent {
  return scrubSentryEvent(event);
}

/**
 * `beforeSendTransaction` hook (performance). Same scrubbing — a transaction carries request data too.
 *
 * GENERIC on purpose: the SDK types this hook as `(event: TransactionEvent, …) => TransactionEvent`,
 * which is narrower than `Event`. `TransactionEvent` is exported from `@sentry/core` — a TRANSITIVE
 * dependency — and reaching across that boundary to import a type would couple us to the SDK's internal
 * package layout. Inferring `T` at the call site satisfies the signature with no such import.
 */
export function beforeSendTransactionScrubbed<T extends Event>(event: T): T {
  return scrubSentryEvent(event);
}
