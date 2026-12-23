import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { POST } from "@/api/create-paypal-session/route"

const stripeRequests = vi.hoisted(() => ({ createSession: vi.fn(), createCustomer: vi.fn() }))
const catalog = vi.hoisted(() => ({ variants: null as unknown, designs: [] as Array<{ id: string; product_id: string; variant_id: string | null }> }))

vi.mock("@/libs/payment/getAuthenticatedPaymentUserId", () => ({ getAuthenticatedPaymentUserId: async () => null }))
vi.mock("@/libs/supabase/supabaseAdmin", () => ({
  supabaseAdmin: {
    from: (table: string) => ({ select: () => ({ in: async () => ({
      error: null,
      data: table === "23_products"
        ? [{ id: "prod_fixture", price: 12, on_stock: 2, translations: { fi: { title: "Desk tray" } }, img_url: [], variants: catalog.variants }]
        : catalog.designs,
    }) }) }),
  },
}))
vi.mock("@/libs/stripe", () => ({ stripe: {
  checkout: { sessions: { create: stripeRequests.createSession } },
  customers: { create: stripeRequests.createCustomer },
} }))

describe("PayPal Checkout Session", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    catalog.variants = null
    catalog.designs = []
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("NEXT_PUBLIC_PRODUCTION_URL", "https://www.jokik.fi")
    stripeRequests.createSession.mockResolvedValue({ url: "https://checkout.stripe.com/pay/fixture", lastResponse: { requestId: "req_fixture" } })
  })

  afterEach(() => vi.unstubAllEnvs())

  it.each([null, "guest@example.test"])("starts hosted checkout with email %s and leaves customer creation to Stripe", async email => {
    const response = await POST(new Request("https://www.jokik.fi/api/create-paypal-session", {
      method: "POST",
      body: JSON.stringify({ products: [{ productId: "prod_fixture", quantity: 1 }], email }),
    }))

    expect(response.status).toBe(200)
    expect(stripeRequests.createCustomer).not.toHaveBeenCalled()
    expect(stripeRequests.createSession).toHaveBeenCalledWith(expect.objectContaining({
      customer_email: email ?? undefined,
      payment_method_types: ["paypal"],
      shipping_address_collection: { allowed_countries: ["FI"] },
      cancel_url: "https://www.jokik.fi/payment/?status=canceled",
    }))
  })

  it("rejects an old cart quantity before creating a hosted session", async () => {
    const response = await POST(new Request("https://www.jokik.fi/api/create-paypal-session", {
      method: "POST",
      body: JSON.stringify({ products: [{ productId: "prod_fixture", quantity: 3 }] }),
    }))

    expect(response.status).toBe(409)
    expect(stripeRequests.createSession).not.toHaveBeenCalled()
  })

  it("counts personalized lines together against one option's stock", async () => {
    catalog.variants = [{ id: "blue", label: "Blue", price: 12, quantity: 2 }]
    catalog.designs = ["first", "second"].map(id => ({ id, product_id: "prod_fixture", variant_id: "blue" }))
    const response = await POST(new Request("https://www.jokik.fi/api/create-paypal-session", {
      method: "POST",
      body: JSON.stringify({ products: [
        { productId: "prod_fixture", variantId: "blue", designId: "first", quantity: 2 },
        { productId: "prod_fixture", variantId: "blue", designId: "second", quantity: 1 },
      ] }),
    }))

    expect(response.status).toBe(409)
    expect(stripeRequests.createSession).not.toHaveBeenCalled()
  })

  it("uses product stock for a legacy option without its own quantity", async () => {
    catalog.variants = [{ id: "legacy", label: "Large" }]
    const response = await POST(new Request("https://www.jokik.fi/api/create-paypal-session", {
      method: "POST",
      body: JSON.stringify({ products: [{ productId: "prod_fixture", variantId: "legacy", quantity: 2 }] }),
    }))

    expect(response.status).toBe(200)
    expect(stripeRequests.createSession).toHaveBeenCalledOnce()
  })
})
