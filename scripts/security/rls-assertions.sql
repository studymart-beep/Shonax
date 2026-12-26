-- RLS assertions for SHONAX local PostgreSQL harness.
-- Expects variables user_a, user_b to be set via psql -v.
\set ON_ERROR_STOP on

begin;

insert into auth.users(id,email) values
  (:'user_a','a@example.com'),
  (:'user_b','b@example.com')
on conflict (id) do nothing;

insert into public.profiles(id,full_name,email,account_type) values
  (:'user_a','User A','a@example.com','individual'),
  (:'user_b','User B','b@example.com','individual')
on conflict (id) do nothing;
insert into public.account_settings(owner_id) values (:'user_a'),(:'user_b') on conflict do nothing;
insert into public.customers(id,owner_id,name,email,currency) values
  ('c0000000-0000-0000-0000-000000000001',:'user_a','A Customer','a-cust@example.com','NGN')
on conflict do nothing;
insert into public.payment_links(id,owner_id,code,title,amount_minor,currency,status) values
  ('a0000000-0000-0000-0000-000000000001',:'user_a','ALINK','A Link',10000,'NGN','active')
on conflict do nothing;
insert into public.payments(id,owner_id,reference,amount_minor,currency,status) values
  ('b0000000-0000-0000-0000-000000000001',:'user_a','SHX-PAY-A',10000,'NGN','successful')
on conflict do nothing;
insert into public.payouts(id,owner_id,reference,amount_minor,currency,status) values
  ('d0000000-0000-0000-0000-000000000001',:'user_a','PO-A',9900,'NGN','paid')
on conflict do nothing;
insert into public.notifications(id,owner_id,category,title,body,dedupe_key) values
  ('e0000000-0000-0000-0000-000000000001',:'user_a','payment_successful','A','body','rls-test-a')
on conflict do nothing;
insert into public.admin_notifications(category,title,body,dedupe_key) values
  ('payout','Admin only','body','rls-admin-a')
on conflict do nothing;
commit;

-- Helper assertions as PL/pgSQL DO blocks using SET LOCAL ROLE.
select set_config('shonax.test_user_a', :'user_a', false);
select set_config('shonax.test_user_b', :'user_b', false);

do $$
declare
  ua uuid := current_setting('shonax.test_user_a')::uuid;
  ub uuid := current_setting('shonax.test_user_b')::uuid;
  tbl text;
  n integer;
begin
  -- User A sees own profile; User B cannot see User A's profile.
  set local role authenticated;
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', ua::text, true);
  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'FAIL profiles A count=%', n; end if;
  select count(*) into n from public.profiles where id = ub;
  if n <> 0 then raise exception 'FAIL profiles A saw B'; end if;
  select count(*) into n from public.payment_links where owner_id = ua;
  if n <> 1 then raise exception 'FAIL payment_links A count=%', n; end if;
  select count(*) into n from public.payments where owner_id = ua;
  if n <> 1 then raise exception 'FAIL payments A count=%', n; end if;
  select count(*) into n from public.payouts where owner_id = ua;
  if n <> 1 then raise exception 'FAIL payouts A count=%', n; end if;
  select count(*) into n from public.customers where owner_id = ua;
  if n <> 1 then raise exception 'FAIL customers A count=%', n; end if;

  -- User B is isolated from all of User A's private records.
  perform set_config('request.jwt.claim.sub', ub::text, true);
  select count(*) into n from public.profiles where id = ua;
  if n <> 0 then raise exception 'FAIL profiles B saw A'; end if;
  select count(*) into n from public.account_settings where owner_id = ua;
  if n <> 0 then raise exception 'FAIL account_settings B saw A'; end if;
  select count(*) into n from public.payment_links where owner_id = ua;
  if n <> 0 then raise exception 'FAIL payment_links B saw A'; end if;
  select count(*) into n from public.payments where owner_id = ua;
  if n <> 0 then raise exception 'FAIL payments B saw A'; end if;
  select count(*) into n from public.payouts where owner_id = ua;
  if n <> 0 then raise exception 'FAIL payouts B saw A'; end if;
  select count(*) into n from public.customers where owner_id = ua;
  if n <> 0 then raise exception 'FAIL customers B saw A'; end if;
  select count(*) into n from public.notifications where owner_id = ua;
  if n <> 0 then raise exception 'FAIL notifications B saw A'; end if;
  begin
    execute 'select count(*) from public.admin_notifications' into n;
    if n <> 0 then raise exception 'FAIL authenticated read admin_notifications'; end if;
  exception when insufficient_privilege then
    -- expected: admin_notifications is service-role only
    null;
  end;

  -- User B cannot modify or delete User A's records.
  begin
    update public.profiles set full_name = 'HACKED' where id = ua;
    if found then raise exception 'FAIL profiles B updated A'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    update public.payments set reference = 'HACKED' where owner_id = ua;
    if found then raise exception 'FAIL payments B updated A'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    update public.payouts set status = 'HACKED' where owner_id = ua;
    if found then raise exception 'FAIL payouts B updated A'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.payment_links where owner_id = ua;
    if found then raise exception 'FAIL payment_links B deleted A'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.customers where owner_id = ua;
    if found then raise exception 'FAIL customers B deleted A'; end if;
  exception when insufficient_privilege then null;
  end;

  -- Anonymous cannot read private financial tables or admin notifications.
  set local role anon;
  perform set_config('request.jwt.claim.role', 'anon', true);
  perform set_config('request.jwt.claim.sub', '', true);
  foreach tbl in array array['admin_notifications','payments','payouts','customers','profiles','notifications','payment_links','account_settings']
  loop
    begin
      execute format('select count(*) from public.%I', tbl) into n;
      if n <> 0 then raise exception 'FAIL anon read % rows=%', tbl, n; end if;
    exception when insufficient_privilege then
      -- expected: anon has no SELECT grant on private tables
      null;
    end;
  end loop;
end $$;

-- Inventory assertions (read only).
select 'rls_enabled_all_public_tables' as check_name, count(*) as violations
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname='public' and c.relkind='r' and c.relrowsecurity = false;

select 'anon_table_grants_sensitive' as check_name, count(*) as violations
from information_schema.role_table_grants
where table_schema='public' and grantee='anon'
  and table_name in ('profiles','payments','payouts','payment_links','customers','notifications','audit_logs','admin_notifications','account_settings','mfa_recovery_codes','user_roles');

select 'authenticated_grants_admin_only' as check_name, count(*) as violations
from information_schema.role_table_grants
where table_schema='public' and grantee='authenticated'
  and table_name in ('audit_logs','admin_notifications','user_roles','platform_settings','payment_provider_events','mfa_recovery_codes');

select 'functions_without_search_path' as check_name, count(*) as violations
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname='public' and p.proconfig is null;

select 'anon_function_executes' as check_name, count(*) as violations
from information_schema.routine_privileges
where routine_schema='public' and grantee in ('anon','authenticated','public');
