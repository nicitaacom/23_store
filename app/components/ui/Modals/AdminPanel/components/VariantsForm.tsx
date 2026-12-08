"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Image from "next/image"
import { BiCheck, BiChevronDown, BiTrash } from "react-icons/bi"
import { FiSave } from "react-icons/fi"
import { twMerge } from "tailwind-merge"

import { TProductVariant, TVariantOptionValues } from "@/ts/product/TProductVariant"
import { useAdminPanelChanged } from "../AdminPanelChangedContext"
import { AddProductVariantButton } from "./AddProductVariantButton"
import { BaseInput } from "../../../Inputs/BaseInput"
import { confirmVariants } from "@/utils/confirmStoredFields"
import { expandVariantOptionValues, getVariantGroupLabel, getVariantGroupOptions, groupVariantDrafts, toVariantOptionValues, updateVariantGroupOptions } from "@/utils/variantOptions"
import { formatGroupedNumberInput, parseFormattedNumber } from "@/utils/numberFormatter"
import { presentStoredUpdateError } from "@/utils/presentStoredUpdateError"
import { productsSDK } from "@/sdk/ProductsSDK/ProductsSDK"
import { useLoading } from "@/store/ui/useLoading"
import { useOwnerProductsStore } from "@/store/user/ownerProductsStore"
import { useScopedI18n } from "@/locales/client"
import useToast from "@/store/ui/useToast"
import { Button } from "@/components/ui"
import { MAX_PRODUCT_VARIANTS } from "@/constants/uploadLimits"
import { VariantOptionsEditor } from "@/components/ui/VariantOptionsEditor"

interface VariantsFormProps {
  id: string
  imgUrl: string[]
  variants: TProductVariant[] | null
  price: number
}

// Local editable copy of a variant — price/quantity kept as formatted input strings while typing.
// image_url is null for a size variant that shares the product's photos.
type VariantDraft = {
  id: string
  label: string
  image_url: string | null
  options: TVariantOptionValues
  group_id?: string
  priceInput: string
  quantityInput: string
}

function toDrafts(variants: TProductVariant[] | null): VariantDraft[] {
  return (variants || []).map(variant => ({
    id: variant.id,
    label: variant.label,
    image_url: variant.image_url ?? null,
    options: toVariantOptionValues(variant.options),
    group_id: variant.group_id,
    priceInput: variant.price > 0 ? formatGroupedNumberInput(String(variant.price)) : "",
    quantityInput: formatGroupedNumberInput(String(variant.quantity)),
  }))
}

// Stable string used to detect draft changes against the stored variants
function signature(drafts: VariantDraft[]) {
  return JSON.stringify(
    drafts.map(draft => ({
      id: draft.id,
      label: draft.label.trim(),
      image_url: draft.image_url,
      options: draft.options,
      group_id: draft.group_id,
      price: parseFormattedNumber(draft.priceInput),
      quantity: parseFormattedNumber(draft.quantityInput),
    })),
  )
}

