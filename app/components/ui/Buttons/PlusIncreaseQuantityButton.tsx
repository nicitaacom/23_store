"use client"

import { useCallback } from "react"
import { twMerge } from "tailwind-merge"

import { getCartQuantityForVariant } from "@/utils/cartProducts"
import useCartStore from "@/store/user/cartStore"
import { useScopedI18n } from "@/locales/client"

interface PlusIncreaseQuantityButtonProps {
  className?: string
  productId: string
  variantId?: string | null
  designId?: string | null
  stock?: number
}

// http://localhost:6006/?path=/story/ui-controls-selectioncontrols--quantity-and-cart
export function PlusIncreaseQuantityButton({ className, productId, variantId, designId, stock }: PlusIncreaseQuantityButtonProps) {
  const t = useScopedI18n("common")
  const { increaseProductQuantity, products } = useCartStore()
  const atStockLimit = stock !== undefined && getCartQuantityForVariant(products, productId, variantId) + 1 > stock

  const handleClick = useCallback(() => {
    increaseProductQuantity(productId, variantId, designId, stock)
  }, [increaseProductQuantity, productId, variantId, designId, stock])

  return (
    <button
      className={twMerge(
        "inline-flex h-11 w-11 items-center justify-center bg-background/55 text-sm font-semibold text-success transition-colors duration-150 enabled:hover:bg-foreground/50 disabled:opacity-45",
        className,
      )}
      type="button"
      data-cy={["product-quantity-increase", productId, variantId, designId].filter(Boolean).join("-")}
      aria-label={t("increase_quantity")}
      disabled={atStockLimit}
      onClick={handleClick}>
      +
    </button>
  )
}
