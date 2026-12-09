import type { ReactNode } from 'react';

import { OPTIONAL_LABEL } from '@/lib/constants';

/**
 * A field's label, with "(optional)" beside it where a blank is allowed (FAM-1 lane B). Shared UI
 * since chunk 0 PR 13 (BETA1-G1): the builder's forms and the household setup form use it.
 */
export function FieldLabel({
  htmlFor,
  optional = false,
  children,
}: {
  htmlFor: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-medium">
      {children}
      {optional ? (
        <span className="text-muted-foreground font-normal"> {OPTIONAL_LABEL}</span>
      ) : null}
    </label>
  );
}
