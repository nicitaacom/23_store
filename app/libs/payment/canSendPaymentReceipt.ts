import { supabaseRouteHandler } from "@/libs/supabase/supabaseRouteHandler"

type TWalletReceiptIntent = { id?: string; status?: string; userId?: string | null }

async function hasReceiptAccount(userId: string, email: string): Promise<boolean> {
  const supabase = await supabaseRouteHandler()
  const { data, error } = await supabase.auth.getUser()
  if (error && error.name !== "AuthSessionMissingError") throw error
  return data.user?.id === userId && data.user.email?.trim().toLowerCase() === email
}

export async function canSendPaymentReceipt(email: string, sessionId: unknown, walletIntentId: unknown): Promise<boolean> {
  const recipient = email.trim().toLowerCase()
  if (typeof sessionId === "string" && /^cs_(?:test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    const { stripe } = await import("@/libs/stripe")
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    if (session.payment_status !== "paid") return false
    if (session.customer_details?.email?.trim().toLowerCase() === recipient) return true
    return session.client_reference_id ? hasReceiptAccount(session.client_reference_id, recipient) : false
  }

  if (typeof walletIntentId !== "string" || !/^[0-9a-f-]{36}$/i.test(walletIntentId)) return false
  const { Redis } = await import("@upstash/redis")
  const redis = Redis.fromEnv()
  const getIntentResp = await redis.get<string | TWalletReceiptIntent>(
    `payment:wallet:intent:${walletIntentId}`,
  )
  const intent = typeof getIntentResp === "string" ? JSON.parse(getIntentResp) as TWalletReceiptIntent | null : getIntentResp
  if (intent?.id !== walletIntentId || intent.status !== "paid" || !intent.userId) return false
  return hasReceiptAccount(intent.userId, recipient)
}
