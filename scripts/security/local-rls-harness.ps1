# Local PostgreSQL RLS / migration / backup validation harness.
# Creates an isolated temporary cluster, applies all Supabase migrations, runs
# cross-user RLS assertions, and performs a pg_dump/restore comparison.
# No production database is touched.
$ErrorActionPreference = "Stop"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
$pgBin = if ($env:PG_BIN) { $env:PG_BIN } else { "C:\program files\PostgreSQL\14\bin" }
$initdb = Join-Path $pgBin "initdb.exe"
$pgctl = Join-Path $pgBin "pg_ctl.exe"
$psql = Join-Path $pgBin "psql.exe"
$createdb = Join-Path $pgBin "createdb.exe"
$dropdb = Join-Path $pgBin "dropdb.exe"
$pgdump = Join-Path $pgBin "pg_dump.exe"
$port = 55435
$tmp = Join-Path $env:TEMP ("shonax-rls-" + [guid]::NewGuid().ToString("n").Substring(0,8))
$data = Join-Path $tmp "data"
$log = Join-Path $tmp "pg.log"
$db = "shonax_rls_test"
$restoreDb = "shonax_rls_restore"
$bootstrap = Join-Path $tmp "bootstrap.sql"
$dump = Join-Path $tmp "dump.sql"
$bootstrapSql = @'
do $$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth;
create schema if not exists storage;
create schema if not exists extensions;
create extension if not exists pgcrypto;
create extension if not exists "uuid-ossp";
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists storage.buckets (
  id text primary key,
  name text not null unique,
  public boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null,
  owner uuid,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);
grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema storage to anon, authenticated, service_role;
grant all on all tables in schema storage to service_role;
'@

function Invoke-Psql([string]$Database, [string[]]$Args) {
  & $psql -X -v ON_ERROR_STOP=1 -p $port -U postgres -d $Database @Args
  if ($LASTEXITCODE -ne 0) { throw "psql failed for $Database ($($Args -join ' '))" }
}

try {
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  & $initdb -D $data -U postgres -A trust | Out-Null
  Add-Content -Path (Join-Path $data "postgresql.conf") -Value "`nport = $port`nlisten_addresses = '127.0.0.1'`n" -Encoding ascii
  Start-Process -FilePath $pgctl -ArgumentList @('-D', $data, '-l', $log, '-o', "`"-p $port -h 127.0.0.1`"", 'start') -WindowStyle Hidden
  Start-Sleep -Seconds 3
  Invoke-Psql "postgres" @('-c', 'select 1;') | Out-Null
  & $createdb -p $port -U postgres $db | Out-Null
  Set-Content -Path $bootstrap -Value $bootstrapSql -Encoding ascii
  Invoke-Psql $db @('-f', $bootstrap) | Out-Null

  $migs = Get-ChildItem (Join-Path $repo "backend\supabase\migrations\*.sql") | Sort-Object Name
  foreach ($m in $migs) {
    Write-Output "APPLY $($m.Name)"
    Invoke-Psql $db @('-f', $m.FullName) | Out-Null
  }

  Write-Output "RUN RLS ASSERTIONS"
  Invoke-Psql $db @(
    '-v', "user_a=11111111-1111-1111-1111-111111111111",
    '-v', "user_b=22222222-2222-2222-2222-222222222222",
    '-f', (Join-Path $repo "scripts\security\rls-assertions.sql")
  )

  Write-Output "RUN BACKUP/RESTORE SMOKE TEST"
  & $pgdump -p $port -U postgres -d $db -f $dump | Out-Null
  & $createdb -p $port -U postgres $restoreDb | Out-Null
  Invoke-Psql $restoreDb @('-f', $dump) | Out-Null
  $countQuery = "select string_agg(t, '|') from (select table_name || '=' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text as t from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by table_name) s;"
  $sourceCounts = (& $psql -X -p $port -U postgres -d $db -t -A -c $countQuery).Trim()
  $restoredCounts = (& $psql -X -p $port -U postgres -d $restoreDb -t -A -c $countQuery).Trim()
  if ($sourceCounts -ne $restoredCounts) {
    throw "Backup/restore row count mismatch."
  }
  Write-Output "RESTORE_MATCH=True"
} finally {
  try { & $pgctl -D $data -m fast stop | Out-Null } catch {}
  try { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue } catch {}
}
