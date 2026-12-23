-- Store the additional details collected during email/password registration.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name text,
  ADD COLUMN IF NOT EXISTS last_name text,
  ADD COLUMN IF NOT EXISTS age integer,
  ADD COLUMN IF NOT EXISTS state_region text,
  ADD COLUMN IF NOT EXISTS phone_number text;

-- Keep the profile row in sync with the metadata supplied to Supabase Auth.
-- Preserve the existing referral-code and referral-notification behavior.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ref_code text; ref_owner uuid;
BEGIN
  INSERT INTO public.profiles (
    id, display_name, first_name, last_name, age, country, state_region,
    phone_number, avatar_url, language, referral_code
  )
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'display_name', '')), ''),
      NULLIF(trim(concat_ws(' ', NEW.raw_user_meta_data->>'first_name', NEW.raw_user_meta_data->>'last_name')), ''),
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(NEW.email, '@', 1)
    ),
    NULLIF(trim(NEW.raw_user_meta_data->>'first_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'last_name'), ''),
    CASE
      WHEN COALESCE(NEW.raw_user_meta_data->>'age', '') ~ '^[0-9]{1,3}$'
      THEN (NEW.raw_user_meta_data->>'age')::integer
      ELSE NULL
    END,
    NULLIF(trim(NEW.raw_user_meta_data->>'country'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'state_region'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'phone_number'), ''),
    NEW.raw_user_meta_data->>'avatar_url',
    COALESCE(NEW.raw_user_meta_data->>'language', 'en'),
    upper(substr(replace(NEW.id::text, '-', ''), 1, 8))
  )
  ON CONFLICT (id) DO NOTHING;

  ref_code := upper(NULLIF(trim(NEW.raw_user_meta_data->>'referral_code'), ''));
  IF ref_code IS NOT NULL THEN
    SELECT id INTO ref_owner FROM public.profiles WHERE referral_code = ref_code AND id <> NEW.id;
    IF ref_owner IS NOT NULL THEN
      INSERT INTO public.referrals (referrer_id, referred_user_id, code_used)
      VALUES (ref_owner, NEW.id, ref_code)
      ON CONFLICT (referred_user_id) DO NOTHING;
      PERFORM public.notify_user(ref_owner, 'system', 'Someone joined with your invite',
        'Your referral reward unlocks after their first released milestone.', '/referrals');
    END IF;
  END IF;
  RETURN NEW;
END; $$;
