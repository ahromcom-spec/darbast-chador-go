import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SALE_QTY, saleQty } from '../src/lib/scaffoldSaleLabels';

describe('a new sale goods row starts at zero quantity', () => {
  test('the default quantity is zero, never one', () => {
    assert.equal(DEFAULT_SALE_QTY, '0');
    assert.equal(saleQty(DEFAULT_SALE_QTY), 0);
  });

  test('an empty or unreadable quantity counts as zero', () => {
    assert.equal(saleQty(''), 0);
    assert.equal(saleQty(undefined), 0);
    assert.equal(saleQty('abc'), 0);
  });

  test('a typed quantity still reads in Persian and English digits', () => {
    assert.equal(saleQty('۳'), 3);
    assert.equal(saleQty('12'), 12);
  });
});
