import type * as SentrySdk from '@sentry/nextjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Sentry is for errors only, and a visitor must not be able to change that. Each runtime config's own
 * options go into the real SDK, with a transport that records what would be sent: nothing leaves the
 * machine. Both configs run on the Node build here; the sampling decision is in the shared core.
 * It reads the items sent, not the envelope's own header, which no hook of ours sees.
 */
type InitOptions = NonNullable<Parameters<typeof SentrySdk.init>[0]>;
type Send = ReturnType<NonNullable<SentrySdk.NodeOptions['transport']>>['send'];

const init = vi.hoisted(() => vi.fn<(options: InitOptions) => void>());
vi.mock('@sentry/nextjs', async (importActual) => ({
  ...(await importActual<typeof SentrySdk>()),
  init,
}));
vi.mock('@/lib/env', () => ({ env: { SENTRY_DSN: 'https://key@sentry.invalid/1' } }));

/** A caller's headers that say "this trace is sampled". */
const SAMPLED_TRACE = {
  sentryTrace: '0123456789abcdef0123456789abcdef-0123456789abcdef-1',
  baggage:
    'sentry-trace_id=0123456789abcdef0123456789abcdef,sentry-sampled=true,sentry-sample_rate=1',
};

/** What a request to an athlete's page would put in a trace: made-up id. */
const ATHLETE_ID = '01890a5d-ac96-774b-bcce-b302099a8057';
const PATH = `/p/${ATHLETE_ID}`;

/**
 * The SDK's own counts, sent with or without tracing: `client_report` is what it dropped, `session` is
 * this process's health (a random id, times, an error count, the release).
 */
const COUNTS = ['client_report', 'session'];

const kindsOf = (sent: { type: string }[]) =>
  sent
    .map((item) => item.type)
    .filter((type) => !COUNTS.includes(type))
    .sort();

/** What Sentry would send for one request to that page that also reports an error. */
async function sentFor(options: InitOptions, trace: typeof SAMPLED_TRACE) {
  const Sentry = await vi.importActual<typeof SentrySdk>('@sentry/nextjs');
  const sent: { type: string; body: string }[] = [];
  Sentry.getCurrentScope().setClient(undefined);
  Sentry.init({
    ...options,
    // Vercel and CI give the SDK a release from the commit id; set one so a laptop behaves the same.
    release: 'test',
    transport: () => ({
      send: (envelope: Parameters<Send>[0]) => {
        for (const [header, body] of envelope[1])
          sent.push({ type: String(header.type), body: JSON.stringify(body) });
        return Promise.resolve({});
      },
      flush: () => Promise.resolve(true),
    }),
  });
  Sentry.continueTrace(trace, () =>
    Sentry.startSpan({ name: `GET ${PATH}`, attributes: { 'http.target': PATH } }, () =>
      Sentry.captureException(new Error('probe')),
    ),
  );
  await Sentry.close(2000);
  return sent;
}

describe.each([
  ['server', () => import('./sentry.server.config')],
  ['edge', () => import('./sentry.edge.config')],
])('sentry.%s.config', (_runtime, load) => {
  let options: InitOptions;

  beforeEach(async () => {
    vi.resetModules();
    init.mockClear();
    // The real init sets this one; stubbing it first lets afterEach restore it.
    vi.stubEnv('NEXT_OTEL_FETCH_DISABLED', '1');
    await load();
    options = init.mock.calls[0]![0];
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sends the error and no performance trace, whatever a request's trace headers say", async () => {
    const sent = await sentFor(options, SAMPLED_TRACE);
    expect(kindsOf(sent)).toEqual(['event']);
    expect(JSON.stringify(sent)).not.toContain(ATHLETE_ID);
  });

  it('needs the sampler for that, and still masks ids in a trace if the sampler goes', async () => {
    expect(options.tracesSampleRate).toBe(0);
    const sent = await sentFor({ ...options, tracesSampler: undefined }, SAMPLED_TRACE);
    expect(kindsOf(sent)).toEqual(['event', 'transaction']);
    expect(JSON.stringify(sent)).not.toContain(ATHLETE_ID);
  });
});
