'use client';

import { useCallback, useRef, useState } from 'react';

import { Announcer } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { NAME_WRAP_CLASS } from '@/lib/constants';
import { cn } from '@/lib/utils';

import { PENDING_CLASS } from './builder-text';

export type StatusTone = 'status' | 'alert';

/**
 * A button that rides the status line (BETA1-G1 P2b: Move back). `key` names the thing it acts on:
 * a report that passes an action with the same `key` keeps the button's DOM node, and its focus.
 */
export type StatusAction = {
  key: string;
  label: string;
  name: string;
  pendingLabel: string;
  pendingName: string;
  run(): Promise<void>;
};

export type Status = {
  message: string;
  tone: StatusTone;
  /** Said after the message, in the same live region, and not shown (P2b's pointer to the button). */
  spoken?: string;
  action?: StatusAction;
  /**
   * The report this line came from (`useStatusLine`'s count). The line's nodes are keyed by it, so
   * each report's are new nodes, and read, even if React batches the clear with the line. Only
   * `useStatusLine` builds a status: one built by hand without it gets fixed keys.
   */
  report?: number;
};

/** How a screen reports: `report('')` clears; an action rides the line until the next report. */
export type Report = (
  message: string,
  tone?: StatusTone,
  action?: StatusAction,
  spoken?: string,
) => void;

/**
 * A screen's one status line (FAM-1 lane B): the program page's, and the workout editor's in its
 * save bar. `report('')` clears it.
 *
 * Cleared first and set a frame later, so the banner blinks when the same message comes twice. The
 * blink is not what gets it announced twice: after an `await`, the frame can run before React
 * commits the clear, and then nothing blinks (`StatusLine`'s keys announce it either way). **The action is set in both updates** (P2b): the cleared frame already carries
 * it, so a report that passes the same action `key` again keeps its button mounted across the
 * blink, and any report without one removes it.
 *
 * `seq()` counts reports, raised at the top of `report` (before the clear, never in the frame
 * callback), so a line that waits (a first move's) can tell whether anything was said after it.
 */
export function useStatusLine() {
  const [status, setStatus] = useState<Status>({ message: '', tone: 'status' });
  const count = useRef(0);
  const report = useCallback<Report>((message, tone = 'status', action, spoken) => {
    const mine = ++count.current;
    setStatus(
      action ? { message: '', tone, action, report: mine } : { message: '', tone, report: mine },
    );
    if (message)
      requestAnimationFrame(() => {
        // A later report (a clear included) wins: never bring back a line, or its button, after it.
        if (count.current !== mine) return;
        setStatus({
          message,
          tone,
          report: mine,
          ...(spoken ? { spoken } : {}),
          ...(action ? { action } : {}),
        });
      });
  }, []);
  const seq = useCallback(() => count.current, []);
  return { status, report, seq };
}

/** The prototype's banner, once there is a message. Names in it may be long. */
const BANNER_CLASS = `rounded-lg px-3 py-2 text-sm font-medium ${NAME_WRAP_CLASS}`;

/**
 * Hides a spoken suffix's node (the region's second `span`, which carries its own leading space)
 * from sight only: it stays in the accessibility tree, so a swipe reads it after the line.
 */
const POINTER_HIDDEN = '[&>span+span]:sr-only';

/**
 * The line itself: a polite `Announcer` and a `role="alert"`, both always mounted and with no
 * height while empty (as `Announcer` asks). A refusal the person must act on is the alert.
 *
 * **Each report's text is a new node**, keyed by `status.report`, so the same words twice are read
 * twice (Take off failing again). The regions themselves are never keyed: one that mounts with its
 * text is silent. An idle region has no nodes, so a report in one tone leaves the other untouched.
 *
 * **A spoken suffix** (`status.spoken`): the live region takes `Announcer`'s `messages` form, the
 * line and the pointer as two nodes, and stays the visible banner, its second node `sr-only`
 * (`POINTER_HIDDEN`). One region, one announcement; a sighted parent sees the line without the
 * pointer, and a finger on the line hears it (no `aria-hidden` twin, Tech-Debt "The bar's visible
 * Move back line is aria-hidden").
 */
export function StatusLine({
  status,
  alertId,
  className = 'contents',
}: {
  status: Status;
  alertId?: string;
  /**
   * The box around the two regions. `contents` (the default) leaves them as their parent's own
   * children, as on the program page; the editor's save bar gives them one line's height.
   */
  className?: string;
}) {
  const shown = (tone: StatusTone) => (status.tone === tone ? status.message : '');
  const line = shown('status');
  const spoken = line && status.spoken ? status.spoken : '';
  const banner = line ? `${BANNER_CLASS} bg-muted` : 'h-0';
  // Two keys a report, so a line never takes the last report's pointer's.
  const key = 2 * (status.report ?? 0);
  return (
    <div className={cn('flex flex-col', className)}>
      <Announcer
        messages={[
          ...(line ? [{ key, text: line }] : []),
          ...(spoken ? [{ key: key + 1, text: spoken }] : []),
        ]}
        className={spoken ? `${banner} ${POINTER_HIDDEN}` : banner}
      />
      <p
        id={alertId}
        role="alert"
        // Body text on the tint: the destructive red on it measured 3.97:1, under AA. The red
        // border carries the signal.
        className={
          shown('alert') ? `${BANNER_CLASS} border-destructive bg-destructive/10 border` : 'h-0'
        }
      >
        {shown('alert') ? <span key={status.report}>{shown('alert')}</span> : null}
      </p>
    </div>
  );
}

/**
 * The bar's button (P2b). An `inFlight` ref stops a second tap (`aria-disabled` does not stop a
 * click); `min-w-28` keeps the line from reflowing when the label turns to "Moving back…".
 */
export function StatusActionButton({ action }: { action: StatusAction }) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  async function tap() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    try {
      await action.run();
    } finally {
      // Both wait a frame: an answer that drops the button reports in a frame it queued before
      // `run` resolved (Move back's focus-then-report), so the button leaves still pending instead
      // of saying its label again for a frame. Until then a tap is ignored, as `aria-disabled`
      // says; a kept button (a retry) is live again in the frame its alert is set.
      requestAnimationFrame(() => {
        inFlight.current = false;
        setPending(false);
      });
    }
  }
  return (
    <Button
      type="button"
      variant="outline"
      className={cn('min-w-28 shrink-0', PENDING_CLASS)}
      aria-label={pending ? action.pendingName : action.name}
      aria-disabled={pending || undefined}
      onClick={tap}
    >
      {pending ? action.pendingLabel : action.label}
    </Button>
  );
}
