import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { POST as createCheckout } from "@/api/create-checkout-session/route"
import { POST as getCustomer } from "@/api/customer/route"
import { getCustomerEmailFn } from "@/[locale]/(site)/payment/functions/getCustomerEmailFn"
import { POST } from "@/api/send-email/route"

const services = vi.hoisted(() => ({ send: vi.fn(), createSession: vi.fn(), retrieve: vi.fn(), getWallet: vi.fn(), getUser: vi.fn(), getCustomerEmail: vi.fn() }))
vi.mock("@/sdk/ProductsSDK/ProductsSDK", () => ({ productsSDK: { getCustomerEmail: services.getCustomerEmail } }))
vi.mock("@/store/ui/useToast", () => ({ default: { getState: () => ({ show: vi.fn() }) } }))
vi.mock("@/libs/resend", () => ({ resend: { emails: { send: services.send } } }))
vi.mock("@/libs/stripe", () => ({ stripe: { checkout: { sessions: { create: services.createSession, retrieve: services.retrieve } } } }))
vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => ({ get: services.getWallet }) } }))
vi.mock("@/libs/supabase/supabaseRouteHandler", () => ({ supabaseRouteHandler: async () => ({ auth: { getUser: services.getUser } }) }))

vi.mock("@/libs/supabase/supabaseAdmin", () => ({
  default: { from: () => ({ select: () => ({ in: async () => ({
    data: [{ id: "test-product", price: 10, on_stock: 2, variants: null, img_url: [], translations: { fi: { title: "Test product" } } }],
    error: null,
  }) }) }) },
}))

const email = "buyer@example.test"
const sessionId = "cs_test_receipt123"
const walletIntentId = "11111111-1111-4111-8111-111111111111"

function sendEmail(fields: Record<string, unknown> = {}) {
  return POST(new Request("https://jokik.fi/api/send-email", {
    method: "POST",
    body: JSON.stringify({ to: email, subject: "Order confirmed", html: "<p>Receipt</p>", ...fields }),
  }))
}

