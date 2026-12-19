import { beforeEach, describe, expect, it, vi } from "vitest"

import { TProductAfterDB } from "@/ts/product/TProductAfterDB"
import useCartStore from "@/store/user/cartStore"

const cartStorage = vi.hoisted(() => ({ getProducts: vi.fn(), saveProducts: vi.fn() }))
const selectProducts = vi.hoisted(() => vi.fn())

vi.mock("@/utils/getStorage", () => ({ getStorage: () => cartStorage }))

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
  default: { from: () => ({ select: () => ({ in: selectProducts }) }) },
}))

beforeEach(() => {
  useCartStore.setState({ products: {}, productsData: [], hasRemovedProductsWarning: false })
  selectProducts.mockReset()
  cartStorage.getProducts.mockReset()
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

describe("cartStore removed products warning", () => {
  const removedLine = { id: "removed-product", quantity: 1, variantId: null }
  const availableLine = { id: "available-product", quantity: 2, variantId: null }

  it("keeps a warning for an item removed during cart initialization", async () => {
    vi.stubGlobal("window", {})
    try {
      cartStorage.getProducts.mockResolvedValue({ removed: removedLine })
      selectProducts.mockResolvedValue({ data: [], error: null })

      await useCartStore.getState().initialize()
      await useCartStore.getState().selectProductsData()

      expect(useCartStore.getState()).toMatchObject({
        products: {},
        productsData: [],
        hasRemovedProductsWarning: true,
      })
      expect(selectProducts).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("warns about removed items while keeping the available cart lines", async () => {
    useCartStore.setState({ products: { removed: removedLine, available: availableLine } })
    selectProducts.mockResolvedValue({ data: [{ id: availableLine.id, price: 10 }], error: null })

    const selectProductsDataResp = await useCartStore.getState().selectProductsData()

    expect(selectProductsDataResp).toMatchObject([{ id: availableLine.id, quantity: 2 }])
    expect(useCartStore.getState().products).toEqual({ available: availableLine })
    expect(useCartStore.getState().hasRemovedProductsWarning).toBe(true)

    useCartStore.setState({ hasRemovedProductsWarning: false })
    await useCartStore.getState().selectProductsData()
    expect(useCartStore.getState().hasRemovedProductsWarning).toBe(false)
  })

  it("does not requeue a warning when an overlapping refresh finishes later", async () => {
    useCartStore.setState({ products: { removed: removedLine } })
    let finishPendingCheck = () => {}
    selectProducts.mockImplementationOnce(() => new Promise(resolve => {
      finishPendingCheck = () => resolve({ data: [], error: null })
    }))
    selectProducts.mockResolvedValueOnce({ data: [], error: null })

    const pendingRefresh = useCartStore.getState().selectProductsData()
    await useCartStore.getState().selectProductsData()
    expect(useCartStore.getState().hasRemovedProductsWarning).toBe(true)

    useCartStore.setState({ hasRemovedProductsWarning: false })
    finishPendingCheck()
    await pendingRefresh
    expect(useCartStore.getState().hasRemovedProductsWarning).toBe(false)
  })

  it("does not report a failed product lookup as a deletion", async () => {
    const products = { available: availableLine }
    const error = new Error("Network unavailable")
    useCartStore.setState({ products })
    selectProducts.mockResolvedValue({ data: null, error })

    await expect(useCartStore.getState().selectProductsData()).rejects.toThrow("Network unavailable")
    expect(useCartStore.getState()).toMatchObject({ products, hasRemovedProductsWarning: false })
  })
})
