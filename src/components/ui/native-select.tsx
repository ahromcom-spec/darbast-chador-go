import * as React from 'react';
import { persianDropdownText } from '@/lib/persianDropdownText';

/** Native option values are explicit in callers; localize only their labels. */
export const NativeSelect = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ children, ...props }, ref) => (
    <select {...props} ref={ref} dir="rtl" style={{ ...props.style, unicodeBidi: 'isolate' }}>
      {persianDropdownText(children)}
    </select>
  ),
);
NativeSelect.displayName = 'NativeSelect';