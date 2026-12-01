import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, titleDiagnostics, watchTitle } from './a11y-checks';

/**
 * The `document-title` diagnostic in `a11y-checks.ts`, shown firing on a planted missing title, and
 * shown NOT changing a scan's outcome. `setContent` pages: no server, no athlete, no database.
 */
test.describe('the document-title diagnostic', () => {
  test('names where a title sits, and records it leaving', async ({ page }) => {
    await page.setContent(
      '<html lang="en"><head></head><body><title>Streamed</title><main>x</main></body></html>',
    );
    await watchTitle(page);
    let d = await titleDiagnostics(page);
    expect(d.documentTitle).toBe('Streamed');
    expect(d.titles).toEqual(['BODY: "Streamed"']);
    expect(d.changes).toEqual([]);

    // A change, then a second scan's watch: it must keep the record, not start a new one.
    await page.evaluate(() => document.head.append(document.createElement('meta')));
    await watchTitle(page);

    // Plant the defect: the title leaves the document.
    await page.evaluate(() => document.querySelector('title')!.remove());
    d = await titleDiagnostics(page);
    expect(d.documentTitle).toBe('');
    expect(d.titles).toEqual([]);
    expect(d.changes).toEqual([
      expect.stringMatching(/^\d+ms \+ META into HEAD$/),
      expect.stringMatching(/^\d+ms - TITLE="Streamed" from BODY$/),
    ]);
  });

  test('fires on a scan that finds no title, and the scan still fails exactly as before', async ({
    page,
  }) => {
    const printed: string[] = [];
    const log = console.log;
    console.log = (...args: unknown[]) => void printed.push(args.join(' '));
    try {
      await page.setContent(
        '<html lang="en"><head><title>Here</title></head><body><main><h1>x</h1></main></body></html>',
      );
      await expectNoAxeViolations(page, 'with a title'); // green, and installs the record
      await page.evaluate(() => document.querySelector('title')!.remove());
      await expect(expectNoAxeViolations(page, 'planted')).rejects.toThrow(/document-title/);
    } finally {
      console.log = log;
    }
    expect(printed).toHaveLength(1);
    expect(printed[0]).toMatch(/^planted: document-title diagnostics /);
    expect(printed[0]).toContain('TITLE=\\"Here\\" from HEAD');
  });

  test('cannot fail a run by itself: a closed page gives a note, not an error', async ({
    page,
  }) => {
    await page.close();
    await watchTitle(page);
    expect((await titleDiagnostics(page)).changes[0]).toMatch(/^diagnostics unavailable/);
  });
});
