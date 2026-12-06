CREATE OR REPLACE FUNCTION public.default_order_total_from_payment_amount()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_renewals numeric := 0;
  v_repairs numeric := 0;
  v_base numeric := 0;
BEGIN
  IF COALESCE(NEW.billing_only, false) THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.order_parts
    WHERE order_id = NEW.id AND status <> 'cancelled'
  ) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF COALESCE(NEW.total_price, 0) <> 0 OR COALESCE(NEW.payment_amount, 0) <= 0 THEN
      RETURN NEW;
    END IF;
  ELSE
    IF NEW.payment_amount IS NOT DISTINCT FROM OLD.payment_amount
       AND NEW.discount_amount IS NOT DISTINCT FROM OLD.discount_amount THEN
      RETURN NEW;
    END IF;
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
  ELSIF TG_OP = 'UPDATE' THEN
    v_base := GREATEST(
      COALESCE(OLD.total_price, 0) - v_renewals - v_repairs + COALESCE(OLD.discount_amount, 0),
      0
    );
  END IF;

  NEW.total_price := GREATEST(
    v_base + v_renewals + v_repairs - COALESCE(NEW.discount_amount, 0),
    0
    );
  RETURN NEW;
END;
$$;

SELECT public.recompute_projects_v3_total_price(id)
FROM public.projects_v3
WHERE code = '1000415';