import { describe, expect, it } from "vitest"

import { CheckoutInputError, resolveCheckoutCart } from "@/libs/payment/resolveCheckoutCart"

const product = { id: "tray", price: 12, on_stock: 2, variants: null }
const line = { productId: product.id, quantity: 1 }

describe("resolveCheckoutCart", () => {
  it("combines separate personalized lines for the same option", () => {
    const variants = [{ id: "blue", label: "Blue", price: 12, quantity: 2 }]
    const blueLine = { ...line, variantId: "blue" }

    expect(() => resolveCheckoutCart([
      { ...blueLine, designId: "first", quantity: 2 },
      { ...blueLine, designId: "second" },
    ], [{ ...product, variants }])).toThrow(CheckoutInputError)
  })

  it("inherits remaining stock on legacy options and honors explicit zero stock", () => {
    const variants = [
      { id: "legacy", label: "Large" },
      { id: "out", label: "Small", price: 10, quantity: 0 },
    ]
    const catalog = [{ ...product, variants }]

    expect(resolveCheckoutCart([{ ...line, variantId: "legacy", quantity: 2 }], catalog)[0].variant)
      .toMatchObject({ price: 12, quantity: 2 })
    expect(() => resolveCheckoutCart([{ ...line, variantId: "out" }], catalog)).toThrow(CheckoutInputError)
  })

  it("rejects a product with invalid saved options instead of treating it as variantless", () => {
    expect(() => resolveCheckoutCart([line], [{ ...product, variants: [{ id: "broken" }] }]))
      .toThrow("The product options are unavailable")
  })
})
