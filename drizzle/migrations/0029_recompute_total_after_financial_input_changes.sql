CREATE OR REPLACE FUNCTION public.trg_order_financial_inputs_recompute()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.recompute_projects_v3_total_price(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_financial_inputs_recompute ON public.projects_v3;
CREATE TRIGGER trg_order_financial_inputs_recompute
AFTER UPDATE OF payment_amount, discount_amount ON public.projects_v3
FOR EACH ROW
WHEN (
  OLD.payment_amount IS DISTINCT FROM NEW.payment_amount
  OR OLD.discount_amount IS DISTINCT FROM NEW.discount_amount
)
EXECUTE FUNCTION public.trg_order_financial_inputs_recompute();

UPDATE public.projects_v3
SET total_price = 6400000
WHERE code = '1000415' AND payment_amount = 3200000;