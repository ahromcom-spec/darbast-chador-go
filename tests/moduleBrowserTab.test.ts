import { afterEach, describe, expect, test } from 'bun:test';
import { openModuleBrowserTab } from '../src/lib/moduleBrowserTab';

const originalWindow = globalThis.window;
afterEach(() => { globalThis.window = originalWindow; });

describe('module browser tabs', () => {
  test('creates a blank auxiliary tab and detaches its opener before navigation', () => {
    const calls: unknown[] = [];
    const tab = {
      opener: {} as unknown,
      location: { replace: (url: string) => {
        expect(tab.opener).toBeNull();
        calls.push(url);
      } },
      close: () => { throw new Error('must not close a successful tab'); },
    };
    globalThis.window = {
      location: { origin: 'https://ahrom.ir' },
      open: (...args: unknown[]) => { calls.push(args); return tab; },
    } as unknown as Window & typeof globalThis;
    expect(openModuleBrowserTab('/daily-report?moduleKey=support&tab=orders#today')).toBe(true);
    expect(calls).toEqual([
      ['about:blank', '_blank'],
      'https://ahrom.ir/daily-report?moduleKey=support&tab=orders#today',
    ]);
  });

  test('reports blocked popups and refuses external or executable destinations', () => {
    let opened = 0;
    globalThis.window = {
      location: { origin: 'https://ahrom.ir' },
      open: () => { opened++; return null; },
    } as unknown as Window & typeof globalThis;
    for (const path of ['', 'https://other.example/module', 'javascript:alert(1)']) {
      expect(openModuleBrowserTab(path)).toBe(false);
    }
    expect(opened).toBe(0);
    expect(openModuleBrowserTab('/executive?moduleKey=orders')).toBe(false);
    expect(opened).toBe(1);
  });
});