describe("order receipt sender", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_EMAIL", "support@jokik.fi")
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_NOTIFICATION_EMAIL", "notifications@jokik.fi")
    vi.stubEnv("NEXT_PUBLIC_PRODUCTION_URL", "https://jokik.fi")
    services.send.mockResolvedValue({ data: { id: "test-mail-id" } })
    services.getUser.mockResolvedValue({ data: { user: null } })
  })

  afterEach(() => vi.unstubAllEnvs())

  it("sends a guest checkout receipt to the email entered at Stripe", async () => {
    const checkoutEmail = "Buyer@example.test"
    services.createSession.mockResolvedValue({
      url: "https://checkout.stripe.com/pay/" + sessionId,
      lastResponse: { requestId: "test-checkout-request" },
    })
    const createCheckoutResp = await createCheckout(new Request("https://jokik.fi/api/create-checkout-session", {
      method: "POST",
      body: JSON.stringify({ products: [{ productId: "test-product", quantity: 1 }] }),
    }))
    expect(createCheckoutResp.status).toBe(200)
    expect(services.createSession.mock.calls[0][0]).not.toHaveProperty("client_reference_id")
    expect(services.createSession.mock.calls[0][0].customer_email).toBeUndefined()

    services.retrieve.mockResolvedValue({ payment_status: "paid", customer_details: { email: checkoutEmail }, client_reference_id: null })
    const getCustomerResp = await getCustomer(new Request("https://jokik.fi/api/customer", {
      method: "POST",
      body: JSON.stringify({ session_id: sessionId }),
    }))
    expect(await getCustomerResp.json()).toEqual({ customerEmail: checkoutEmail })
    services.getUser.mockClear()

    expect((await sendEmail({ fromEmailUsername: "payment", sessionId })).status).toBe(200)
    expect(services.retrieve).toHaveBeenLastCalledWith(sessionId)
    expect(services.getUser).not.toHaveBeenCalled()
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({ from: "Joki <payment@jokik.fi>", to: checkoutEmail }))
  })

  it("embeds receipt images for the verified checkout email without a sender hint", async () => {
    const checkoutEmail = "Buyer@example.test"
    services.retrieve.mockResolvedValue({ payment_status: "paid", customer_details: { email: checkoutEmail } })
    const html = '<img src="cid:joki-logo"><img data-receipt-product-image="" src="/no-image-fallback.png">'

    expect((await sendEmail({ sessionId, html })).status).toBe(200)
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({
      from: "Joki <payment@jokik.fi>",
      to: checkoutEmail,
      html: expect.stringContaining('src="cid:receipt-product-fallback"'),
      attachments: [
        expect.objectContaining({ content_id: "joki-logo" }),
        expect.objectContaining({ content_id: "receipt-product-fallback" }),
      ],
    }))
  })

  it("prefers the hosted checkout email on the return page", async () => {
    const checkoutEmail = "checkout@example.test"
    services.getCustomerEmail.mockResolvedValue({ customerEmail: checkoutEmail })
    const setCustomerEmail = vi.fn()
    const setCurrentStep = vi.fn()

    await getCustomerEmailFn(vi.fn(), email, sessionId, setCustomerEmail, setCurrentStep)

    expect(services.getCustomerEmail).toHaveBeenCalledWith({ session_id: sessionId })
    expect(setCustomerEmail).toHaveBeenCalledWith(checkoutEmail)
    expect(setCurrentStep).toHaveBeenCalledWith(3)
  })

  it("uses the checkout email even when the signed-in payer's account email differs", async () => {
    services.retrieve.mockResolvedValue({
      payment_status: "paid", client_reference_id: "buyer-id", customer_details: { email: "checkout@example.test" },
    })
    services.getUser.mockResolvedValue({ data: { user: { id: "buyer-id", email } } })

    expect((await sendEmail({ fromEmailUsername: "payment", sessionId })).status).toBe(403)
    expect(services.send).not.toHaveBeenCalled()
    expect((await sendEmail({ fromEmailUsername: "payment", sessionId, to: "checkout@example.test" })).status).toBe(200)
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({ to: "checkout@example.test" }))
  })

  it("uses the payer account when a paid session has no checkout email", async () => {
    services.retrieve.mockResolvedValue({ payment_status: "paid", client_reference_id: "buyer-id", customer_details: null })
    services.getUser.mockResolvedValue({ data: { user: { id: "buyer-id", email } } })
    expect((await sendEmail({ fromEmailUsername: "payment", sessionId })).status).toBe(200)
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({ to: email }))
  })

  it.each([
    { payment_status: "unpaid", customer_details: { email } },
    { payment_status: "paid", customer_details: { email: "someone-else@example.test" } },
    { payment_status: "paid", customer_details: null, client_reference_id: null },
  ])("rejects a receipt without a confirmed payment for the recipient", async session => {
    services.retrieve.mockResolvedValue(session)
    expect((await sendEmail({ fromEmailUsername: "payment", sessionId })).status).toBe(403)
    expect(services.send).not.toHaveBeenCalled()
  })

  it("checks the account that paid the wallet intent", async () => {
    services.getWallet.mockResolvedValue({ id: walletIntentId, status: "paid", userId: "buyer-id" })
    services.getUser.mockResolvedValue({ data: { user: { id: "buyer-id", email } } })
    expect((await sendEmail({ fromEmailUsername: "payment", walletIntentId })).status).toBe(200)
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({ from: "Joki <payment@jokik.fi>", to: email }))
  })

  it("uses the support sender for ordinary messages", async () => {
    expect((await sendEmail({ from: "unused@example.test", to: "notifications@jokik.fi" })).status).toBe(200)
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({ from: "Joki <support@jokik.fi>" }))
    expect(services.retrieve).not.toHaveBeenCalled()
    expect(services.getWallet).not.toHaveBeenCalled()
  })

  it("rejects an ordinary mail request for an address outside the configured support inbox", async () => {
    expect((await sendEmail()).status).toBe(403)
    expect(services.send).not.toHaveBeenCalled()
  })

  it("requires payment authorization when a checkout ID is sent without a sender hint", async () => {
    services.retrieve.mockResolvedValue({ payment_status: "unpaid", customer_details: { email: "notifications@jokik.fi" } })
    expect((await sendEmail({ to: "notifications@jokik.fi", sessionId })).status).toBe(403)
    expect(services.send).not.toHaveBeenCalled()
  })

  it("rejects a wallet receipt requested by an account other than the payer", async () => {
    services.getWallet.mockResolvedValue({ id: walletIntentId, status: "paid", userId: "buyer-id" })
    services.getUser.mockResolvedValue({ data: { user: { id: "other-id", email } } })
    expect((await sendEmail({ fromEmailUsername: "payment", walletIntentId })).status).toBe(403)
    expect(services.send).not.toHaveBeenCalled()
  })
})
