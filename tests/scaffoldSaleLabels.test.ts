import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { SCAFFOLD_SALE_ITEMS, SCAFFOLD_SALE_KEYS } from '../src/lib/scaffoldSaleLabels';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

const isPersianNumber = (value: string) =>
  [...value].every((ch) => PERSIAN_DIGITS.includes(ch));

describe('scaffolding sale item names read in Persian order', () => {
  test('no name carries an English digit', () => {
    for (const item of SCAFFOLD_SALE_ITEMS) {
      assert.equal(
        /[0-9]/.test(item.l),
        false,
        `${item.k} must not use English digits: ${item.l}`,
      );
    }
  });

  test('each pipe name puts the Persian number right beside متری', () => {
    for (const item of SCAFFOLD_SALE_ITEMS.filter((i) => i.k.startsWith('pipe'))) {
      const [number, unit] = item.l.split(' ');
      assert.equal(unit, 'متری', `${item.k} must end with متری: ${item.l}`);
      assert.ok(isPersianNumber(number), `${item.k} number must be Persian: ${item.l}`);
      assert.ok(
        item.l.search(/\d/) < item.l.indexOf('متری'),
        `${item.k} number must come before متری: ${item.l}`,
      );
    }
  });

  test('each mold name keeps its Persian number beside سانتی', () => {
    for (const item of SCAFFOLD_SALE_ITEMS.filter((i) => /^mold(70|50|30)$/.test(i.k))) {
      const match = item.l.match(/^قالب (.+) سانتی$/);
      assert.ok(match, `${item.k} must read «قالب <عدد> سانتی»: ${item.l}`);
      assert.ok(isPersianNumber(match![1]), `${item.k} number must be Persian: ${item.l}`);
    }
  });

  test('pricing keys stay the same so saved prices keep matching', () => {
    assert.deepEqual(
      SCAFFOLD_SALE_ITEMS.map((i) => i.k),
      [...SCAFFOLD_SALE_KEYS],
    );
  });
});
