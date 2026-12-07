import * as React from 'react';

const toPersianDigits = (value: string | number) =>
  String(value).replace(/[0-9٠-٩]/g, (digit) =>
    '۰۱۲۳۴۵۶۷۸۹'[/[0-9]/.test(digit) ? Number(digit) : '٠١٢٣٤٥٦٧٨٩'.indexOf(digit)],
  );

/** Display-only conversion: never touch values, IDs, handlers or other props. */
export function persianDropdownText(children: React.ReactNode): React.ReactNode {
  if (children === null || children === undefined || typeof children === 'boolean') return children;
  if (typeof children === 'string' || typeof children === 'number') return toPersianDigits(children);
  if (React.isValidElement<{ children?: React.ReactNode }>(children)) {
    const inner = children.props.children;
    if (inner === undefined || typeof inner === 'function') return children;
    return React.cloneElement(children, {}, persianDropdownText(inner));
  }
  if (Array.isArray(children)) {
    return React.Children.map(children, (child) => persianDropdownText(child));
  }
  return children;
}