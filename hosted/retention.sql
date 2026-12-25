-- Supabase only. Retire the sample inbox without modifying its data.
revoke select,insert,delete on piik.staging_mail from piik_gate;
create extension if not exists pg_cron;
select cron.schedule('piik-expire-contacts','17 * * * *',$job$
  select piik.expire_contacts();
  delete from cron.job_run_details where jobid in
    (select jobid from cron.job where jobname='piik-expire-contacts' and username=current_user)
    and end_time < now()-interval '7 days';
$job$);
