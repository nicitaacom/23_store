"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

import EmptyCart from "./EmptyCart"
import { ModalQueryContainer } from "../ModalContainers/ModalQueryContainer"
import { ProductsInCart } from "./ProductsInCart"
import { trackBuyingFlowEvent } from "@/utils/trackBuyingFlowEvent"
import useCartStore from "@/store/user/cartStore"
import { useI18n } from "@/locales/client"
import useToast from "@/store/ui/useToast"
import { ProductsSkeleton } from "@/components/Skeletons/InitialPageLoading/ProductsSkeleton"

// http://localhost:6006/?path=/story/commerce-checkout--cart
export function CartModal() {
  const t = useI18n()
  const router = useRouter()
  const cartStore = useCartStore()
  const [isSkeleton, setIsSkeleton] = useState(true)
  const hasRemovedProductsWarning = cartStore.hasRemovedProductsWarning

  useEffect(() => {
    trackBuyingFlowEvent({ event: "cart_open" })
    async function selectProductsData() {
      try {
        await cartStore.selectProductsData()
      } finally {
        setIsSkeleton(false)
      }
    }
    selectProductsData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (isSkeleton || !hasRemovedProductsWarning || !useCartStore.getState().hasRemovedProductsWarning) return

    useCartStore.setState({ hasRemovedProductsWarning: false })
    useToast.getState().show("warning", t("modal.cart.removed_products_title"), t("modal.cart.removed_products_message"))
  }, [hasRemovedProductsWarning, isSkeleton, t])

  useEffect(() => {
    router.prefetch("/payment")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <ModalQueryContainer
      className="h-[80vh] w-full overflow-hidden laptop:max-h-[700px] laptop:max-w-[1100px] desktop:max-h-[75vh] desktop:max-w-[80vw]"
      modalQuery="CartModal">
      <div className="relative flex h-full w-full flex-col gap-1 overflow-hidden p-1 max-[767px]:overflow-y-auto laptop:gap-2 laptop:p-4">
        <h1 className="shrink-0 text-center text-lg font-semibold text-title laptop:text-xl">{t("modal.cart.label")}</h1>
        <div className="h-px w-full bg-border-color/20" />
        <section className="min-h-0 flex-1 overflow-hidden max-[767px]:overflow-visible">
          {isSkeleton ? <ProductsSkeleton /> : cartStore.productsData.length > 0 ? <ProductsInCart /> : <EmptyCart />}
        </section>
      </div>
    </ModalQueryContainer>
  )
}
