-- WAMI community reports: pilot schema
-- Execute this in Supabase SQL Editor. Enable anonymous access only for a controlled test.
-- For public production, put inserts behind a rate-limited Edge Function and moderation.

create extension if not exists pgcrypto;

create table if not exists public.wami_reports (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('danger','accident','works','traffic','closed','police')),
  label text not null check (char_length(label) between 1 and 40),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists wami_reports_expiry_idx on public.wami_reports (expires_at desc);
alter table public.wami_reports enable row level security;
grant select, insert on public.wami_reports to anon, authenticated;
revoke update, delete on public.wami_reports from anon, authenticated;

drop policy if exists "read active WAMI reports" on public.wami_reports;
create policy "read active WAMI reports"
on public.wami_reports for select
to anon, authenticated
using (expires_at > now());

drop policy if exists "create short-lived WAMI reports" on public.wami_reports;
create policy "create short-lived WAMI reports"
on public.wami_reports for insert
to anon, authenticated
with check (
  expires_at > now()
  and expires_at <= now() + interval '24 hours'
  and created_at <= now() + interval '5 minutes'
  and char_length(label) between 1 and 40
);

-- Optional cleanup: schedule this function with Supabase Cron if your plan supports it.
create or replace function public.delete_expired_wami_reports()
returns void
language sql
security definer
as $$
  delete from public.wami_reports where expires_at <= now();
$$;
