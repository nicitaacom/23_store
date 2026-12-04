import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { POST } from "./route"

const services = vi.hoisted(() => ({ send: vi.fn(), retrieve: vi.fn(), getWallet: vi.fn(), getUser: vi.fn() }))
vi.mock("@/libs/resend", () => ({ resend: { emails: { send: services.send } } }))
vi.mock("@/libs/stripe", () => ({ stripe: { checkout: { sessions: { retrieve: services.retrieve } } } }))
vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => ({ get: services.getWallet }) } }))
vi.mock("@/libs/supabase/supabaseRouteHandler", () => ({ supabaseRouteHandler: async () => ({ auth: { getUser: services.getUser } }) }))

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
    services.send.mockResolvedValue({ data: { id: "test-mail-id" } })
    services.getUser.mockResolvedValue({ data: { user: null } })
  })

  afterEach(() => vi.unstubAllEnvs())

  it("sends a paid hosted checkout receipt from the payment address", async () => {
    services.retrieve.mockResolvedValue({ payment_status: "paid", customer_details: { email } })
    expect((await sendEmail({ fromEmailUsername: "payment", sessionId })).status).toBe(200)
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({ from: "Joki <payment@jokik.fi>", to: email }))
  })

  it.each([
    { payment_status: "unpaid", customer_details: { email } },
    { payment_status: "paid", customer_details: { email: "someone-else@example.test" } },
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
    expect((await sendEmail({ to: "support@jokik.fi" })).status).toBe(200)
    expect(services.send).toHaveBeenCalledWith(expect.objectContaining({ from: "Joki <support@jokik.fi>" }))
    expect(services.retrieve).not.toHaveBeenCalled()
    expect(services.getWallet).not.toHaveBeenCalled()
  })

  it("rejects support emails sent to a recipient other than the store support address", async () => {
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL = "Joki <support@joki.example>"
    const req = new Request("http://localhost/api/send-email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ to: "victim@example.com", subject: "Hi", html: "<p>Hi</p>" }),
    })
    const response = await POST(req)
    expect(response.status).toBe(400)
    expect(services.send).not.toHaveBeenCalled()
  })

  it("allows support emails sent to the store support address", async () => {
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL = "Joki <support@joki.example>"
    vi.mocked(services.send).mockResolvedValue({ data: { id: "msg_1" }, error: null } as never)
    const req = new Request("http://localhost/api/send-email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ to: "support@joki.example", subject: "Help", html: "<p>Help</p>" }),
    })
    const response = await POST(req)
    expect(response.status).toBe(200)
    expect(services.send).toHaveBeenCalledOnce()
  })
})
