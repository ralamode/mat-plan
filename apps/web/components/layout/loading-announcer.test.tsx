// @vitest-environment jsdom
import { globSync } from 'node:fs';

import { act, cleanup, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LOADING_LABEL } from '@/lib/constants';
import { WEB_DIR } from '@/test/source-scan';

import PickerLoading from '@/app/p/loading';
import NewAthleteLoading from '@/app/p/new/loading';
import DayLoading from '@/app/p/[profileId]/loading';
import ProgramsLoading from '@/app/programs/loading';
import SettingsLoading from '@/app/settings/loading';
import CustomItemsLoading from '@/app/settings/movements/loading';

import { LOADING_ANNOUNCE_DELAY_MS, LoadingAnnouncer, LoadingStatus } from './loading-announcer';

/**
 * A slow page is announced once, from the root layout's region; a fast one says nothing extra.
 *
 * The region is read by role: `getByRole('status')` is the one live region these renders hold.
 */
vi.mock('next/navigation', () => ({
  useParams: () => ({}),
  usePathname: () => '/p',
  useSearchParams: () => new URLSearchParams(),
}));

const region = () => screen.getByRole('status');

/**
 * Every Suspense fallback, by its path under apps/web. #992 listed the three it converted by hand, and
 * the programs pages' fallback, never in the list, stayed silent; the test below now fails when a
 * `loading.tsx` exists that this table does not name.
 */
const FALLBACKS = {
  'app/p/loading.tsx': PickerLoading,
  'app/p/new/loading.tsx': NewAthleteLoading,
  'app/p/[profileId]/loading.tsx': DayLoading,
  'app/programs/loading.tsx': ProgramsLoading,
  'app/settings/loading.tsx': SettingsLoading,
  'app/settings/movements/loading.tsx': CustomItemsLoading,
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the loading announcement', () => {
  it('the region is server-rendered empty, so the first text it gets is a change', () => {
    const html = renderToString(<LoadingAnnouncer />);
    expect(html).toContain('role="status"');
    expect(html).not.toContain(LOADING_LABEL);
  });

  it('a fallback that leaves before the delay is never announced', () => {
    render(<LoadingAnnouncer />);
    const fallback = render(<LoadingStatus />);
    act(() => vi.advanceTimersByTime(LOADING_ANNOUNCE_DELAY_MS - 1));
    expect(region().textContent).toBe('');
    fallback.unmount();
    act(() => vi.advanceTimersByTime(LOADING_ANNOUNCE_DELAY_MS));
    expect(region().textContent).toBe('');
  });

  it('a fallback still showing at the delay is announced, and the region empties when it leaves', () => {
    render(<LoadingAnnouncer />);
    const fallback = render(<LoadingStatus />);
    act(() => vi.advanceTimersByTime(LOADING_ANNOUNCE_DELAY_MS));
    expect(region().textContent).toBe(LOADING_LABEL);
    fallback.unmount();
    expect(region().textContent).toBe('');
  });

  it('a second slow load is announced again, because the region was emptied in between', () => {
    render(<LoadingAnnouncer />);
    const first = render(<LoadingStatus />);
    act(() => vi.advanceTimersByTime(LOADING_ANNOUNCE_DELAY_MS));
    first.unmount();
    expect(region().textContent).toBe('');
    const second = render(<LoadingStatus />);
    act(() => vi.advanceTimersByTime(LOADING_ANNOUNCE_DELAY_MS));
    expect(region().textContent).toBe(LOADING_LABEL);
    second.unmount();
  });

  it('two slow fallbacks: the first to leave does not empty the region while the other shows', () => {
    render(<LoadingAnnouncer />);
    const outer = render(<LoadingStatus />);
    const inner = render(<LoadingStatus />);
    act(() => vi.advanceTimersByTime(LOADING_ANNOUNCE_DELAY_MS));
    inner.unmount();
    expect(region().textContent).toBe(LOADING_LABEL);
    outer.unmount();
    expect(region().textContent).toBe('');
  });

  it('a fallback on a full page load, while the document is still parsing, is never announced', () => {
    const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
    try {
      render(<LoadingAnnouncer />);
      render(<LoadingStatus />);
      act(() => vi.advanceTimersByTime(LOADING_ANNOUNCE_DELAY_MS));
      expect(region().textContent).toBe('');
    } finally {
      readyState.mockRestore();
    }
  });

  it('the fallback keeps its own "Loading…" text for a reader moving through the skeleton', () => {
    render(<LoadingStatus />);
    expect(screen.getByText(LOADING_LABEL).className).toBe('sr-only');
  });

  it('every loading.tsx under app/ is in FALLBACKS', () => {
    const onDisk = globSync('app/**/loading.{tsx,ts,jsx,js}', { cwd: WEB_DIR }).sort();
    expect(onDisk).toEqual(Object.keys(FALLBACKS).sort());
  });

  it.each(Object.entries(FALLBACKS))('%s reaches the region when it is slow', (_, Fallback) => {
    render(<LoadingAnnouncer />);
    const fallback = render(<Fallback />);
    act(() => vi.advanceTimersByTime(LOADING_ANNOUNCE_DELAY_MS));
    expect(region().textContent).toBe(LOADING_LABEL);
    fallback.unmount();
    expect(region().textContent).toBe('');
  });
});
