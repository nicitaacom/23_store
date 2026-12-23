"use client"

import { memo, useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { twMerge } from "tailwind-merge"

import { TProductDB } from "@/ts/product/TProductDB"
import { ProductButtons } from "../ProductButtons"
import { ProductImage } from "../ProductImage"
import { ProductLikeButton } from "../ProductLikeButton"
import { ProductQuantity } from "../ProductQuantity"
import { formatCurrency } from "@/utils/currencyFormatter"
import { formatNumber } from "@/utils/numberFormatter"
import { getAvailableStock, getProductPriceForVariant, getVariantImageUrl } from "@/utils/cartProducts"
import { getProductGalleryImages } from "@/utils/product"
import { getProductVariantGroupLabel, getVariantOptionGroups, groupProductVariants, getProductVariantSelectionLabel } from "@/utils/variantOptions"
import { resolvePersonalizationConfig } from "@/utils/printMetrics"
import { useCurrentLocale, useScopedI18n } from "@/locales/client"
import { PersonalizeButton } from "@/components/ui/Buttons/PersonalizeButton"
import { RequestReplanishmentButton } from "@/components/Product/RequestReplanishmentButton"
import { VariantOptionPicker } from "@/components/Product/VariantOptionPicker"

function VariantImage({ src, alt }: { src: string; alt: string }) {
  const [errored, setErrored] = useState(false)
  if (errored) return (
    <Image className="h-10 w-10 rounded object-cover" width={40} height={40} src="/no-image-fallback.png" alt={alt} sizes="40px" />
  )
  return (
    <Image className="h-10 w-10 rounded object-cover" width={512} height={512} src={src} alt={alt} sizes="40px" onError={() => setErrored(true)} />
  )
}

type Props = TProductDB & {
  cartKey?: string
  containerClassName?: string
  showViewButton?: boolean
  variantId?: string | null
  designId?: string | null
  compact?: boolean
}

function Product({ ...product }: Props) {
  const locale = useCurrentLocale()
  const t = useScopedI18n("product")
  const translation = product.translations[locale] ?? product.translations.fi
  // A label is all a variant needs to be real - size variants (S/M/L) look identical in a photo, so
  // they have no image of their own and show as a text chip instead of a swatch.
  const variants = useMemo(() => product.variants?.filter(variant => variant.label) || [], [product.variants])
  const isVariantSelectionLocked = Boolean(product.cartKey)
  const derivedVariantId = isVariantSelectionLocked
    ? product.variantId ?? ""
    : product.variantId || variants.find(variant => variant.quantity > 0)?.id || variants[0]?.id || ""
  const [selectedVariantId, setSelectedVariantId] = useState(derivedVariantId)
  const [prevDerivedVariantId, setPrevDerivedVariantId] = useState(derivedVariantId)
  const selectedVariant = variants.find(variant => variant.id === selectedVariantId) ?? (isVariantSelectionLocked ? undefined : variants[0])
  const variantId = isVariantSelectionLocked ? product.variantId : selectedVariant?.id
  // eslint-disable-next-line react-hooks/exhaustive-deps -- getProductGalleryImages only reads product.img_url
  const previewImages = useMemo(() => getProductGalleryImages(product), [product.img_url])
  const selectedVariantImage = selectedVariant?.image_url
  const displayedImages = selectedVariantImage
    ? [selectedVariantImage, ...previewImages.filter(image => image !== selectedVariantImage)]
    : previewImages
  const selectedPrice = getProductPriceForVariant(product, selectedVariant?.id)
  const missingCartVariant = isVariantSelectionLocked && !selectedVariant && (Boolean(variantId) || variants.length > 0)
  const availableStock = missingCartVariant ? 0 : getAvailableStock(product, variantId)
  const isOutOfStock = availableStock < 1
  const personalizationConfig = resolvePersonalizationConfig(product, selectedVariant?.id)
  const priceLabel = (
    <span className={twMerge(
      "inline-flex shrink-0 items-center gap-1.5 self-start rounded border border-success/20 bg-success/10 px-2.5 py-1",
      product.compact && "rounded-none border-0 bg-transparent px-0 py-0",
    )}>
      {!product.compact && (
        <span className="hidden text-[11px] font-medium uppercase tracking-[0.14em] text-subTitle laptop:inline">{t("price")}</span>
      )}
      <span className={twMerge("whitespace-nowrap text-sm font-bold tracking-tight text-success laptop:text-lg", product.compact && "laptop:text-sm")}>
        {formatCurrency(selectedPrice, locale)}
      </span>
    </span>
  )
  const productActions = (
    <>
      {(!isOutOfStock || isVariantSelectionLocked) && (!product.compact || variants.length === 0) && (
        <ProductQuantity productId={product.id} productPrice={selectedPrice} variantId={variantId} designId={product.designId} />
      )}
      {isOutOfStock && !isVariantSelectionLocked ? (
        <div className="flex w-full justify-end">
          <RequestReplanishmentButton product={product} />
        </div>
      ) : (
        <>
          {personalizationConfig && !isVariantSelectionLocked && (!product.compact || variants.length === 0) && (
            <PersonalizeButton className="h-8 min-h-0 px-2 text-xs" productId={product.id} variantId={selectedVariant?.id} />
          )}
          <ProductButtons
            ownerId={product.owner_id}
            productId={product.id}
            showViewButton={product.showViewButton}
            showCartControls={!product.compact || variants.length === 0}
            variantId={variantId}
            designId={product.designId}
            categoryId={product.category_id}
            stock={availableStock}
          />
        </>
      )}
    </>
  )

  if (derivedVariantId !== prevDerivedVariantId) {
    setPrevDerivedVariantId(derivedVariantId)
    setSelectedVariantId(derivedVariantId)
  }

  return (
    // 1. Card — soft accent gradient + animated left accent bar that grows on hover
    <article
      className={twMerge(
        "halloween-product-card group relative flex flex-col overflow-hidden rounded-md laptop:flex-row border border-border-color/20 bg-gradient-to-br from-foreground/5 to-transparent transition-colors duration-300",
        "hover:border-success/30 hover:from-success/10 hover:to-transparent",
        // before:z-10 - the media div below is positioned too, so without it the accent bar paints
        // under the product image and the hover effect is only visible next to the text
        "before:absolute before:left-0 before:top-0 before:z-10 before:h-full before:w-1 before:origin-top before:scale-y-0 before:bg-gradient-to-b before:from-success before:to-success-accent before:transition-transform before:duration-300 hover:before:scale-y-100",
        product.compact && "h-full laptop:flex-col",
        product.containerClassName,
      )}>

      {/* 2. Media — square above the title through tablet, wider beside the text from laptop up */}
      <div className={twMerge("relative aspect-square w-full shrink-0 overflow-hidden bg-foreground/10 laptop:aspect-auto laptop:w-[240px] laptop:self-stretch", product.compact && "aspect-[4/3] laptop:aspect-[4/3] laptop:w-full")}>
        <ProductImage
          key={selectedVariant?.id ?? "base"}
          imgUrl={product.compact ? displayedImages.slice(0, 1) : displayedImages}
          productTitle={translation.title}
          priority={!product.compact}
        />
        <ProductLikeButton
          className={twMerge("absolute right-2 top-2 z-[90]", product.compact && "backdrop-blur-none shadow-sm")}
          productId={product.id}
          categoryId={product.category_id}
        />
      </div>

      {/* 3. Content */}
      <div className={twMerge(
        "flex min-w-0 flex-1 flex-col gap-2 p-2 laptop:gap-3 laptop:p-4",
        product.compact && "gap-1.5 bg-background/90 p-2 laptop:gap-1.5 laptop:p-2",
      )}>

        {/* 4. Title + colored price pill */}
        <div className={twMerge(
          "flex flex-col gap-2 tablet:flex-row tablet:items-start tablet:justify-between",
          product.compact && "gap-1.5 tablet:flex-col",
        )}>
          <Link className={twMerge("line-clamp-2 min-w-0 text-sm font-semibold leading-snug text-title transition-colors duration-300 hover:text-success laptop:text-lg", product.compact && "laptop:text-sm")} href={`/${locale}/products/${product.id}`}>
            {translation.title}
          </Link>
          {product.compact ? <div className="laptop:hidden">{priceLabel}</div> : priceLabel}
        </div>

        {variants.length > 0 && !isVariantSelectionLocked && !product.compact && (
          <div className="grid gap-2">
            {groupProductVariants(variants).some(group => group.length > 1 || group[0]?.group_id) && (
              <div className="flex flex-wrap gap-1.5">
                {groupProductVariants(variants).map(group => {
                  const activeRow = group.find(row => row.id === selectedVariant?.id) ?? group[0]
                  const label = getProductVariantGroupLabel(activeRow)
                  const optionText = Object.values(activeRow.options ?? {}).filter(value => typeof value === "string" && value).join(" ")
                  const isSelected = group.some(row => row.id === selectedVariant?.id)
                  return (
                    <button
                      className={isSelected
                        ? "rounded border-2 border-success bg-success/15 px-3 py-1.5 text-sm font-semibold text-title"
                        : "rounded border border-border-color/40 bg-background/50 px-3 py-1.5 text-sm text-subTitle"}
                      aria-pressed={isSelected}
                      key={activeRow.group_id ?? activeRow.id}
                      type="button"
                      onClick={() => setSelectedVariantId((group.find(row => row.quantity > 0) ?? group[0]).id)}>
                      {optionText ? `${label} ${optionText}` : label}
                    </button>
                  )
                })}
              </div>
            )}
            {getVariantOptionGroups(selectedVariant?.group_id
              ? variants.filter(row => row.group_id === selectedVariant.group_id)
              : variants).length > 0 ? (
              <VariantOptionPicker variants={variants} selectedVariant={selectedVariant} onSelect={setSelectedVariantId} />
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {variants.map(variant => {
                  const isSelected = variant.id === selectedVariant?.id
                  return (
                    <button
                      className={isSelected
                        ? "rounded border-2 border-success bg-success/15 px-3 py-1.5 text-sm font-semibold text-title"
                        : "rounded border border-border-color/40 bg-background/50 px-3 py-1.5 text-sm text-subTitle"}
                      aria-pressed={isSelected}
                      key={variant.id}
                      type="button"
                      onClick={() => setSelectedVariantId(variant.id)}>
                      {variant.label}
                      <span className="ml-2 text-success">{formatCurrency(variant.price, locale)}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* 5. Stock + locked-variant badges */}
        <div className={twMerge(
          "hidden flex-wrap items-center gap-2",
          (!product.compact || isVariantSelectionLocked) && "laptop:flex",
          isVariantSelectionLocked && "flex",
        )}>
          <span
            className={twMerge(
              "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.16em]",
              isOutOfStock ? "border-warning/30 bg-warning/10 text-warning" : "border-success/25 bg-success/10 text-success",
            )}>
            <span className={twMerge("h-1.5 w-1.5 rounded-full shrink-0", isOutOfStock ? "bg-warning" : "bg-success")} />
            {isOutOfStock ? t("out_of_stock_label") : t("units_available", { count: formatNumber(availableStock) })}
          </span>

          {/* Locked variant chip (in cart context) */}
          {variants.length > 0 && isVariantSelectionLocked && (
            <span className="inline-flex items-center gap-1.5 rounded border border-border-color/20 bg-background/55 px-2 py-0.5 text-[11px] text-subTitle">
              <VariantImage src={getVariantImageUrl(product, selectedVariant)} alt={selectedVariant?.label || ""} />
              {selectedVariant && getProductVariantSelectionLabel(selectedVariant)}
            </span>
          )}
        </div>

        <section className={twMerge(
          "mt-auto hidden flex-wrap items-center gap-2 pt-1 laptop:flex",
          product.compact && "gap-1.5 pt-0.5",
          isVariantSelectionLocked && "flex",
        )}>
          {product.compact && <div className="hidden laptop:block">{priceLabel}</div>}
          {product.compact ? (
            <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">{productActions}</div>
          ) : productActions}
        </section>

      </div>
    </article>
  )
}

export default memo(Product)
