// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { NOTICE_BLOCKS } from '@/lib/privacy/notice-content';
import { inlineText } from '@/lib/privacy/notice-model';

import { NOTICE_CONTACT_ID, NoticeArticle, noticeHeadingId } from './notice-article';

afterEach(cleanup);

const text = (s: string) => [{ k: 'text', text: s }] as const;

describe('noticeHeadingId follows GitHub’s heading-anchor rule', () => {
  it.each([
    ['Asking for anything', 'asking-for-anything'],
    ['What changed on 12 December 2026', 'what-changed-on-12-december-2026'],
    // Punctuation is dropped, not turned into a hyphen, so the site and GitHub agree.
    ['Children’s data', 'childrens-data'],
    ['Who it reaches — and why', 'who-it-reaches--and-why'],
    ['Step 2: sign-in', 'step-2-sign-in'],
  ])('%s → %s', (heading, id) => {
    expect(noticeHeadingId(text(heading))).toBe(id);
  });

  it('reads the text inside emphasis and links', () => {
    expect(
      noticeHeadingId([
        { k: 'strong', children: text('Getting') },
        { k: 'text', text: ' your ' },
        { k: 'link', href: '#', children: text('data out') },
      ]),
    ).toBe('getting-your-data-out');
  });
});

describe('every section of the notice can be linked to', () => {
  const h2s = NOTICE_BLOCKS.flatMap((b) => (b.k === 'h2' ? [b] : []));
  const ids = h2s.map((b) => noticeHeadingId(b.children));

  it('finds the sections (an empty list would pass everything below)', () => {
    expect(h2s.length).toBeGreaterThan(5);
  });

  it('gives each h2 its own id', () => {
    const repeated = ids.filter((id, i) => ids.indexOf(id) !== i);
    // A second `##` heading with the same words would make two sections share one link.
    expect(
      repeated,
      'two `##` headings in docs/privacy/notice.md share an anchor: rename one',
    ).toEqual([]);
  });

  it('keeps the section the Help link and the tester guide open at', () => {
    const contact = h2s.find((b) => noticeHeadingId(b.children) === NOTICE_CONTACT_ID);
    expect(
      contact && inlineText(contact.children),
      `no \`##\` heading in docs/privacy/notice.md has the anchor #${NOTICE_CONTACT_ID}; the Help link and the tester guide point at it`,
    ).toBe('Asking for anything');
  });

  it('renders the id on the page’s h2', () => {
    render(<NoticeArticle />);
    const rendered = screen.getAllByRole('heading', { level: 2 }).map((h) => h.id);
    expect(rendered).toEqual(ids);
    expect(screen.getByRole('heading', { level: 2, name: 'Asking for anything' }).id).toBe(
      NOTICE_CONTACT_ID,
    );
  });
});
