import { getAvailableStock, getProductVariantById } from "@/utils/cartProducts"
import { normalizeProductVariants } from "@/utils/productVariants"

export type TCheckoutCartItem = {
  productId: string
  variantId?: string | null
  designId?: string | null
  quantity: number
}

export type TCheckoutCatalogProduct = {
  id: string
  price: number
  on_stock: number
  variants: unknown
}

export class CheckoutInputError extends Error {
  constructor(message: string, readonly status = 409) {
    super(message)
  }
}

export function resolveCheckoutCart<TProduct extends TCheckoutCatalogProduct>(
  cart: TCheckoutCartItem[],
  products: TProduct[],
) {
  const catalog = new Map(products.map(product => [product.id, {
    product,
    variants: normalizeProductVariants(product.variants, product.price, product.on_stock),
    requestedByVariant: new Map<string | null, number>(),
  }]))

  return cart.map(item => {
    const row = catalog.get(item.productId)
    if (!row) throw new CheckoutInputError("A cart product is no longer available. Remove it from the cart before payment.")

    const { product, variants, requestedByVariant } = row
    if (Array.isArray(product.variants) && product.variants.length > 0 && !variants?.length) {
      throw new CheckoutInputError("The product options are unavailable. Contact store support before payment.")
    }
    const variant = getProductVariantById({ variants }, item.variantId)
    if (item.variantId && !variant) {
      throw new CheckoutInputError("A selected product option is no longer available. Choose another option before payment.")
    }
    if (variants?.length && !variant) {
      throw new CheckoutInputError("Choose a product option before starting payment.", 400)
    }

    // Different personalized designs still draw stock from the same product option.
    const variantId = variant?.id ?? null
    const requested = (requestedByVariant.get(variantId) ?? 0) + item.quantity
    const available = getAvailableStock({ on_stock: product.on_stock, variants }, variantId)
    if (!Number.isFinite(available) || requested > available) {
      throw new CheckoutInputError("Some items in your cart no longer have enough stock. Reduce the quantity or remove them before paying.")
    }
    requestedByVariant.set(variantId, requested)

    return { item, product, variant }
  })
}
