import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { parseLocalizedNumber } from '@/lib/numberParsing';
import { SCAFFOLD_SALE_ITEMS } from '@/lib/scaffoldSaleLabels';
import { Trash2 } from 'lucide-react';

export const isScaffoldSaleSub = (name?: string) => /فروش\s*اجناس\s*داربست/.test(name || '');

export interface SaleResult {
  condition: 'new' | 'used';
  lines: { label: string; qty: number; unit_price: number; amount: number }[];
  shipping: boolean;
  shippingFee: number;
  total: number;
  hasPricing: boolean;
}

const fa = (n: number) => n.toLocaleString('fa-IR');

export function ScaffoldSaleItems({ subcategoryId, onChange }: { subcategoryId: string; onChange: (r: SaleResult) => void }) {
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [condition, setCondition] = useState<'new' | 'used'>('new');
  const [rows, setRows] = useState<{ k: string; qty: string }[]>([]);
  const [shipping, setShipping] = useState(false);

  useEffect(() => {
    supabase.from('subcategory_pricing_items').select('key,value').eq('subcategory_id', subcategoryId)
      .then(({ data }) => {
        const m: Record<string, number> = {};
        (data || []).forEach((r: any) => { m[r.key] = Number(r.value) || 0; });
        setPrices(m);
      });
  }, [subcategoryId]);

  const price = (k: string) => prices[`${condition}_${k}`] || 0;
  const shippingFee = prices['shipping'] || 0;

  const result = useMemo<SaleResult>(() => {
    const lines = rows.map(r => {
      const qty = Number(parseLocalizedNumber(r.qty || '0')) || 0;
      const up = price(r.k);
      return { label: SCAFFOLD_SALE_ITEMS.find(i => i.k === r.k)!.l, qty, unit_price: up, amount: qty * up };
    }).filter(l => l.qty > 0);
    const sub = lines.reduce((a, l) => a + l.amount, 0);
    const fee = shipping ? shippingFee : 0;
    const hasPricing = lines.length > 0 && lines.every(l => l.unit_price > 0);
    return { condition, lines, shipping, shippingFee: fee, total: sub + fee, hasPricing };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, condition, shipping, prices]);

  useEffect(() => { onChange(result); }, [result, onChange]);

  const available = SCAFFOLD_SALE_ITEMS.filter(i => !rows.some(r => r.k === i.k));

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Label>نوع اجناس</Label>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant={condition === 'new' ? 'default' : 'outline'} onClick={() => setCondition('new')}>نو</Button>
          <Button type="button" variant={condition === 'used' ? 'default' : 'outline'} onClick={() => setCondition('used')}>دست دوم</Button>
        </div>
      </div>

      {available.length > 0 && (
        <div className="space-y-1">
          <Label>افزودن جنس</Label>
          <Select value="" dir="rtl" onValueChange={k => setRows(p => [...p, { k, qty: '1' }])}>
            <SelectTrigger><SelectValue placeholder="یک جنس انتخاب کنید" /></SelectTrigger>
            <SelectContent>
              {available.map(i => (
                <SelectItem key={i.k} value={i.k}>
                  <span dir="rtl" className="[unicode-bidi:isolate]">{i.l}</span> — {price(i.k) > 0 ? `${fa(price(i.k))} تومان` : 'قیمت کارشناسی'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {rows.map(r => {
        const item = SCAFFOLD_SALE_ITEMS.find(i => i.k === r.k)!;
        const up = price(r.k);
        const qty = Number(parseLocalizedNumber(r.qty || '0')) || 0;
        return (
          <div key={r.k} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
            <div className="flex-1 min-w-[160px]">
              <div className="text-sm font-medium"><span dir="rtl" className="[unicode-bidi:isolate]">{item.l}</span></div>
              <div className="text-xs text-muted-foreground mt-0.5">
                هر عدد: {up > 0 ? `${fa(up)} تومان` : 'قیمت کارشناسی'}{up > 0 && qty > 0 && ` — جمع: ${fa(up * qty)} تومان`}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-24 shrink-0">
                <Input compactFocus className="h-10 text-center" inputMode="numeric" placeholder="تعداد" value={r.qty}
                  onChange={e => setRows(p => p.map(x => x.k === r.k ? { ...x, qty: e.target.value } : x))} />
              </div>
              <Button type="button" size="icon" variant="ghost" className="shrink-0" onClick={() => setRows(p => p.filter(x => x.k !== r.k))}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </div>
        );
      })}

      <div className="flex items-center justify-between rounded-md border p-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={shipping} onChange={e => setShipping(e.target.checked)} />
          نیاز به ارسال
        </label>
        <span className="text-xs text-muted-foreground">{shippingFee > 0 ? `${fa(shippingFee)} تومان` : 'تعیین توسط کارشناس'}</span>
      </div>
    </div>
  );
}
