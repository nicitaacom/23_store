import { supabaseRouteHandler } from "@/libs/supabase/supabaseRouteHandler"

type TWalletReceiptIntent = { id?: string; status?: string; userId?: string | null }

async function getReceiptAccountEmail(userId: string): Promise<string | null> {
  const supabase = await supabaseRouteHandler()
  const { data, error } = await supabase.auth.getUser()
  if (error && error.name !== "AuthSessionMissingError") throw error
  if (data.user?.id !== userId) return null
  return data.user.email?.trim() || null
}

export async function getPaymentReceiptRecipient(sessionId: unknown, walletIntentId: unknown): Promise<string | null> {
  if (typeof sessionId === "string" && /^cs_(?:test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    const { stripe } = await import("@/libs/stripe")
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    if (session.payment_status !== "paid") return null
    const checkoutEmail = session.customer_details?.email?.trim()
    if (checkoutEmail) return checkoutEmail
    return session.client_reference_id ? getReceiptAccountEmail(session.client_reference_id) : null
  }

  if (typeof walletIntentId !== "string" || !/^[0-9a-f-]{36}$/i.test(walletIntentId)) return null
  const { Redis } = await import("@upstash/redis")
  const redis = Redis.fromEnv()
  const getIntentResp = await redis.get<string | TWalletReceiptIntent>(
    `payment:wallet:intent:${walletIntentId}`,
  )
  const intent = typeof getIntentResp === "string" ? JSON.parse(getIntentResp) as TWalletReceiptIntent | null : getIntentResp
  if (intent?.id !== walletIntentId || intent.status !== "paid" || !intent.userId) return null
  return getReceiptAccountEmail(intent.userId)
}
