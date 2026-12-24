import * as Sentry from '@sentry/nextjs';

import { env } from '@/lib/env';
import {
  beforeBreadcrumbScrubbed,
  beforeSendLogScrubbed,
  beforeSendScrubbed,
  beforeSendTransactionScrubbed,
  SENTRY_DATA_COLLECTION,
} from '@/lib/sentry-scrub';

/**
 * Sentry — Edge runtime (V1-14a).
 *
 * A fallback: nothing in this app runs on the edge runtime today. Every route runs on Node (pg needs
 * it), and so does `proxy.ts`: since Next 16 a proxy always runs on Node. Kept, with the same
 * scrubbing as the server config, because `instrumentation.ts` loads it if a route ever runs on the
 * edge, and an unconfigured runtime would silently drop that route's errors.
 *
 * ⚠️ **An error thrown in `proxy.ts` reaches Sentry through neither config.** Next 16.5.2 looks for
 * `onRequestError` only among its edge modules when a proxy throws, so on Node the hook never runs.
 */
Sentry.init({
  dsn: env.SENTRY_DSN,
  dataCollection: SENTRY_DATA_COLLECTION,
  beforeSend: beforeSendScrubbed,
  beforeSendTransaction: beforeSendTransactionScrubbed,
  beforeBreadcrumb: beforeBreadcrumbScrubbed,
  beforeSendLog: beforeSendLogScrubbed,
  tracesSampleRate: 0,
  tracesSampler: () => 0, // A request's trace headers outrank the rate alone; see sentry.server.config.ts.
  traceLifecycle: 'static', // Without it, `beforeSendTransaction` above is ignored.
  debug: false,
});
