import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WEB_DIR } from './source-scan';

/**
 * Next.js's own usage reporting stays off (`next.config.ts`, first statement). Two halves, since
 * either can break alone: loading the config the way `next build` does sets the variable, and the
 * installed Next's collector reads it as "off".
 *
 * Nothing is sent: a collector is only built and asked whether it is on, never given an event.
 * `skipNotify` keeps it from printing or saving its first-run notice.
 *
 * ⚠️ Not covered: that Next loads the config before it builds its collector. That order is read from
 * the source, with line numbers in `next.config.ts`'s comment.
 */
const OPT_OUT = 'NEXT_TELEMETRY_DISABLED';

describe("Next.js's own telemetry", () => {
  let buildDir: string;
  let before: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Loading a config also reads the `.env*` files into `process.env`, so all of it is restored.
    before = { ...process.env };
    buildDir = mkdtempSync(join(tmpdir(), 'next-telemetry-'));
    // On CI, Next reads the saved on/off setting from the working folder and keeps the rest in the
    // build folder, never the home folder, where this machine's own `next telemetry` setting would
    // decide the answer. `isOn` points both at one temporary folder.
    process.env.CI = 'true';
    // A shell or CI job that already sets it would hide a config that no longer does.
    delete process.env[OPT_OUT];
  });

  afterEach(() => {
    for (const name of Object.keys(process.env)) if (!(name in before)) delete process.env[name];
    Object.assign(process.env, before);
    rmSync(buildDir, { recursive: true, force: true });
  });

  it('is off once Next has loaded next.config.ts, and on without it', async () => {
    // Imported here, not above: Next reads CI as its modules load.
    const { Telemetry } = await import('next/dist/telemetry/storage');
    const { default: loadConfig } = await import('next/dist/server/config');
    const { PHASE_PRODUCTION_BUILD } = await import('next/constants');
    const isOn = () => {
      const cwd = vi.spyOn(process, 'cwd').mockReturnValue(buildDir);
      const { isEnabled } = new Telemetry({ distDir: buildDir, skipNotify: true });
      cwd.mockRestore();
      return isEnabled;
    };

    // Without the variable it is on: otherwise "off" below would prove nothing.
    expect(isOn()).toBe(true);

    await loadConfig(PHASE_PRODUCTION_BUILD, WEB_DIR, { silent: true });

    expect(process.env[OPT_OUT]).toBe('1');
    expect(isOn()).toBe(false);
    // The first load of Next's compiler after an install took up to 4.7s here; later ones, 0.3s.
  }, 30_000);
});
