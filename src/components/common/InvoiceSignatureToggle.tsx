import { useEffect, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface Props {
  kind: 'order' | 'statement';
  id: string;
  signed: boolean;
  onChange?: (signed: boolean) => void;
}

/** Manager switch that puts the Ahrom stamp & signature on the printed invoice/statement. */
export const InvoiceSignatureToggle = ({ kind, id, signed, onChange }: Props) => {
  const [value, setValue] = useState(signed);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  useEffect(() => setValue(signed), [signed]);
  useEffect(() => {
    let cancelled = false;
    const table = kind === 'order' ? 'projects_v3' : 'customer_statements';
    const col = kind === 'order' ? 'invoice_signed' : 'is_signed';
    supabase.from(table as any).select(col).eq('id', id).maybeSingle().then(({ data }) => {
      if (!cancelled && data) setValue(!!(data as any)[col]);
    });
    return () => { cancelled = true; };
  }, [kind, id]);
  const label = kind === 'order' ? 'امضای فاکتور' : 'امضای صورتحساب';

  const toggle = async (next: boolean) => {
    setBusy(true);
    setValue(next);
    const { error } = await supabase.rpc('set_invoice_signature' as any, { _kind: kind, _id: id, _signed: next });
    setBusy(false);
    if (error) {
      setValue(!next);
      toast({ title: 'خطا', description: 'ثبت امضا انجام نشد', variant: 'destructive' });
      return;
    }
    onChange?.(next);
    toast({ title: next ? `${label} فعال شد` : `${label} برداشته شد` });
  };

  return (
    <label
      className="inline-flex items-center gap-2 h-9 px-3 rounded-md border border-input bg-background text-sm cursor-pointer select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <Checkbox checked={value} disabled={busy} onCheckedChange={(c) => toggle(c === true)} />
      {label}
    </label>
  );
};
