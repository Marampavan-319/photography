create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
revoke usage on schema net from public,anon,authenticated;
revoke all privileges on all tables in schema net from public,anon,authenticated;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
select cron.schedule('mindful-order-photo-retention-hourly','15 * * * *',$job$
 select net.http_post(
    url:='https://tlojhceaanyuqezczjmu.supabase.co/functions/v1/order-photo-retention',
    headers:=jsonb_build_object('Content-Type','application/json','x-retention-token',(select decrypted_secret from vault.decrypted_secrets where name='mindful_order_photo_retention_token')),
    body:='{}'::jsonb,timeout_milliseconds:=120000
 )
$job$);