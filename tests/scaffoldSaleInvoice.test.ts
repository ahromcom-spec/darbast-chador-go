import { describe, test, mock } from 'bun:test';
import assert from 'node:assert/strict';

mock.module('../src/components/orders/OrderDetailsView', () => ({
  parseOrderNotes: (notes: string) => JSON.parse(notes || '{}'),
}));
mock.module('../src/integrations/supabase/client', () => ({ supabase: {} }));
const { buildOrderInvoiceHtml, emptyInvoiceExtras } = await import('../src/lib/orderInvoicePrint');

describe('sales invoice saved price data', () => {
  test('uses saved line amounts and keeps the stored financial total', () => {
    const html = buildOrderInvoiceHtml({
      id: 'sale', code: '1', payment_amount: 5800000, total_price: 5000000,
      notes: { scaffold_sale: { lines: [{ label: '۶ متری', qty: 2, unit_price: 2900000, amount: 5800000 }] } },
    }, emptyInvoiceExtras());
    assert.ok(html.includes((2900000).toLocaleString('fa-IR')));
    assert.ok(html.includes((5800000).toLocaleString('fa-IR')));
    assert.ok(html.includes((5000000).toLocaleString('fa-IR')));
  });
  test('derives a missing line amount only from its saved quantity and unit price', () => {
    const html = buildOrderInvoiceHtml({
      id: 'sale', code: '2', total_price: 900000,
      notes: { scaffold_sale: { lines: [{ label: '۱ متری', qty: '۲', unit_price: 450000 }] } },
    }, emptyInvoiceExtras());
    assert.ok(html.includes('<td>۹۰۰٬۰۰۰</td>'));
  });
});
