-- RAFIQ scheduled jobs.
-- Before running this file, store these values in Supabase Vault:
--   rafiq_project_url       = https://<PROJECT_REF>.supabase.co
--   rafiq_publishable_key   = your sb_publishable_... key (public key)
--   rafiq_missed_dose_secret = a long random secret (same value as the
--                              MISSED_DOSE_CRON_SECRET Edge Function secret)
-- Set the Edge Function secret with:
--   supabase secrets set MISSED_DOSE_CRON_SECRET='<same-long-random-secret>'
-- Never commit the secret itself to Git.

select cron.unschedule(jobid)
from cron.job
where jobname in ('rafiq-missed-dose-push', 'rafiq-keepalive');

select cron.schedule('rafiq-missed-dose-push', '*/5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'rafiq_project_url') || '/functions/v1/missed-dose-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'rafiq_publishable_key'),
      'x-rafiq-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'rafiq_missed_dose_secret')
    ),
    body := '{}'::jsonb
  );
$$);

-- Lightweight keepalive RPC. It exposes no patient data.
create or replace function public.keepalive()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$ select pg_catalog.now() $$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;

select cron.schedule('rafiq-keepalive', '0 3 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'rafiq_project_url') || '/rest/v1/rpc/keepalive',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'rafiq_publishable_key')
    ),
    body := '{}'::jsonb
  );
$$);

select jobname, schedule, active from cron.job order by jobname;
notify pgrst, 'reload schema';
