import * as React from 'react';

/** Display-only conversion: never touch values, IDs, handlers or other props. */
export function persianDropdownText(children: React.ReactNode): React.ReactNode {
  return React.Children.map(children, (child) => {
    if (typeof child === 'string' || typeof child === 'number') {
      return String(child).replace(/[0-9٠-٩]/g, (digit) =>
        '۰۱۲۳۴۵۶۷۸۹'[/[0-9]/.test(digit) ? Number(digit) : '٠١٢٣٤٥٦٧٨٩'.indexOf(digit)],
      );
    }
    if (!React.isValidElement<{ children?: React.ReactNode }>(child) || child.props.children === undefined) return child;
    return React.cloneElement(child, {}, persianDropdownText(child.props.children));
  });
}