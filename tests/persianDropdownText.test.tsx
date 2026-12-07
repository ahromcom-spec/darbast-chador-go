import { describe, expect, it } from 'bun:test';
import * as React from 'react';
import { persianDropdownText } from '@/lib/persianDropdownText';

describe('persianDropdownText', () => {
  it('preserves a single React element for Radix asChild Slot', () => {
    const link = React.createElement('a', { href: '/test' }, 'سفارش 123');
    const result = persianDropdownText(link);
    expect(React.isValidElement(result)).toBe(true);
    expect(Array.isArray(result)).toBe(false);
    expect((result as React.ReactElement<{ children: string }>).props.children).toBe('سفارش ۱۲۳');
  });

  it('converts digits inside nested arrays without breaking single-element root', () => {
    const node = React.createElement(
      'a',
      { href: '/test' },
      React.createElement('span', { key: 'a' }, 'مرحله 2'),
      ' از 5',
    );
    const result = persianDropdownText(node);
    expect(React.isValidElement(result)).toBe(true);
    const kids = React.Children.toArray((result as React.ReactElement<{ children: React.ReactNode }>).props.children);
    expect((kids[0] as React.ReactElement<{ children: string }>).props.children).toBe('مرحله ۲');
    expect(kids[1]).toBe(' از ۵');
  });
});