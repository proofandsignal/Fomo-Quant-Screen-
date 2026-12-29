-- FOMO CLIENT-001 — protected customer data model, migration only, DO NOT APPLY TO PRODUCTION
-- Requires Supabase-managed Auth (asymmetric JWT) and PostgreSQL. Independent G1/G3 review pending.
begin;
create extension if not exists pgcrypto;

create table if not exists public.fomo_watch_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  chain text not null check (chain in ('ethereum','base')),
  token_address text not null check (token_address ~ '^0x[0-9a-f]{40}$'),
  created_at timestamptz not null default now(),
  unique(user_id,chain,token_address)
);
create index if not exists fomo_watch_by_owner on public.fomo_watch_items(user_id,created_at desc);
alter table public.fomo_watch_items enable row level security;
revoke all on public.fomo_watch_items from anon, authenticated;
grant select, delete on public.fomo_watch_items to authenticated;
drop policy if exists fomo_watch_own_select on public.fomo_watch_items;
create policy fomo_watch_own_select on public.fomo_watch_items for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists fomo_watch_own_delete on public.fomo_watch_items;
create policy fomo_watch_own_delete on public.fomo_watch_items for delete to authenticated using ((select auth.uid())=user_id);

create table if not exists public.fomo_consent_current (
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('product_updates','marketing_email','watchlist_monitoring')),
  status text not null check (status in ('pending_confirmation','active','withdrawn')),
  notice_version text not null,
  updated_at timestamptz not null default now(),
  primary key(user_id,purpose)
);
alter table public.fomo_consent_current enable row level security;
revoke all on public.fomo_consent_current from anon, authenticated;
grant select on public.fomo_consent_current to authenticated;
drop policy if exists fomo_consent_own_select on public.fomo_consent_current;
create policy fomo_consent_own_select on public.fomo_consent_current for select to authenticated using ((select auth.uid())=user_id);

create table if not exists public.fomo_consent_events (
  event_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null,
  action text not null check (action in ('opt_in_requested','consent_withdrawn')),
  resulting_status text not null,
  notice_version text not null,
  recorded_at timestamptz not null default now()
);
create index if not exists fomo_events_by_user on public.fomo_consent_events(user_id,recorded_at desc);
alter table public.fomo_consent_events enable row level security;
revoke all on public.fomo_consent_events from anon, authenticated;
grant select on public.fomo_consent_events to authenticated;
drop policy if exists fomo_consent_events_own_select on public.fomo_consent_events;
create policy fomo_consent_events_own_select on public.fomo_consent_events for select to authenticated using ((select auth.uid())=user_id);

create table if not exists public.fomo_admin_grants (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id)
);
alter table public.fomo_admin_grants enable row level security;
revoke all on public.fomo_admin_grants from anon, authenticated;
grant select on public.fomo_admin_grants to authenticated;
drop policy if exists fomo_admin_self_check on public.fomo_admin_grants;
create policy fomo_admin_self_check on public.fomo_admin_grants for select to authenticated using ((select auth.uid())=user_id);
-- Grant admin only by independently authorized privileged migration or owner operation, never via public API.

-- Atomic append-only consent event and current status. No marketing ACTIVE can be set by this endpoint.
create or replace function public.fomo_set_preference(p_purpose text,p_enabled boolean,p_notice_version text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
declare new_status text;
begin
  if uid is null or auth.role() <> 'authenticated' then raise exception 'authentication required' using errcode='42501'; end if;
  if p_purpose is null or p_purpose not in ('product_updates','marketing_email','watchlist_monitoring') then
    raise exception 'invalid purpose' using errcode='22023';
  end if;
  if p_enabled is null or p_notice_version is distinct from 'fomo-2026-12-29-v1' then
    raise exception 'invalid consent evidence' using errcode='22023';
  end if;
  -- A product/marketing checkbox only records a PENDING intent. Verified double opt-in is a separate reviewed workflow.
  new_status := case when not p_enabled then 'withdrawn'
                 when p_purpose='watchlist_monitoring' then 'active'
                 else 'pending_confirmation' end;
  insert into public.fomo_consent_events(user_id,purpose,action,resulting_status,notice_version)
    values (uid,p_purpose,case when p_enabled then 'opt_in_requested' else 'consent_withdrawn' end,new_status,p_notice_version);
  insert into public.fomo_consent_current(user_id,purpose,status,notice_version)
    values(uid,p_purpose,new_status,p_notice_version)
    on conflict(user_id,purpose) do update set
      status=excluded.status,notice_version=excluded.notice_version,updated_at=now();
  return pg_catalog.jsonb_build_object('purpose',p_purpose,'status',new_status,'noticeVersion',p_notice_version);
end $$;
revoke all on function public.fomo_set_preference(text,boolean,text) from public, anon;
grant execute on function public.fomo_set_preference(text,boolean,text) to authenticated;

-- Race-safe 20-item cap with explicit token identity. The cap is enforced by PostgreSQL, not UI.
create or replace function public.fomo_watch_add(p_chain text,p_address text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
declare cleaned text := pg_catalog.lower(p_address);
declare existing_id uuid;
begin
  if uid is null or auth.role()<>'authenticated' then raise exception 'authentication required' using errcode='42501'; end if;
  if p_chain not in ('ethereum','base') or cleaned is null or cleaned !~ '^0x[0-9a-f]{40}$' then
    raise exception 'invalid asset identity' using errcode='22023';
  end if;
  -- Serialize each user's concurrent inserts without leaking another user's data.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,44822));
  select id into existing_id from public.fomo_watch_items where user_id=uid and chain=p_chain and token_address=cleaned;
  if existing_id is not null then return pg_catalog.jsonb_build_object('id',existing_id,'chain',p_chain,'token_address',cleaned); end if;
  if (select count(*) from public.fomo_watch_items where user_id=uid)>=20 then
    raise exception 'watchlist limit reached' using errcode='22023';
  end if;
  insert into public.fomo_watch_items(user_id,chain,token_address) values(uid,p_chain,cleaned) returning id into existing_id;
  return pg_catalog.jsonb_build_object('id',existing_id,'chain',p_chain,'token_address',cleaned);
end $$;
revoke all on function public.fomo_watch_add(text,text) from public, anon;
grant execute on function public.fomo_watch_add(text,text) to authenticated;

-- Pseudonymous aggregate. Requires an actual DB-granted administrator AND MFA AAL2.
create or replace function public.fomo_admin_summary()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null or auth.role()<>'authenticated' or coalesce(auth.jwt()->>'aal','')<>'aal2'
     or not exists(select 1 from public.fomo_admin_grants where user_id=uid) then
    raise exception 'admin mfa required' using errcode='42501';
  end if;
  return pg_catalog.jsonb_build_object(
    'watchedAssets',(select count(*) from public.fomo_watch_items w where exists(select 1 from public.fomo_consent_current c where c.user_id=w.user_id and c.purpose='watchlist_monitoring' and c.status='active')),
    'watchlistUsers',(select count(distinct w.user_id) from public.fomo_watch_items w where exists(select 1 from public.fomo_consent_current c where c.user_id=w.user_id and c.purpose='watchlist_monitoring' and c.status='active')),
    'marketingPending',(select count(*) from public.fomo_consent_current where purpose='marketing_email' and status='pending_confirmation'),
    'marketingWithdrawn',(select count(*) from public.fomo_consent_current where purpose='marketing_email' and status='withdrawn'),
    'marketingActive',0,
    'campaignSendingEnabled',false
  );
end $$;
revoke all on function public.fomo_admin_summary() from public, anon;
grant execute on function public.fomo_admin_summary() to authenticated;
commit;
