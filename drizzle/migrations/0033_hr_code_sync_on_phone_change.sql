CREATE OR REPLACE FUNCTION public.sync_hr_staff_code_references()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  old_code text := COALESCE(NULLIF(btrim(OLD.phone_number), ''), NULLIF(btrim(OLD.personnel_code), ''));
  new_code text := COALESCE(NULLIF(btrim(NEW.phone_number), ''), NULLIF(btrim(NEW.personnel_code), ''));
BEGIN
  IF old_code IS NULL OR new_code IS NULL OR old_code = new_code THEN
    RETURN NEW;
  END IF;
  UPDATE public.daily_report_staff
     SET staff_name = new_code || substr(staff_name, length(old_code) + 1)
   WHERE staff_name LIKE old_code || ' - %';
  UPDATE public.staff_salary_settings
     SET staff_code = new_code
   WHERE staff_code = old_code;
  RETURN NEW;
END;
$function$;