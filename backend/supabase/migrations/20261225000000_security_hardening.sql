-- Stage 2 security hardening (additive/safe).
--
-- Goals:
-- - Keep admin_notifications service-role only.
-- - Harden function search_path for all public functions.
-- - Ensure public functions are not executable by anon/authenticated/public.
-- - Preserve service_role execution for backend RPCs/jobs.
--
-- This migration is idempotent where practical. Validate locally before production.

begin;

-- ---------------------------------------------------------------------------
-- admin_notifications: explicit service-role-only posture
-- ---------------------------------------------------------------------------
alter table if exists public.admin_notifications enable row level security;

revoke all on table public.admin_notifications from public, anon, authenticated;
grant select, insert, update, delete on table public.admin_notifications to service_role;

-- Fix the owner-read policy on notifications: the existing policy was created
-- without a SELECT grant to authenticated, so it could never be used by a
-- browser client. Grant only SELECT; all writes remain service-role only.
revoke all on table public.notifications from public, anon, authenticated;
grant select on table public.notifications to authenticated;
grant select, insert, update, delete on table public.notifications to service_role;
drop policy if exists "Owners can view own notifications" on public.notifications;
create policy "Owners can view own notifications"
  on public.notifications
  for select
  to authenticated
  using (auth.uid() = owner_id);

-- ---------------------------------------------------------------------------
-- Harden search_path for all functions in public schema.
-- SECURITY DEFINER functions without a fixed search_path can be hijacked via
-- object shadowing if a privileged role executes them in an unsafe path.
-- ---------------------------------------------------------------------------
do $$
declare
  fn record;
begin
  for fn in
    select n.nspname as schema_name,
           p.proname as function_name,
           pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format(
      'alter function %I.%I(%s) set search_path = public, pg_temp',
      fn.schema_name,
      fn.function_name,
      fn.args
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Function execution privileges: service-role only by default.
-- This avoids anon/authenticated calling SECURITY DEFINER or aggregate RPCs.
-- ---------------------------------------------------------------------------
do $$
declare
  fn record;
begin
  for fn in
    select n.nspname as schema_name,
           p.proname as function_name,
           pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format(
      'revoke all on function %I.%I(%s) from public, anon, authenticated',
      fn.schema_name,
      fn.function_name,
      fn.args
    );
    execute format(
      'grant execute on function %I.%I(%s) to service_role',
      fn.schema_name,
      fn.function_name,
      fn.args
    );
  end loop;
end $$;

commit;
