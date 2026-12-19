import { create } from "zustand"
import { subscribeWithSelector } from "zustand/middleware"

import { TRecordCartProduct } from "@/ts/product/TRecordCartProduct"
import { TProductAfterDB } from "@/ts/product/TProductAfterDB"
import useUser from "./useUser"
import { createCartProductKey, getCartQuantityForVariant, getProductVariantById } from "@/utils/cartProducts"
import { getStorage } from "@/utils/getStorage"
import { logFn } from "@/utils/logFn"
import { normalizeProducts } from "@/utils/productVariants"
import supabaseClient from "@/libs/supabase/supabaseClient"
import { trackBuyingFlowEvent } from "@/utils/trackBuyingFlowEvent"
import { Json } from "@/ts/types_db"

interface CartStore {
  products: TRecordCartProduct
  productsData: TProductAfterDB[]
  hasRemovedProductsWarning: boolean
  keepExistingProductsRecord: (food: TRecordCartProduct) => Promise<TRecordCartProduct> // for case I user delete some food
  selectProductsData: () => Promise<TProductAfterDB[]>
  getCartQuantity: () => number
  increaseProductQuantity: (id: string, variantId?: string | null, designId?: string | null, stock?: number) => boolean
  decreaseProductQuantity: (id: string, variantId?: string | null, designId?: string | null) => void
  clearProductQuantity: (id: string, variantId?: string | null, designId?: string | null) => void
  getProductsPrice: () => number
  hasProducts: () => boolean
  clearCart: () => void
  initialize: () => Promise<void>
}

type SetState = (fn: (prevState: CartStore) => Partial<CartStore>) => void
type GetState = () => CartStore

