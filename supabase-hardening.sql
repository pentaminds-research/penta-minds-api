-- Supabase security and schema hygiene hardening for public.team_members
-- Run this in Supabase Dashboard -> SQL Editor for project pntvdjuarchbkbzordyw.

-- 1. Pin search_path on trigger function to resolve Security Advisor warning
--    (lint: 0011_function_search_path_mutable)
ALTER FUNCTION public.handle_updated_at() SET search_path = '';

-- 2. Restrict SQL-level privileges on public.team_members
--    (Currently anon/authenticated hold TRUNCATE/INSERT/UPDATE/DELETE grants;
--     TRUNCATE is not enforced by Row Level Security in PostgreSQL.)
REVOKE ALL ON TABLE public.team_members FROM anon, authenticated;
GRANT SELECT ON TABLE public.team_members TO anon, authenticated;

-- 3. Optional: allow authenticated role to select if needed alongside anon
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'team_members'
      AND policyname = 'Public read team_members'
  ) THEN
    CREATE POLICY "Public read team_members"
      ON public.team_members
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END
$$;

-- 4. Normalize literal 'NULL' strings in display_order to SQL NULL
UPDATE public.team_members
SET display_order = NULL
WHERE display_order IN ('NULL', '');
