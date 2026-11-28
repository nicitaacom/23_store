-- Each command runs as postgres. Keep existing job IDs, commands, schedules and active flags.
SELECT cron.schedule(planned.job_name, planned.schedule, planned.command)
FROM (VALUES
  ('cleanup_anonymous_tickets', '0 3 * * *', $job$
    DELETE FROM public."23_tickets" ticket
    WHERE starts_with(ticket.owner_id, 'anonymousId_')
      AND ticket.created_at < now() - interval '1 month'
      AND NOT EXISTS (
        SELECT 1 FROM public."23_messages" message
        WHERE message.ticket_id = ticket.id
          AND message.sender_id = ticket.owner_id
          AND message.created_at > now() - interval '1 month'
      );
  $job$),
  ('weekly_ai_price_proposals', '0 3 * * 1', $job$
    SELECT net.http_post(
      url := site.decrypted_secret || '/api/webhooks/prices',
      headers := jsonb_build_object('Authorization', 'Bearer ' || token.decrypted_secret, 'Content-Type', 'application/json'),
      body := '{}'::jsonb, timeout_milliseconds := 60000
    )
    FROM vault.decrypted_secrets site, vault.decrypted_secrets token
    WHERE site.name = 'price_webhook_base_url' AND token.name = 'price_webhook_secret';
  $job$),
  ('keys_check', '0 4 * * *', $job$
    SELECT net.http_post(
      url := site.decrypted_secret || '/api/webhooks/check-envs',
      headers := jsonb_build_object('Authorization', 'Bearer ' || token.decrypted_secret, 'Content-Type', 'application/json'),
      body := '{}'::jsonb, timeout_milliseconds := 60000
    )
    FROM vault.decrypted_secrets site, vault.decrypted_secrets token
    WHERE site.name = 'keys_webhook_base_url' AND token.name = 'keys_webhook_secret';
  $job$),
  ('cleanup_guest_support_images', '5 3 * * 0', $job$
    SELECT net.http_post(
      url := site.decrypted_secret || '/api/storage/cleanup',
      headers := jsonb_build_object('Authorization', 'Bearer ' || token.decrypted_secret, 'Content-Type', 'application/json'),
      body := '{"mode":"guests","start":true}'::jsonb, timeout_milliseconds := 60000
    )
    FROM vault.decrypted_secrets site, vault.decrypted_secrets token
    WHERE site.name = 'keys_webhook_base_url' AND token.name = 'keys_webhook_secret';
  $job$),
  ('23_storage_staging_cleanup', '15 3 * * *', $job$
    SELECT net.http_post(
      url := site.decrypted_secret || '/api/storage/cleanup',
      headers := jsonb_build_object('Authorization', 'Bearer ' || token.decrypted_secret, 'Content-Type', 'application/json'),
      body := '{"mode":"staging","start":true}'::jsonb, timeout_milliseconds := 60000
    )
    FROM vault.decrypted_secrets site, vault.decrypted_secrets token
    WHERE site.name = 'keys_webhook_base_url' AND token.name = 'keys_webhook_secret';
  $job$),
  ('23_storage_cleanup_resume', '7,17,27,37,47,57 * * * *', $job$
    SELECT net.http_post(
      url := site.decrypted_secret || '/api/storage/cleanup',
      headers := jsonb_build_object('Authorization', 'Bearer ' || token.decrypted_secret, 'Content-Type', 'application/json'),
      body := '{"mode":"both","start":false}'::jsonb, timeout_milliseconds := 60000
    )
    FROM vault.decrypted_secrets site, vault.decrypted_secrets token
    WHERE site.name = 'keys_webhook_base_url' AND token.name = 'keys_webhook_secret';
  $job$)
) AS planned(job_name, schedule, command)
WHERE NOT EXISTS (SELECT 1 FROM cron.job job WHERE job.jobname = planned.job_name);
