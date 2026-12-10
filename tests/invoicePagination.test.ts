import { describe, expect, test } from 'bun:test';
import { planInvoicePages, planPageHeight, planPieceHeight } from '../src/lib/invoicePagination';

describe('planInvoicePages', () => {
  test('short content stays on one page', () => {
    expect(planInvoicePages([{ height: 100 }, { height: 200 }], 500)).toEqual([[{ block: 0 }, { block: 1 }]]);
  });
  test('long table splits by rows across pages', () => {
    const table = { height: 20 + 10 * 100, rows: Array(10).fill(100), headHeight: 20 };
    const pages = planInvoicePages([{ height: 100 }, table], 500);
    expect(pages.length).toBe(3);
    expect(pages[0]).toEqual([{ block: 0 }, { block: 1, rows: [0, 3] }]);
    expect(pages[1]).toEqual([{ block: 1, rows: [3, 7] }]);
    expect(pages[2]).toEqual([{ block: 1, rows: [7, 10] }]);
  });
  test('non-splittable block that does not fit moves to next page', () => {
    expect(planInvoicePages([{ height: 400 }, { height: 300 }], 500)).toEqual([[{ block: 0 }], [{ block: 1 }]]);
  });
});

describe('financial summary room on the last page', () => {
  test('a row slice costs its shell plus only its own rows', () => {
    const table = { height: 20 + 10 * 100, rows: Array(10).fill(100), headHeight: 20 };
    expect(planPieceHeight(table, [3, 7])).toBe(420);
    expect(planPieceHeight(table)).toBe(1020);
  });

  test('the last page is re-planned when the summary would not fit', () => {
    const blocks = [{ height: 400 }, { height: 90 }];
    const summaryHeight = 120;
    const avail = 500;
    const first = planInvoicePages(blocks, avail);
    expect(planPageHeight(first[first.length - 1], blocks)).toBe(490);
    const replanned = planInvoicePages(blocks, Math.max(150, avail - summaryHeight));
    expect(replanned.length).toBe(2);
    expect(planPageHeight(replanned[replanned.length - 1], blocks) + summaryHeight).toBeLessThanOrEqual(avail);
  });
});
