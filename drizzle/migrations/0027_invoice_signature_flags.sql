ALTER TABLE public.projects_v3 ADD COLUMN IF NOT EXISTS invoice_signed boolean NOT NULL DEFAULT false;
ALTER TABLE public.customer_statements ADD COLUMN IF NOT EXISTS is_signed boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.set_invoice_signature(_kind text, _id uuid, _signed boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.can_manage_order_renewals(auth.uid()) OR public.is_order_message_manager(auth.uid())) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  IF _kind = 'order' THEN
    UPDATE public.projects_v3 SET invoice_signed = _signed WHERE id = _id;
  ELSIF _kind = 'statement' THEN
    UPDATE public.customer_statements SET is_signed = _signed WHERE id = _id;
  ELSE
    RAISE EXCEPTION 'invalid kind';
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_invoice_signature(text, uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_invoice_signature(text, uuid, boolean) TO authenticated, service_role;