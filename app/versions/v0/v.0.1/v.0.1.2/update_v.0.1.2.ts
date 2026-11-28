import { sendEmailToAllUsersAction } from "@/sdk/Version/actions/sendEmailToAllUsersAction"
import { versionSDK } from "@/sdk/Version/VersionSDK"

export const announcementVersion = "0.1.2"

async function prepareAnnouncement(): Promise<void | string> {
  return versionSDK.executeSQL(`
    DO $queue_email$
    BEGIN
      PERFORM pg_advisory_xact_lock(23, 1);
      INSERT INTO public."23_versions" (version) VALUES ('${announcementVersion}')
      ON CONFLICT (version) DO NOTHING;
      IF FOUND THEN
        INSERT INTO public."23_version_email_deliveries" (version, email)
        SELECT DISTINCT '${announcementVersion}', lower(btrim(email))
        FROM public."23_users"
        WHERE email_confirmed_at IS NOT NULL AND btrim(email) <> '';
      END IF;
    END
    $queue_email$;
  `)
}

export async function updateV_0_1_2(): Promise<void | string> {
  const websiteUrl = process.env.NEXT_PUBLIC_PRODUCTION_URL
  if (!websiteUrl || !process.env.RESEND_SECRET) {
    return "Set NEXT_PUBLIC_PRODUCTION_URL and RESEND_SECRET to send the release email."
  }

  const prepareError = await prepareAnnouncement()
  if (prepareError) return prepareError

  const subject = `Jokik has been updated to version ${announcementVersion}`
  const deliveryError = await sendEmailToAllUsersAction(
    announcementVersion, { text: `${subject}.\n\nVisit the store at ${websiteUrl}` }, subject, "updates",
  )
  if (deliveryError) return deliveryError

  return versionSDK.executeSQL(`
    UPDATE public."23_versions"
    SET applied_at = now()
    WHERE version = '${announcementVersion}' AND applied_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public."23_version_email_deliveries"
        WHERE version = '${announcementVersion}' AND status = 'pending'
      );
  `)
}
