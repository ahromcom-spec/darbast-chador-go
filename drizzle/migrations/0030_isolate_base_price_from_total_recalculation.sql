CREATE OR REPLACE FUNCTION public.default_order_total_from_payment_amount()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r numeric; x numeric;
BEGIN
  IF COALESCE(NEW.billing_only, false)
     OR COALESCE(NEW.total_price, 0) <> 0
     OR COALESCE(NEW.payment_amount, 0) <= 0
     OR COALESCE(NEW.discount_amount, 0) > 0 THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND EXISTS (
    SELECT 1 FROM public.order_parts WHERE order_id = NEW.id AND status <> 'cancelled'
  ) THEN
    RETURN NEW;
  END IF;
  SELECT COALESCE(SUM(renewal_price), 0) INTO r FROM public.order_renewals
    WHERE COALESCE(billing_order_id, order_id) = NEW.id AND status = 'approved';
  SELECT COALESCE(SUM(COALESCE(final_cost, estimated_cost, 0)), 0) INTO x FROM public.repair_requests
    WHERE COALESCE(billing_order_id, order_id) = NEW.id
      AND status IN ('approved', 'awaiting_repair', 'repaired', 'completed', 'paid');
  NEW.total_price := NEW.payment_amount + r + x;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.recompute_projects_v3_total_price(_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects_v3%ROWTYPE;
  v_renewals numeric;
  v_repairs numeric;
  v_base numeric;
  v_part_sum numeric;
  v_part_count integer;
  v_amount numeric;
BEGIN
  SELECT * INTO p FROM public.projects_v3 WHERE id = _order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  SELECT COALESCE(SUM(renewal_price), 0) INTO v_renewals
  FROM public.order_renewals
  WHERE COALESCE(billing_order_id, order_id) = _order_id AND status = 'approved';

  SELECT COALESCE(SUM(COALESCE(final_cost, estimated_cost, 0)), 0) INTO v_repairs
  FROM public.repair_requests
  WHERE COALESCE(billing_order_id, order_id) = _order_id
    AND status IN ('approved', 'awaiting_repair', 'repaired', 'completed', 'paid');

  SELECT COUNT(*), COALESCE(SUM(price), 0) INTO v_part_count, v_part_sum
  FROM public.order_parts WHERE order_id = _order_id AND status <> 'cancelled';

  IF p.billing_only THEN
    v_base := 0;
  ELSIF v_part_count > 0 THEN
    v_base := v_part_sum;
  ELSIF p.billing_base_amount IS NOT NULL THEN
    v_base := COALESCE(p.payment_amount, p.billing_base_amount);
  ELSIF COALESCE(p.payment_amount, 0) > 0 THEN
    v_base := p.payment_amount;
  ELSE
    v_base := GREATEST(
      COALESCE(p.total_price, 0) - v_renewals - v_repairs + COALESCE(p.discount_amount, 0),
      0
    );
  END IF;

  v_amount := GREATEST(v_base + v_renewals + v_repairs - COALESCE(p.discount_amount, 0), 0);

  UPDATE public.projects_v3 AS target
  SET total_price = v_amount,
      payment_amount = CASE
        WHEN p.billing_only THEN 0
        WHEN v_part_count > 0 THEN v_part_sum
        ELSE p.payment_amount
      END,
      payment_confirmed_at = CASE
        WHEN COALESCE(p.total_paid, 0) < v_amount THEN NULL ELSE p.payment_confirmed_at END,
      payment_confirmed_by = CASE
        WHEN COALESCE(p.total_paid, 0) < v_amount THEN NULL ELSE p.payment_confirmed_by END,
      updated_at = now()
  WHERE target.id = _order_id
    AND (
      target.total_price IS DISTINCT FROM v_amount
      OR (v_part_count > 0 AND target.payment_amount IS DISTINCT FROM v_part_sum)
      OR (COALESCE(p.total_paid, 0) < v_amount AND target.payment_confirmed_at IS NOT NULL)
    );
END;
$$;

UPDATE public.projects_v3
SET payment_amount = 3200000
WHERE code = '1000415';