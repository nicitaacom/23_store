import { setTimeout } from "node:timers/promises"

import type { TReleaseEmailBody } from "../types/TReleaseEmailBody"
import { getStoreEmailSender, type TEmailSenderUsername } from "@/libs/resendSender"
import { supabaseAdmin } from "@/libs/supabase/supabaseAdmin"
import type { Tables } from "@/ts/types_db"

type Delivery = Pick<Tables<"23_version_email_deliveries">, "id" | "email" | "first_attempt_at">

// Leave room for network time and clock differences within Resend's 24-hour idempotency window.
const RETRY_WINDOW_MS = 23 * 60 * 60 * 1000
const PAGE_SIZE = 100

export async function sendEmailToUserAction(
  email: string,
  content: TReleaseEmailBody,
  subject: string,
  fromEmailUsername: TEmailSenderUsername,
  idempotencyKey?: string,
): Promise<void | string> {
  if (!process.env.RESEND_SECRET) return "Configure the project's Resend key."

  const { resend } = await import("@/libs/resend")
  // The installed Resend SDK accepts idempotency headers through fetchRequest.
  const { data, error } = await resend.fetchRequest<{ id: string }>("/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resend.key}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from: getStoreEmailSender(fromEmailUsername),
      to: [email],
      subject,
      ...(typeof content === "string" ? { html: content } : content),
    }),
    signal: AbortSignal.timeout(15_000),
  })

  if (error || !data?.id) return `Resend did not confirm an email (${error?.name ?? "missing email ID"}).`
}

async function sendQueuedEmail(
  delivery: Delivery,
  version: string,
  content: TReleaseEmailBody,
  subject: string,
  fromEmailUsername: TEmailSenderUsername,
): Promise<void | string> {
  let firstAttempt = delivery.first_attempt_at
  if (!firstAttempt) {
    // eslint-disable-next-line local-rules/use-rls-supabase-client -- The release command uses the service role to record queued delivery attempts.
    const { data, error } = await supabaseAdmin.from("23_version_email_deliveries")
      .update({ first_attempt_at: new Date().toISOString() })
      .eq("id", delivery.id)
      .eq("status", "pending")
      .is("first_attempt_at", null)
      .select("first_attempt_at")
      .maybeSingle()
    if (error) return `Could not record the email attempt (${error.code}).`
    firstAttempt = data?.first_attempt_at ?? null
  }
  if (!firstAttempt) return
  if (Date.now() - Date.parse(firstAttempt) >= RETRY_WINDOW_MS) return "An email attempt needs reconciliation in Resend."

  const sendError = await sendEmailToUserAction(
    delivery.email, content, subject, fromEmailUsername, `23-store-release/${version}/${delivery.id}`,
  )
  if (sendError) return sendError

  // eslint-disable-next-line local-rules/use-rls-supabase-client -- The release command owns version delivery records.
  const { error } = await supabaseAdmin.from("23_version_email_deliveries")
    .update({ status: "sent" })
    .eq("id", delivery.id)
    .eq("status", "pending")
  if (error) return `Could not record the email delivery (${error.code}).`
}

export async function sendEmailToAllUsersAction(
  version: string,
  content: TReleaseEmailBody,
  subject: string,
  fromEmailUsername: TEmailSenderUsername,
): Promise<void | string> {
  if (!process.env.RESEND_SECRET) return "Configure the project's Resend key."

  let after: string | undefined
  let deliveryError: string | undefined
  while (true) {
    // eslint-disable-next-line local-rules/use-rls-supabase-client -- Only the service-role release command reads the recipient queue.
    let query = supabaseAdmin.from("23_version_email_deliveries")
      .select("id, email, first_attempt_at")
      .eq("version", version)
      .eq("status", "pending")
      .order("id")
      .limit(PAGE_SIZE)
    if (after) query = query.gt("id", after)
    const { data: deliveries, error } = await query
    if (error) return `Could not read pending release emails (${error.code}).`
    if (!deliveries.length) return deliveryError

    for (const delivery of deliveries) {
      after = delivery.id
      const sendError = await sendQueuedEmail(delivery, version, content, subject, fromEmailUsername)
      if (sendError) deliveryError ??= sendError
      await setTimeout(550)
    }
  }
}
