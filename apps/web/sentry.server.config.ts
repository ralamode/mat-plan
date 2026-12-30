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
 * Sentry — Node runtime (V1-14a; ADR-0001 schedules error monitoring for V1-14).
 *
 * Loaded by `instrumentation.ts`'s `register()`, i.e. server-side only, so importing `@/lib/env` is
 * safe here: the `server-only` guard trips in a CLIENT bundle, which this never enters. That keeps the
 * "app code reads process.env only in lib/env.ts" rule intact; `instrumentation.ts` names what is
 * outside it.
 *
 * NO DSN => `Sentry.init` is a no-op and the app behaves exactly as before. That is the normal state
 * locally and in CI, by design.
 */
Sentry.init({
  dsn: env.SENTRY_DSN,

  // PII: Sentry 11's `dataCollection` defaults every field to ON (request bodies, headers, cookies,
  // DB query data, frame locals), so it is set explicitly, field by field. The scrubber below is the
  // second line (both unit-tested in lib/sentry-scrub.test.ts), plus never passing `headers`/`formData`
  // to `withServerActionInstrumentation`.
  dataCollection: SENTRY_DATA_COLLECTION,
  beforeSend: beforeSendScrubbed,
  beforeSendTransaction: beforeSendTransactionScrubbed,
  beforeBreadcrumb: beforeBreadcrumbScrubbed,
  beforeSendLog: beforeSendLogScrubbed,

  // Errors only for now. Tracing/replay/Web-Vitals are later ADR-0001 phases; sampling them here would
  // add cost and noise before anyone is reading the dashboard.
  tracesSampleRate: 0,
  // The rate alone does not hold: Sentry takes the sampling decision in a request's own trace headers
  // before it reads the rate, so a visitor could switch tracing on. It asks a sampler first.
  // Pinned with the real SDK in sentry-tracing-off.test.ts.
  tracesSampler: () => 0,
  // Sentry 11 streams spans by default and then ignores `beforeSendTransaction`. This keeps that
  // scrubber in the path if tracing is ever turned on. It masks ids in a trace, not query strings:
  // cut those too before turning tracing on.
  traceLifecycle: 'static',

  // Quieter local runs; a DSN is normally absent locally anyway.
  debug: false,
});
