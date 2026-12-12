import { beforeEach, describe, expect, it, vi } from "vitest"

import { TProductAfterDB } from "@/ts/product/TProductAfterDB"
import useCartStore from "@/store/user/cartStore"

const trackingState = vi.hoisted(() => ({
  events: [] as Record<string, unknown>[],
}))

vi.mock("@/utils/trackBuyingFlowEvent", () => ({
  trackBuyingFlowEvent: (event: Record<string, unknown>) => trackingState.events.push(event),
}))

vi.mock("@/store/user/useUser", () => ({
  default: { getState: () => ({ user: null }) },
}))

vi.mock("@/libs/supabase/supabaseClient", () => ({
  default: { from: vi.fn() },
}))

beforeEach(() => {
  useCartStore.setState({ products: {}, productsData: [] })
  trackingState.events.length = 0
})

describe("cartStore buying-flow event", () => {
  it("sends add_to_cart for a new cart key", () => {
    useCartStore.getState().increaseProductQuantity("product-1")

    expect(trackingState.events).toEqual([{ event: "add_to_cart", productId: "product-1" }])
  })

  it("stays silent for a quantity increase", () => {
    useCartStore.setState({ products: { "product-1": { id: "product-1", quantity: 1, variantId: null, designId: null } } })

    useCartStore.getState().increaseProductQuantity("product-1")

    expect(trackingState.events).toHaveLength(0)
  })

  it("stays silent for a sold-out line", () => {
    useCartStore.setState({
      productsData: [
        {
          cartKey: "product-1",
          selectedVariant: { quantity: 0 },
        } as unknown as TProductAfterDB,
      ],
    })

    useCartStore.getState().increaseProductQuantity("product-1")

    expect(trackingState.events).toHaveLength(0)
  })

  it("caps all designs for the same option and removes just the selected line", () => {
    const cart = useCartStore.getState()

    expect(cart.increaseProductQuantity("product-1", "blue", "first", 2)).toBe(true)
    expect(cart.increaseProductQuantity("product-1", "blue", "second", 2)).toBe(true)
    expect(cart.increaseProductQuantity("product-1", "blue", "second", 2)).toBe(false)
    cart.decreaseProductQuantity("product-1", "blue", "first")

    expect(Object.keys(useCartStore.getState().products)).toEqual(["product-1::blue::second"])
    expect(cart.increaseProductQuantity("product-1", "blue", "second", 2)).toBe(true)
    cart.clearProductQuantity("product-1", "blue", "second")
    expect(useCartStore.getState().products).toEqual({})
  })
})