const cartStore = (set: SetState, get: GetState): CartStore => ({
  products: {},
  productsData: [],
  hasRemovedProductsWarning: false,
  async selectProductsData() {
    const products = get().products
    if (!products || Object.values(products).length === 0) {
      set(() => ({
        productsData: [],
      }))
      return []
    }

    logFn("products - ", products)
    const keepExistingProductsRecord = get().keepExistingProductsRecord
    const existingProductsRecord = await keepExistingProductsRecord(products)
    const ids = [
      ...new Set(
        Object.values(existingProductsRecord)
          .map(product => product.id)
          .filter(Boolean),
      ),
    ]
    if (ids.length === 0) {
      set(state => state.products === products ? {
        products: existingProductsRecord,
        productsData: [],
        hasRemovedProductsWarning: true,
      } : state)
      return []
    }

    const productsResponse = await supabaseClient.from("23_products").select().in("id", ids)
    if (productsResponse.error) throw productsResponse.error

    const selectedProducts = normalizeProducts(productsResponse.data ?? [])
    const productMap = new Map(selectedProducts.map(product => [product.id, product]))

    const productsWithQuantity = Object.entries(existingProductsRecord).reduce<TProductAfterDB[]>(
      (productsData, [cartKey, cartProduct]) => {
        const productData = productMap.get(cartProduct.id)
        if (!productData) return productsData

        const selectedVariant = getProductVariantById(productData, cartProduct.variantId)
        const linePrice = selectedVariant?.price ?? productData.price

        productsData.push({
          ...productData,
          basePrice: productData.price,
          cartKey,
          price: linePrice,
          quantity: cartProduct.quantity,
          selectedVariant,
          variantId: selectedVariant?.id ?? cartProduct.variantId ?? null,
          designId: cartProduct.designId ?? null,
        })

        return productsData
      },
      [],
    )

    const availableProducts = Object.fromEntries(
      Object.entries(existingProductsRecord).filter(([, product]) => productMap.has(product.id)),
    )
    const hasRemovedProducts = Object.keys(products).length !== Object.keys(availableProducts).length

    set(state => state.products === products ? {
      products: availableProducts,
      productsData: productsWithQuantity,
      hasRemovedProductsWarning: state.hasRemovedProductsWarning || hasRemovedProducts,
    } : state)

    return productsWithQuantity
  },
  getCartQuantity() {
    //I check get().products because when I authenticated I got error
    return get().products
      ? Object.keys(get().products).reduce((accum, current) => {
          const { quantity } = get().products[current]
          accum += quantity
          return accum
        }, 0)
      : 0
  },
  increaseProductQuantity(id, variantId, designId, stock) {
    const updatedProducts = { ...get().products }
    const cartKey = createCartProductKey(id, variantId, designId)

    const lineData = get().productsData.find(line => line.cartKey === cartKey)
    const availableStock = stock ?? lineData?.selectedVariant?.quantity ?? lineData?.on_stock
    if (availableStock !== undefined && getCartQuantityForVariant(updatedProducts, id, variantId) + 1 > availableStock) return false

    const updatedProductsData = get().productsData.map(productData =>
      productData.cartKey === cartKey ? { ...productData, quantity: productData.quantity + 1 } : productData,
    )
    const product = updatedProducts[cartKey]

    if (product) {
      updatedProducts[cartKey] = { ...product, quantity: product.quantity + 1 }
    } else {
      updatedProducts[cartKey] = {
        id,
        quantity: 1,
        variantId: variantId ?? null,
        designId: designId ?? null,
        //no sence to create logic because I don't add product in cart
        //I can add prodcut in store
      }
      trackBuyingFlowEvent({ event: "add_to_cart", productId: id })
    }

    set(() => ({
      products: updatedProducts,
      productsData: updatedProductsData,
    }))
    return true
  },

  decreaseProductQuantity(id, variantId, designId) {
    const updatedProducts = { ...get().products }
    let updatedProductsData = [...get().productsData]
    const cartKey = createCartProductKey(id, variantId, designId)
    const product = updatedProducts[cartKey]

    if (!product) return

    if (product.quantity === 1) {
      delete updatedProducts[cartKey]
      updatedProductsData = updatedProductsData.filter(updatedProduct => updatedProduct.cartKey !== cartKey)
    } else {
      updatedProducts[cartKey] = { ...product, quantity: product.quantity - 1 }
      updatedProductsData = updatedProductsData.map(updatedProduct =>
        updatedProduct.cartKey === cartKey ? { ...updatedProduct, quantity: updatedProduct.quantity - 1 } : updatedProduct,
      )
    }

    set(() => ({
      products: updatedProducts,
      productsData: updatedProductsData,
    }))
  },
  clearProductQuantity(id, variantId, designId) {
    const updatedProducts = { ...get().products }
    let updatedProductsData = [...get().productsData]
    const cartKey = createCartProductKey(id, variantId, designId)
    const product = updatedProducts[cartKey]

    if (!product) return
    delete updatedProducts[cartKey]
    updatedProductsData = updatedProductsData.filter(updatedProduct => updatedProduct.cartKey !== cartKey)

    set(() => ({
      products: updatedProducts,
      productsData: updatedProductsData,
    }))
  },
  getProductsPrice() {
    return get().productsData.reduce((totalPrice, product) => {
      // A sold-out line (variant quantity 0, else product on_stock 0) is excluded from the total
      const lineStock = product.selectedVariant ? product.selectedVariant.quantity : product.on_stock
      return lineStock === 0 ? totalPrice : totalPrice + product.price * product.quantity
    }, 0)
  },
  clearCart() {
    set(() => ({
      products: {},
      productsData: [],
    }))
  },
  hasProducts() {
    return Object.keys(get().products).length > 0
  },
  async keepExistingProductsRecord(products: TRecordCartProduct) {
    if (!products || Object.keys(products).length === 0) return {}

    const ids = [
      ...new Set(
        Object.values(products)
          .map(product => product.id)
          .filter(Boolean),
      ),
    ]
    const { data: existingProductsResponse, error: existingProductsError } = await supabaseClient
      .from("23_products")
      .select("id")
      .in("id", ids)
    if (existingProductsError) throw existingProductsError

    const existingProducts = existingProductsResponse ?? []
    const updatedIds = existingProducts.map(productData => productData.id)

    const filtered_products = Object.entries(products).reduce<TRecordCartProduct>((accum, [cartKey, cartProduct]) => {
      if (updatedIds.includes(cartProduct.id)) {
        accum[cartKey] = cartProduct
      }
      return accum
    }, {})

    const isNotExistingProductFound = Object.keys(products).length !== Object.keys(filtered_products).length

    // if found not existing product record - delete it from DB
    const { user } = useUser.getState()
    if (user?.id && isNotExistingProductFound) {
      const { error: update_cart_food_error } = await supabaseClient
        .from("23_users_cart")
        .update({ cart_products: filtered_products as unknown as Json })
        .eq("id", user.id)
      if (update_cart_food_error) throw update_cart_food_error
    }

    return filtered_products
  },
  async initialize() {
    if (typeof window === "undefined") return

    const keepExistingProductsRecord = get().keepExistingProductsRecord
    const storage = getStorage()
    const savedProducts = (await storage.getProducts()) ?? {}
    const existingProducts = await keepExistingProductsRecord(savedProducts)
    const hasRemovedProducts = Object.keys(savedProducts).length !== Object.keys(existingProducts).length

    set(state => ({
      products: existingProducts,
      hasRemovedProductsWarning: state.hasRemovedProductsWarning || hasRemovedProducts,
    }))
  },
})

const useCartStore = create(subscribeWithSelector(cartStore))

// subscribe to state.products changes if this state gets update - save products
useCartStore.subscribe(
  state => state.products,
  products => {
    if (typeof window === "undefined") return
    const storage = getStorage()
    storage.saveProducts(products)
  },
)

export default useCartStore
