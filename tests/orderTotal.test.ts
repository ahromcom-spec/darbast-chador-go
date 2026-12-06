import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateOrderTotal } from '../src/lib/orderTotal';

describe('order total after price and renewal changes', () => {
  test('order 1000415 adds its 3,200,000 renewal to the 3,200,000 base price', () => {
    assert.equal(calculateOrderTotal({ basePrice: 3_200_000, approvedRenewals: 3_200_000 }), 6_400_000);
  });

  test('order 1000415 uses its two 3,200,000 parts before adding the renewal', () => {
    assert.equal(calculateOrderTotal({ basePrice: 6_400_000, approvedRenewals: 3_200_000 }), 9_600_000);
  });

  test('editing the base price preserves approved renewals', () => {
    assert.equal(calculateOrderTotal({ basePrice: 4_000_000, approvedRenewals: 3_200_000 }), 7_200_000);
  });

  test('editing a renewal immediately changes the total', () => {
    assert.equal(calculateOrderTotal({ basePrice: 3_200_000, approvedRenewals: 2_000_000 }), 5_200_000);
  });

  test('deleting a renewal removes only that renewal from the total', () => {
    assert.equal(calculateOrderTotal({ basePrice: 3_200_000, approvedRenewals: 0 }), 3_200_000);
  });

  test('repairs and discounts remain part of the same total', () => {
    assert.equal(calculateOrderTotal({
      basePrice: 7_200_000,
      approvedRenewals: 21_600_000,
      billableRepairs: 5_500_000,
      discount: 100_000,
    }), 34_200_000);
  });
});
