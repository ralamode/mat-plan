'use client';

import { useEffect, useId, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { NAME_WRAP_CLASS } from '@/lib/constants';
import { cn } from '@/lib/utils';

import { DAY_COPY } from './day-copy';
import type { MoveLineView } from './use-move-toast';

/**
 * **The line after a move, with Move back** (P2; chunk 3a L1-3b; the prototype's `changeLine`,
 * rendered above the moved-away lines as there). The shared Undo line's shape
 * (`components/undo-line.tsx`): static visible text, not a live region, no timer, `aria-disabled`
 * while sending. Its button reads "Move back", not "Undo", so it is its own component.
 *
 * 🔴 **Focus comes here after every answer that changes the line**, from an effect once the text
 * has rendered: the card the sheet opened from has left the day, and a Move back that lands or is
 * refused unmounts its own button, so focus would fall to `<body>`. The wrapper is a named group
 * (`role="group"` + `aria-labelledby`, as `Callout`), which a focused bare `tabIndex={-1}` div is
 * not. Not the button, unlike Settings' Undo: a move home's Move back arrives only with the
 * re-read, after focus has moved, and an Enter held from the sheet's Move would fire it.
 */
export function MoveBackLine({ line }: { line: MoveLineView }) {
  const ref = useRef<HTMLDivElement>(null);
  const textId = useId();
  const { text, focus, backTo, pending, moveBack } = line;

  useEffect(() => {
    ref.current?.focus();
  }, [focus]);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-labelledby={textId}
      className="focus-visible:ring-ring flex scroll-mt-4 flex-wrap items-center gap-3 rounded-lg outline-none focus-visible:ring-3"
    >
      <p id={textId} className={cn('text-muted-foreground max-w-prose text-sm', NAME_WRAP_CLASS)}>
        {text}
      </p>
      {backTo ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={DAY_COPY.moveBackLabel(backTo)}
          aria-describedby={textId}
          aria-disabled={pending || undefined}
          onClick={() => {
            if (pending) return;
            moveBack();
          }}
        >
          {DAY_COPY.moveBack}
        </Button>
      ) : null}
    </div>
  );
}
