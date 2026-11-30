-- Runs every 5 minutes: asks the Edge Function to send missed-dose pushes.
select cron.unschedule(jobid) from cron.job where jobname in ('rafiq-missed-dose-push','rafiq-keepalive');
select cron.schedule('rafiq-missed-dose-push', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://pgclusgbllxxqvwfduav.supabase.co/functions/v1/missed-dose-push',
    headers := jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_vz9_7xqmlusL1eZTbhPkvw_sQY7XbfZ'),
    body := '{}'::jsonb
  );
$$);
-- Once a day: a real read through the public API, so the free project never looks idle.
select cron.schedule('rafiq-keepalive', '0 3 * * *', $$
  select net.http_get(
    url := 'https://pgclusgbllxxqvwfduav.supabase.co/rest/v1/profiles?select=id&limit=1',
    headers := jsonb_build_object('apikey','sb_publishable_vz9_7xqmlusL1eZTbhPkvw_sQY7XbfZ')
  );
$$);
select jobname, schedule, active from cron.job order by jobname;
