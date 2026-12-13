ALTER FUNCTION public.notify_order_status_change() SET search_path = public;
ALTER FUNCTION public.move_to_dlq(text,text,bigint,jsonb) SET search_path = public, pgmq, extensions;
ALTER FUNCTION public.transfer_between_bank_cards(uuid,uuid,numeric,text,timestamp with time zone,uuid) SET search_path = public;
ALTER FUNCTION public.read_email_batch(text,integer,integer) SET search_path = public, pgmq, extensions;
ALTER FUNCTION public.enqueue_email(text,jsonb) SET search_path = public, pgmq, extensions;
ALTER FUNCTION public.delete_email(text,bigint) SET search_path = public, pgmq, extensions;

DROP POLICY IF EXISTS "Authenticated users can view vote counts" ON public.rating_helpful_votes;
CREATE POLICY "Authenticated users can view vote counts" ON public.rating_helpful_votes FOR SELECT TO authenticated
USING ((select auth.uid()) IS NOT NULL AND coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

DROP POLICY IF EXISTS "Authenticated users can view responses" ON public.rating_responses;
CREATE POLICY "Authenticated users can view responses" ON public.rating_responses FOR SELECT TO authenticated
USING ((select auth.uid()) IS NOT NULL AND coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

DROP POLICY IF EXISTS "Authenticated users can view districts" ON public.districts;
CREATE POLICY "Authenticated users can view districts" ON public.districts FOR SELECT TO authenticated
USING ((select auth.uid()) IS NOT NULL AND coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

DROP POLICY IF EXISTS "Authenticated users can view date locks" ON public.daily_report_date_locks;
CREATE POLICY "Authenticated users can view date locks" ON public.daily_report_date_locks FOR SELECT TO authenticated
USING ((select auth.uid()) IS NOT NULL AND coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

DROP POLICY IF EXISTS "Authenticated users can view locks" ON public.module_edit_locks;
CREATE POLICY "Authenticated users can view locks" ON public.module_edit_locks FOR SELECT TO authenticated
USING ((select auth.uid()) IS NOT NULL AND coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

DROP POLICY IF EXISTS "Signed-in users can view pricing conditions" ON public.scaffolding_pricing_conditions;
CREATE POLICY "Signed-in users can view pricing conditions" ON public.scaffolding_pricing_conditions FOR SELECT TO authenticated
USING ((select auth.uid()) IS NOT NULL AND coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

DROP POLICY IF EXISTS "Anyone can insert site_analytics" ON public.site_analytics;
CREATE POLICY "Anyone can insert site_analytics" ON public.site_analytics FOR INSERT TO anon, authenticated
WITH CHECK (user_id IS NULL OR user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Anyone can insert sessions" ON public.site_sessions;
DROP POLICY IF EXISTS "Anyone can insert site_sessions" ON public.site_sessions;
CREATE POLICY "Anyone can insert site_sessions" ON public.site_sessions FOR INSERT TO anon, authenticated
WITH CHECK (user_id IS NULL OR user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Authenticated can upload cheque images" ON storage.objects;
CREATE POLICY "Authenticated can upload cheque images" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'cheque-images' AND (public.can_manage_cheques((select auth.uid())) OR (storage.foldername(name))[1] = (select auth.uid())::text));