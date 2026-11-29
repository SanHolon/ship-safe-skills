-- Live catalog queries for a Supabase / Postgres security review.
-- All statements are read-only. Run them against production (the truth), not against migration files.

-- 1. RLS status and client write grants per table, view and materialized view
select c.relname,
       c.relkind,
       c.relrowsecurity                                    as rls_enabled,
       has_table_privilege('anon', c.oid, 'SELECT')        as anon_sel,
       has_table_privilege('authenticated', c.oid, 'SELECT') as auth_sel,
       has_table_privilege('authenticated', c.oid, 'INSERT') as auth_ins,
       has_table_privilege('authenticated', c.oid, 'UPDATE') as auth_upd,
       has_table_privilege('authenticated', c.oid, 'DELETE') as auth_del
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
order by c.relrowsecurity, c.relname;
-- Expect: rls_enabled = true for every 'r'/'p'. Views and materialized views bypass RLS of their base
-- tables unless created with security_invoker, so client grants on them need a reason.

-- 2. All policies
select tablename, policyname, permissive, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, cmd, policyname;
-- For every table where 'authenticated' can write, a policy must bind the row to auth.uid(),
-- or there is no write policy at all (then RLS refuses).

-- 3. Column-level grants (needed when UPDATE policies must not allow changing owner or FK columns)
select table_name, column_name, grantee, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and grantee in ('anon', 'authenticated')
order by table_name, column_name, grantee;

-- 4. Triggers per table with timing and events
select event_object_table, trigger_name, action_timing,
       string_agg(event_manipulation, ',' order by event_manipulation) as events
from information_schema.triggers
where trigger_schema = 'public'
group by 1, 2, 3
order by 1, 2;
-- Guard triggers should fire on INSERT and UPDATE, not only UPDATE.

-- 5. Functions: SECURITY DEFINER, owner, search_path, who may execute, and two red flags
select p.proname,
       pg_get_function_identity_arguments(p.oid)                 as args,
       p.prosecdef                                               as security_definer,
       pg_get_userbyid(p.proowner)                               as owner,
       array_to_string(p.proconfig, ',')                         as config,
       has_function_privilege('anon', p.oid, 'EXECUTE')          as anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
       pg_get_functiondef(p.oid) ~* 'auth\.uid\(\)'              as uses_auth_uid,
       pg_get_functiondef(p.oid) ~* '\mcurrent_user\M'           as uses_current_user
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
order by p.prosecdef desc, auth_exec desc, p.proname;
-- Expect for each SECURITY DEFINER function:
--   config contains search_path=...
--   uses_current_user = false when it is meant as a guard (inside a definer function current_user is the owner)
--   money / credit / grant functions: anon_exec = false and auth_exec = false (service_role only)
--   any function with a user-id parameter that auth_exec allows checks auth.uid() inside

-- 6. Foreign keys and delete rules (what cascades when a row is deleted)
select conrelid::regclass  as child,
       confrelid::regclass as parent,
       conname,
       case confdeltype when 'c' then 'CASCADE' when 'n' then 'SET NULL' when 'r' then 'RESTRICT'
                        when 'a' then 'NO ACTION' when 'd' then 'SET DEFAULT' end as on_delete
from pg_constraint
where contype = 'f' and connamespace = 'public'::regnamespace
order by parent, child;
-- Check: balances and their idempotency ledgers cascade from the same parent row.

-- 7. Storage buckets and their policies
select id, name, public from storage.buckets order by name;
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;

-- 8. Exposed schemas: anything outside public that anon or authenticated can use
select n.nspname,
       has_schema_privilege('anon', n.oid, 'USAGE')          as anon_usage,
       has_schema_privilege('authenticated', n.oid, 'USAGE') as auth_usage
from pg_namespace n
where n.nspname not like 'pg_%' and n.nspname <> 'information_schema'
order by 1;
