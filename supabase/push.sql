-- Phone push for caregivers + daily keep-alive. Run once in the Supabase SQL editor.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  tz text not null default 'Africa/Cairo',
  lang text not null default 'ar',
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy ps_own on public.push_subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.push_sent (
  key text primary key,
  sent_at timestamptz not null default now()
);
alter table public.push_sent enable row level security; -- no policies: only the service role can use it

-- The Edge Function uses the service role, which needs explicit table access here.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
