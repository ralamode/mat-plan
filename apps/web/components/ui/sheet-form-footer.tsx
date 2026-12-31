'use client';

import { useEffect, useState, type ReactNode, type Ref } from 'react';

import { Announcer } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { AMEND_COPY, NAME_WRAP_CLASS } from '@/lib/constants';
import { cn } from '@/lib/utils';

/**
 * How long the same message must stand after a submit before it is said again. Long enough to follow
 * the focus move most refusals make (a screen reader can drop a message set beside one), and longer
 * than the gap between a held Enter's repeats, so a held key is not a stream: it is said again before
 * the first repeat, then once on release.
 */
export const REPEAT_MESSAGE_MS = 150;

/**
 * A form sheet's footer: its own message, then the action and Cancel side by side, the action first
 * and Cancel last. Built for the program builder's Copy and Put on (FAM-1 step 10b), shared since
 * V1-9b B2-prep for Clear this day.
 *
 * - **`variant`** styles the action: `'destructive'` for an action that removes something. It stays
 *   `type="submit"` either way, so Enter in a field and the button still send the same form.
 *   Three callers handle Enter themselves: in the Copy dialog only the label's sends, and in Clear
 *   this day and Put on no field's does.
 * - **`cancel`** is Cancel's label, `AMEND_COPY.cancel` ("Cancel") unless a caller names it.
 *
 * - **The message is seen and heard**: a visible `Announcer`, mounted empty so a change is read,
 *   tied to the action with `aria-describedby`. The Sheet's own `status` is screen-reader only.
 * - **The same message again is heard again**: a submit that leaves the message standing re-keys it
 *   after `REPEAT_MESSAGE_MS`. A message that is cleared or changed is a change already, so it is
 *   said once. Typing never repeats it.
 * - **The action submits the form in the body** (`form=`): the Sheet renders its footer outside
 *   `children`, so Enter in a field and the button send the same form, with the exceptions above.
 * - **Inactive is `aria-disabled`**, reachable, and a tap says why through `message`.
 * - **Narrow columns stack**: below 20rem (a container query) the action sits above Cancel, so
 *   neither clips at 200% zoom on a phone; at 100% on a 360px phone they stay side by side.
 * - **`lead`**, when given, is a line above the message, in view with the action (Put on's
 *   "Starting: names", step 15), and describes the action before the message does. The action
 *   wraps a long unbroken name (`NAME_WRAP_CLASS`).
 * - **`actionRef`**, when given, is the action button: for a sheet that returns focus to it after
 *   swapping its content (Put on's weight check).
 */
export function SheetFormFooter({
  formId,
  messageId,
  message,
  action,
  inactive,
  onCancel,
  lead,
  variant = 'default',
  cancel = AMEND_COPY.cancel,
  actionRef,
}: {
  formId: string;
  messageId: string;
  message: string;
  action: string;
  inactive: boolean;
  onCancel: () => void;
  lead?: ReactNode;
  variant?: 'default' | 'destructive';
  cancel?: string;
  actionRef?: Ref<HTMLButtonElement>;
}) {
  const leadId = `${messageId}-lead`;
  const [repeats, setRepeats] = useState(0);
  // Re-run, and its timer dropped, whenever the message changes: only one that stood through the
  // submit is repeated. On `document`, so a sheet that swaps its form leaves no stale listener.
  useEffect(() => {
    if (!message) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSubmit = (event: Event) => {
      if ((event.target as HTMLElement).id !== formId) return;
      clearTimeout(timer);
      timer = setTimeout(() => setRepeats((n) => n + 1), REPEAT_MESSAGE_MS);
    };
    document.addEventListener('submit', onSubmit, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('submit', onSubmit, true);
    };
  }, [formId, message]);
  return (
    <div className="@container flex flex-col gap-2">
      {lead ? <div id={leadId}>{lead}</div> : null}
      <Announcer
        id={messageId}
        message={message}
        messageKey={repeats}
        // NAME_WRAP_CLASS: a message can name a program, up to its full length, at 360px.
        className={cn('text-sm font-medium', NAME_WRAP_CLASS, message ? 'min-h-5' : 'h-0')}
      />
      {/* Side by side while the column holds two 44px buttons; stacked, action first, below 20rem:
          at 200% zoom on a 390px phone (195 CSS px) two columns would clip "Cancel". 20rem is
          root-relative, so 100% text at 360px (a 328px column) stays side by side. */}
      <div className="grid grid-cols-2 gap-2 @max-xs:grid-cols-1">
        <Button
          ref={actionRef}
          type="submit"
          form={formId}
          variant={variant}
          size="lg"
          className={cn('w-full text-base', NAME_WRAP_CLASS)}
          aria-disabled={inactive || undefined}
          aria-describedby={lead ? `${leadId} ${messageId}` : messageId}
        >
          {action}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full text-base"
          onClick={onCancel}
        >
          {cancel}
        </Button>
      </div>
    </div>
  );
}
