"use client"

import { useCallback } from "react"
import { BsCart3 } from "react-icons/bs"
import { twMerge } from "tailwind-merge"

import { Button } from ".."
import { categoryViewsSDK } from "@/sdk/CategoryViewsSDK/CategoryViewsSDK"
import { getCartQuantityForVariant } from "@/utils/cartProducts"
import { useAnonCategoryViewsStore } from "@/store/categories/useAnonCategoryViewsStore"
import useCartStore from "@/store/user/cartStore"
import { useScopedI18n } from "@/locales/client"
import useUser from "@/store/user/useUser"

interface AddToCartButtonProps {
  productId: string
  categoryId?: string | null
  className?: string
  variantId?: string | null
  stock?: number
}
/**
 *
 * @deprecated
 */
// http://localhost:6006/?path=/story/ui-controls-selectioncontrols--selection
export function AddToCartButton({ productId, categoryId, className, variantId, stock }: AddToCartButtonProps) {
  const t = useScopedI18n("product")
  const cartStore = useCartStore()
  const { user } = useUser()
  const { addView } = useAnonCategoryViewsStore()
  const atStockLimit = stock !== undefined && getCartQuantityForVariant(cartStore.products, productId, variantId) + 1 > stock

  const handleAddToCart = useCallback(() => {
    if (!cartStore.increaseProductQuantity(productId, variantId, null, stock)) return
    if (!categoryId) return
    if (user) categoryViewsSDK.incrementDBCategoryView({ category_id: categoryId, delta: 3 }).catch(() => {})
    else addView(categoryId, 3)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, variantId, categoryId, stock, user])

  return (
    <Button
      className={twMerge("h-11 w-full mobile:w-fit rounded font-medium", className)}
      data-cy={`add-to-cart-${productId}${variantId ? `-${variantId}` : ""}`}
      variant="success"
      size="md"
      rounded="lg"
      disabled={atStockLimit}
      shadow="sm"
      rightIcon={<BsCart3 className="text-lg" />}
      onClick={handleAddToCart}>
      {t("add_to_cart")}
    </Button>
  )
}
