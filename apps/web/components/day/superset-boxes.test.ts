import { yesterdayEditedAfterLogging } from '@mat-plan/shared/program/fixtures';
import { describe, expect, it } from 'vitest';

import { boxesAfter, NO_BOXES, runsOf, type ShownItem } from './superset-boxes';

const [ITEM] = yesterdayEditedAfterLogging.workouts[0]!.items;

/** Items written as "A:g1 B:g1 C": a key, and its superset's group when it is in one. */
const day = (text: string): ShownItem[] =>
  text.split(' ').map((part) => {
    const [key, group] = part.split(':') as [string, string?];
    return { key, item: { ...ITEM!, superset: group ? { group, order: 1 } : null } };
  });

/** The boxes after each day in turn, the last one drawn: "[A B] C". */
function drawn(...days: string[]): string {
  const boxes = days.reduce((before, text) => boxesAfter(before, day(text)), NO_BOXES);
  return runsOf(day(days.at(-1)!), boxes)
    .map(({ box, cards }) => {
      const keys = cards.map((c) => c.key).join(' ');
      return box === null ? keys : `[${keys}]`;
    })
    .join(' ');
}
/** The box each card is in after each day. */
function boxOf(key: string, ...days: string[]): (string | undefined)[] {
  let boxes = NO_BOXES;
  return days.map((text) => (boxes = boxesAfter(boxes, day(text))).of.get(key));
}

describe('the box a card sits in', () => {
  it('is drawn round neighbours of one superset, and round nothing else', () => {
    expect(drawn('A:g1 B:g1 C D:g2 E:g2')).toBe('[A B] C [D E]');
    expect(drawn('A:g1 B:g1 C:g2 D:g2')).toBe('[A B] [C D]');
    expect(drawn('A B')).toBe('A B');
  });

  it.each([
    ['one of a pair goes', 'A:g1 B:g1 C', 'B C', '[B] C'],
    ['a pair is unlinked', 'A:g1 B:g1 C', 'A B C', '[A B] C'],
    ['a pair is unlinked and linked again under a new group', 'A:g1 B:g1', 'A:g2 B:g2', '[A B]'],
    ['the first of three moves above another card', 'Z A:a B:a C:a', 'A Z B:a C:a', 'A Z [B C]'],
    ['the first of a pair leaves and the next card joins', 'A:g1 B:g1 C', 'A B:g1 C:g1', 'A [B C]'],
    [
      'a card of another superset joins',
      'A:a B:a C:b D:b E:b',
      'C:a A:a B:a D:b E:b',
      '[C A B] [D E]',
    ],
    ['a card joins from above', 'A:g1 B:g1', 'C:g1 A:g1 B:g1', '[C A B]'],
  ])('%s: the cards that stay keep their box', (_, before, after, shown) => {
    expect(drawn(before, after)).toBe(shown);
    const [was, is] = boxOf('B', before, after);
    expect(was).toBeDefined();
    expect(is).toBe(was);
  });

  it('a card joining from another superset leaves that one its box too', () => {
    const [was, is] = boxOf('D', 'A:a B:a C:b D:b E:b', 'C:a A:a B:a D:b E:b');
    expect(is).toBe(was);
  });

  it('never holds a superset together with a card that is in none', () => {
    expect(drawn('A:g1 B:g1 C', 'A B:g2 C:g2')).toBe('A [B C]');
    expect(drawn('A:g1 B:g1 C', 'A:g2 C:g2 B')).toBe('[A C] B');
  });

  it('never holds two supersets: four cards unlinked in the middle', () => {
    const [before, after] = ['A:g1 B:g1 C:g1 D:g1', 'A:g1 B:g1 C:g2 D:g2'];
    expect(drawn(before!, after!)).toBe('[A B] [C D]');
  });

  it('never holds a pair moved apart', () => {
    expect(drawn('A:g1 B:g1 C', 'A C B')).toBe('[A] C B');
  });

  it('a new pair given the freed group key has a box of its own', () => {
    const days = ['A:g1 B:g1 C D', 'A B C:g1 D:g1'];
    expect(drawn(...days)).toBe('[A B] [C D]');
    expect(boxOf('C', ...days)[1]).not.toBe(boxOf('A', ...days)[1]);
  });

  it('goes with its last card, and its name is not used again', () => {
    const days = ['A:g1 B:g1 C D', 'C D', 'C:g1 D:g1'];
    expect(drawn(days[0]!, days[1]!)).toBe('C D');
    expect(boxOf('C', ...days)[2]).not.toBe(boxOf('A', ...days)[0]);
  });
});
