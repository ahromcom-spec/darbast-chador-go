CREATE OR REPLACE FUNCTION public.trg_order_financial_inputs_recompute()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_renewals numeric := 0;
  v_repairs numeric := 0;
  v_base numeric := 0;
  v_amount numeric := 0;
BEGIN
  IF COALESCE(NEW.billing_only, false) OR EXISTS (
    SELECT 1 FROM public.order_parts WHERE order_id = NEW.id AND status <> 'cancelled'
  ) THEN
    PERFORM public.recompute_projects_v3_total_price(NEW.id);
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(renewal_price), 0) INTO v_renewals
  FROM public.order_renewals
  WHERE COALESCE(billing_order_id, order_id) = NEW.id AND status = 'approved';

  SELECT COALESCE(SUM(COALESCE(final_cost, estimated_cost, 0)), 0) INTO v_repairs
  FROM public.repair_requests
  WHERE COALESCE(billing_order_id, order_id) = NEW.id
    AND status IN ('approved', 'awaiting_repair', 'repaired', 'completed', 'paid');

  IF NEW.payment_amount IS NOT NULL THEN
    v_base := NEW.payment_amount;
  ELSIF NEW.billing_base_amount IS NOT NULL THEN
    v_base := NEW.billing_base_amount;
  ELSE
    v_base := GREATEST(
      COALESCE(OLD.total_price, 0) - v_renewals - v_repairs + COALESCE(OLD.discount_amount, 0),
      0
    );
  END IF;

  v_amount := GREATEST(v_base + v_renewals + v_repairs - COALESCE(NEW.discount_amount, 0), 0);

  UPDATE public.projects_v3 AS target
  SET total_price = v_amount,
      payment_confirmed_at = CASE
        WHEN COALESCE(target.total_paid, 0) < v_amount THEN NULL ELSE target.payment_confirmed_at END,
      payment_confirmed_by = CASE
        WHEN COALESCE(target.total_paid, 0) < v_amount THEN NULL ELSE target.payment_confirmed_by END,
      updated_at = now()
  WHERE target.id = NEW.id
    AND target.total_price IS DISTINCT FROM v_amount;

  RETURN NEW;
END;
$$;

UPDATE public.projects_v3
SET payment_amount = 3200000
WHERE code = '1000415';