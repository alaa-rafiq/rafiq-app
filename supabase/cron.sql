-- Runs every 5 minutes: asks the Edge Function to send missed-dose pushes.
select cron.unschedule(jobid) from cron.job where jobname in ('rafiq-missed-dose-push','rafiq-keepalive');
select cron.schedule('rafiq-missed-dose-push', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://pgclusgbllxxqvwfduav.supabase.co/functions/v1/missed-dose-push',
    headers := jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_vz9_7xqmlusL1eZTbhPkvw_sQY7XbfZ'),
    body := '{}'::jsonb
  );
$$);
-- Once a day: a real query through the public API (an RPC), so the free project never looks idle.
create or replace function public.keepalive() returns timestamptz language sql stable security invoker set search_path = public as $$ select now() $$;
grant execute on function public.keepalive() to anon, authenticated;
select cron.schedule('rafiq-keepalive', '0 3 * * *', $$
  select net.http_post(
    url := 'https://pgclusgbllxxqvwfduav.supabase.co/rest/v1/rpc/keepalive',
    headers := jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_vz9_7xqmlusL1eZTbhPkvw_sQY7XbfZ'),
    body := '{}'::jsonb
  );
$$);
select jobname, schedule, active from cron.job order by jobname;
notify pgrst, 'reload schema';