// http://localhost:6006/?path=/story/admin-adminpanelmodal--add-product
export function VariantsForm({ id, imgUrl, variants, price }: VariantsFormProps) {
  const t = useScopedI18n("product")
  const toast = useToast()
  const { isLoading, setIsLoading } = useLoading()
  const { updateProduct } = useOwnerProductsStore()

  const [drafts, setDrafts] = useState<VariantDraft[]>(() => toDrafts(variants))
  const [isExpanded, setIsExpanded] = useState(false)
  const [highlightedId, setHighlightedId] = useState<string | null>(null)

  useEffect(() => {
    if (!highlightedId) return
    document.querySelector(`[data-variant-id="${highlightedId}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" })
    const timeout = window.setTimeout(() => setHighlightedId(current => current === highlightedId ? null : current), 1800)
    return () => window.clearTimeout(timeout)
  }, [highlightedId])

  const persistedSignature = useMemo(() => signature(toDrafts(variants)), [variants])
  const hasVariantChanges = signature(drafts) !== persistedSignature
  useAdminPanelChanged(`edit-product-${id}-variants`, hasVariantChanges)

  // 1. Per-field draft mutations
  const updateDraft = useCallback((variantId: string, patch: Partial<VariantDraft>) => {
    setDrafts(current => current.map(draft => (draft.id === variantId ? { ...draft, ...patch } : draft)))
  }, [])

  const updateGroup = useCallback((groupId: string, patch: Partial<VariantDraft>) => {
    setDrafts(current => current.map(draft => (draft.group_id ?? draft.id) === groupId ? { ...draft, ...patch } : draft))
  }, [])

  const removeDraft = useCallback((groupId: string) => {
    setDrafts(current => current.filter(draft => (draft.group_id ?? draft.id) !== groupId))
  }, [])

  const addDraft = useCallback(() => {
    if (drafts.length >= MAX_PRODUCT_VARIANTS) {
      return toast.show(
        "warning",
        t("warning.max_variants_title", { maxVariants: MAX_PRODUCT_VARIANTS }),
        t("warning.max_variants_subtitle", { maxVariants: MAX_PRODUCT_VARIANTS }),
      )
    }
    const id = crypto.randomUUID()
    setDrafts(current => [...current, { id, label: "", image_url: null, options: {}, group_id: id, priceInput: "", quantityInput: "0" }])
    setIsExpanded(true)
    setHighlightedId(id)
  }, [drafts.length, t, toast])

  // 2. Resolve drafts → persistable variants (label required; an image the gallery no longer holds
  // becomes null, so the render-time fallback picks the product's first photo)
  const handleSave = useCallback(async () => {
    if (drafts.some(draft => !draft.label.trim())) {
      return toast.show("warning", t("variant_label"), t("manage_variant_label_required"))
    }

    const resolved: TProductVariant[] = groupVariantDrafts(drafts).flatMap(group => group.map(draft => {
      const label = getVariantGroupLabel(group).trim()
      const image_url = draft.image_url && imgUrl.includes(draft.image_url) ? draft.image_url : null
      const parsedPrice = parseFormattedNumber(draft.priceInput)
      const variantPrice = Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : price
      const parsedQuantity = parseFormattedNumber(draft.quantityInput)
      const variantQuantity = Number.isFinite(parsedQuantity) && parsedQuantity > 0 ? Math.floor(parsedQuantity) : 0
      return {
        id: draft.id,
        label,
        image_url,
        options: expandVariantOptionValues(draft.options)[0],
        group_id: draft.group_id,
        price: variantPrice,
        quantity: variantQuantity,
      }
    }))

    if (resolved.length > MAX_PRODUCT_VARIANTS) {
      return toast.show(
        "warning",
        t("warning.max_variants_title", { maxVariants: MAX_PRODUCT_VARIANTS }),
        t("warning.max_variants_subtitle", { maxVariants: MAX_PRODUCT_VARIANTS }),
      )
    }

    setIsLoading(true)
    try {
      const response = await productsSDK.updateProduct({ productId: id, variants: resolved.length ? resolved : null })
      if (typeof response === "string" || !response?.product) throw new Error(typeof response === "string" ? response : "Variant update returned no row")
      updateProduct(id, current => confirmVariants(current, response.product))
      setDrafts(toDrafts(response.product.variants ?? null))
      toast.show("success", t("changes_saved"), t("manage_product_success"), 3000)
    } catch (error) {
      const errorMessage = presentStoredUpdateError(error instanceof Error ? error.message : String(error), t("manage_update_kept"))
      toast.show("error", t("manage_product_error"), errorMessage)
    } finally {
      setIsLoading(false)
    }
  }, [drafts, id, imgUrl, price, setIsLoading, t, toast, updateProduct])

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <button
          className="flex items-center gap-1 rounded px-1 py-1 text-[11px] font-medium uppercase tracking-[0.16em] text-subTitle hover:text-title"
          type="button"
          aria-expanded={isExpanded}
          aria-controls={`variants-${id}`}
          onClick={() => setIsExpanded(current => !current)}>
          <BiChevronDown className={twMerge("transition-transform", isExpanded && "rotate-180")} size={15} />
          {t("variant")} ({drafts.length})
        </button>
        <AddProductVariantButton disabled={isLoading} onClick={addDraft} />
      </div>

      {!drafts.length ? (
        <div className="rounded border border-border-color/35 bg-background/35 px-4 py-5 text-center text-subTitle" id={`variants-${id}`} hidden={!isExpanded}>
          {t("manage_variant_empty")}
        </div>
      ) : (
        <div className={isExpanded ? "flex flex-col gap-3" : "hidden"} id={`variants-${id}`}>
          {groupVariantDrafts(drafts).map(group => {
            const draft = group[0]
            const groupId = draft.group_id ?? draft.id
            const groupLabel = getVariantGroupLabel(group)
            const groupOptions = getVariantGroupOptions(group)
            const optionNames = Object.keys(groupOptions)
            const translatedOptionNames: Record<string, string> = {
              Size: t("variant_size"), Color: t("variant_color"), Weight: t("variant_weight"),
            }
            const parameterHeading = optionNames.length === 1
              ? translatedOptionNames[optionNames[0]] ?? optionNames[0]
              : t("variant_parameter")
            // 3. A variant pointing at an image the gallery no longer holds is flagged — this is the bug
            // users hit. A variant with no image at all is a size variant, so it stays unflagged.
            const isImageMissing = Boolean(draft.image_url) && !imgUrl.includes(draft.image_url as string)
            // Sold out when the typed quantity resolves to 0 — surfaced as a badge so the owner sees it at a glance
            const isSoldOut = group.every(row => !(parseFormattedNumber(row.quantityInput) > 0))
            return (
              <div
                className={twMerge(
                  "halloween-panel rounded border bg-foreground/5 p-2",
                  isImageMissing && "halloween-panel-warning",
                  isImageMissing ? "border-warning/40" : "border-border-color/35",
                )}
                key={groupId}>
                <div
                  className={twMerge("flex flex-col gap-3 rounded", highlightedId === groupId && "ring-2 ring-success ring-offset-2 ring-offset-background")}
                  data-variant-id={groupId}>
                  <div className="flex items-center gap-2">
                    <BaseInput
                      className="min-w-0 flex-1 border-border-color/60 focus:border-success focus:ring-success/60"
                      value={groupLabel}
                      onChange={event => updateGroup(groupId, { label: event.target.value })}
                      disabled={isLoading}
                      placeholder={t("variant_label")}
                    />
                    {isSoldOut && (
                      <span className="shrink-0 rounded border border-warning/30 bg-warning/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-warning">
                        {t("out_of_stock_label")}
                      </span>
                    )}
                    <button
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border-color/35 bg-background/55 text-danger transition-colors duration-150 hover:bg-danger/10 disabled:opacity-40"
                      type="button"
                      tabIndex={-1}
                      onClick={() => removeDraft(groupId)}
                      disabled={isLoading}
                      title={t("remove")}>
                      <BiTrash size={14} />
                    </button>
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.16em] text-subTitle">
                      {t("selected_variant")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        className={twMerge(
                          "h-12 shrink-0 rounded border px-2 text-[10px] font-medium uppercase tracking-[0.14em] transition-colors duration-150",
                          draft.image_url
                            ? "border-border-color/30 text-subTitle hover:border-brand/40"
                            : "border-brand/60 text-title ring-1 ring-brand/40",
                        )}
                        type="button"
                        tabIndex={-1}
                        onClick={() => updateGroup(groupId, { image_url: null })}
                        disabled={isLoading}>
                        {t("variant_no_image")}
                      </button>
                      {imgUrl.map((url, index) => {
                        const isActive = url === draft.image_url
                        return (
                          <button
                            className={twMerge(
                              "relative h-12 w-12 shrink-0 overflow-hidden rounded border transition-colors duration-150",
                              isActive
                                ? "border-success ring-2 ring-success ring-offset-2 ring-offset-background"
                                : "border-border-color/30 hover:border-success/60",
                            )}
                            key={`${url}-${index}`}
                            type="button"
                            tabIndex={-1}
                            aria-pressed={isActive}
                            onClick={() => updateGroup(groupId, { image_url: url })}
                            disabled={isLoading}>
                            <Image className="object-cover" src={url} alt={`variant-image-${index + 1}`} fill sizes="48px" />
                            {isActive && (
                              <span className="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center rounded-tl bg-success text-background">
                                <BiCheck size={14} />
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                    <p className="mt-1 text-[11px] text-subTitle">{t("variant_image_matches_hint")}</p>
                    {isImageMissing && <p className="mt-1 text-[11px] text-warning">{t("manage_variant_help")}</p>}
                  </div>
                  <VariantOptionsEditor
                      variantLabel={groupLabel}
                      options={groupOptions}
                      onChange={options => {
                        const nextCount = drafts.length - group.length + expandVariantOptionValues(options).length
                        if (nextCount > MAX_PRODUCT_VARIANTS) {
                          toast.show("warning", t("warning.max_variants_title", { maxVariants: MAX_PRODUCT_VARIANTS }), t("warning.max_variants_subtitle", { maxVariants: MAX_PRODUCT_VARIANTS }))
                          return
                        }
                        setDrafts(current => updateVariantGroupOptions(current, groupId, options))
                      }}
                      disabled={isLoading}
                    />
                    <div className="halloween-table overflow-hidden rounded border border-border-color/60 bg-background/40">
                      <div className="grid grid-cols-[minmax(72px,1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)] items-center gap-2 bg-foreground/60 px-2 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-title">
                        <span>{parameterHeading}</span>
                        <span>{t("price")}</span>
                        <span>{t("on_stock")}</span>
                      </div>
                      {group.map(row => {
                        const rowOptions = Object.entries(row.options)
                        const rowLabel = rowOptions.length === 1
                          ? rowOptions[0][1][0]
                          : rowOptions.map(([name, values]) => `${name}: ${values[0]}`).join(" / ") || groupLabel
                        return (
                          <div className="grid grid-cols-[minmax(72px,1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)] items-center gap-2 border-t border-border-color/45 px-2 py-2" key={row.id}>
                            <span className="min-w-0 break-words text-sm font-medium text-title">{rowLabel}</span>
                            <BaseInput
                              className="w-full min-w-0 border-border-color/60 px-1.5 text-xs focus:border-success focus:ring-success/60 mobile:px-3 mobile:text-sm"
                              aria-label={`${groupLabel} ${rowLabel} ${t("variant_price")}`}
                              value={row.priceInput}
                              onChange={event => updateDraft(row.id, { priceInput: formatGroupedNumberInput(event.target.value) })}
                              disabled={isLoading}
                              inputMode="decimal"
                              placeholder={t("price")}
                            />
                            <BaseInput
                              className="w-full min-w-0 border-border-color/60 px-1.5 text-xs focus:border-success focus:ring-success/60 mobile:px-3 mobile:text-sm"
                              aria-label={`${groupLabel} ${rowLabel} ${t("variant_quantity")}`}
                              value={row.quantityInput}
                              onChange={event => updateDraft(row.id, { quantityInput: formatGroupedNumberInput(event.target.value) })}
                              disabled={isLoading}
                              inputMode="numeric"
                            />
                          </div>
                        )
                      })}
                    </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {isExpanded && hasVariantChanges && (
        <Button
          className="self-end font-medium"
          type="button"
          onClick={handleSave}
          disabled={isLoading}
          variant="success-outline"
          size="md"
          rounded="lg"
          shadow="sm"
          rightIcon={<FiSave className="text-sm" />}>
          {isLoading ? t("saving_changes") : t("save_changes")}
        </Button>
      )}
    </section>
  )
}
