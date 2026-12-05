"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import { useForm, useWatch } from "react-hook-form"
import { twMerge } from "tailwind-merge"
import { ImageListType } from "react-images-uploading"
import ImageUploading from "react-images-uploading"
import { FaAngleLeft, FaAngleRight } from "react-icons/fa"

import { TPersonalizationDraftState } from "@/ts/product/TPersonalization"
import { TSortableProductImage } from "@/ts/product/TSortableProductImage"
import { TProductVariantDraft, TVariantOptionValues } from "@/ts/product/TProductVariant"
import { IFormDataAddProduct } from "@/ts/product/IFormDataAddProduct"
import { TProductDB } from "@/ts/product/TProductDB"
import { readPastedImages, toDataUrl } from "../functions/readPastedImages"
import { reorderProductImages } from "../functions/reorderProductImages"
import { showToastWarningFn } from "../functions/showToastWarningFn"
import { useAdminPanelChanged } from "../AdminPanelChangedContext"
import { useFocusVariantLabelAfterImageAdded } from "../hooks/useFocusVariantLabelAfterImageAdded"
import { CategoryDropdown } from "./CategoryDropdown"
import { PersonalizationForm } from "./PersonalizationForm"
import { RichTextToolbar } from "./RichTextToolbar"
import { SortableProductImageStrip } from "./SortableProductImageStrip"
import { TPendingCreatedProduct, useSubscribeToProductCreated } from "../hooks/useSubscribeToProductCreated"
import { aiSDK } from "@/sdk/AISDK/AISDK"
import { categoriesSDK } from "@/sdk/CategoriesSDK/CategoriesSDK"
import { createProductFn } from "@/functions/createProductFn"
import { createRawProductTranslations, normalizeProductImageUrls } from "@/utils/product"
import { expandVariantOptionValues, getVariantGroupLabel, getVariantGroupOptions, groupVariantDrafts, toVariantOptionValues } from "@/utils/variantOptions"
import { formatCurrency } from "@/utils/currencyFormatter"
import { formatGroupedNumberInput, parseFormattedNumber } from "@/utils/numberFormatter"
import { getProductProcessingPluralForm } from "@/utils/getProductProcessingPluralForm"
import { getUserId } from "@/utils/getUserId"
import { resolveUploadedPersonalization } from "@/functions/createProductHelpers"
import { useCategories } from "@/store/categories/useCategories"
import { useCurrentLocale, useI18n, useScopedI18n } from "@/locales/client"
import useDragging from "@/hooks/ui/useDragging"
import { useOwnerProductsStore } from "@/store/user/ownerProductsStore"
import { usePasteImages } from "@/hooks/ui/usePasteImages"
import useToast from "@/store/ui/useToast"
import { validateDescription } from "@/utils/productValidation"
import {
  MAX_IMAGE_FILE_SIZE_BYTES,
  MAX_PRODUCT_IMAGES,
  MAX_PRODUCT_VARIANTS,
  MIN_IMAGE_RESOLUTION,
} from "@/constants/uploadLimits"
import { MarkdownEditor } from "@/components/ui/Inputs/MarkdownEditor"
import { ProductInput } from "@/components/ui/Inputs/Validation"
import { VariantOptionsEditor } from "@/components/ui/VariantOptionsEditor"

const previewImageVariants = {
  initial: (direction: "next" | "prev") => ({
    x: direction === "next" ? "100%" : "-100%",
    opacity: 0,
  }),
  animate: {
    opacity: 1,
    x: "0%",
  },
  exit: (direction: "next" | "prev") => ({
    x: direction === "next" ? "-100%" : "100%",
    opacity: 0,
  }),
}

// A one- or two-character label is still mid-typing; from the third character the owner has committed
// to a real variant, so that is when the previous variant's price is offered.
const VARIANT_LABEL_LENGTH_FOR_PRICE_AUTOFILL = 3

interface AddProductFormProps {
  onCreated?: () => void
}

type PendingFormSnapshot = {
  values: IFormDataAddProduct
  images: TSortableProductImage[]
  variants: TProductVariantDraft[]
  personalization: TPersonalizationDraftState
  activeImageIndex: number
  variantLabel: string
  variantPrice: string
  variantQuantity: string
  variantOptions: TVariantOptionValues
}

const EMPTY_PRODUCT_FORM_VALUES: Partial<IFormDataAddProduct> = {
  title: "",
  subTitle: "",
  onStock: "" as never,
}

function addSortableImageIds(imageList: ImageListType): TSortableProductImage[] {
  return imageList.map(image => {
    const sortableImage = image as Partial<TSortableProductImage>
    return typeof sortableImage.sortableId === "string"
      ? (image as TSortableProductImage)
      : { ...image, sortableId: crypto.randomUUID() }
  })
}

// http://localhost:6006/?path=/story/admin-adminpanelmodal--add-product
export function AddProductForm({ onCreated }: AddProductFormProps) {
  const t = useScopedI18n("product")
  const tGlobal = useI18n()
  const locale = useCurrentLocale()
  const router = useRouter()
  const { show: showToast, close: closeToast } = useToast()
  const { isDraggingg } = useDragging()

  const [images, setImages] = useState<TSortableProductImage[]>([])
  const [variantLabelValue, setVariantLabelValue] = useState("")
  const [variantPriceValue, setVariantPriceValue] = useState("")
  const [variantQuantityValue, setVariantQuantityValue] = useState("")
  const [variantOptions, setVariantOptions] = useState<TVariantOptionValues>({})
  const [variantDraftKey, setVariantDraftKey] = useState(0)
  // Colour variants take the image on screen; size variants (S/M/L) look the same in a photo and take none
  const [isVariantImageAttached, setIsVariantImageAttached] = useState(true)
  const [variants, setVariants] = useState<TProductVariantDraft[]>([])
  const [personalizationState, setPersonalizationState] = useState<TPersonalizationDraftState>({
    isEnabled: false,
    draft: null,
  })
  // Bumped to re-mount the print-area editor when the form is cleared or restored
  const [personalizationFormKey, setPersonalizationFormKey] = useState(0)
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [autoAssignedName, setAutoAssignedName] = useState<string | null>(null)
  const [isSuggestingCategory, setIsSuggestingCategory] = useState(false)
  const variantLabelInputRef = useFocusVariantLabelAfterImageAdded(images.length)
  const dragZone = useRef<HTMLButtonElement | null>(null)
  const titleInputRef = useRef<HTMLInputElement | null>(null)
  const descriptionRef = useRef<HTMLDivElement | null>(null)
  const wrapRef = useRef<((marker: string) => void) | null>(null)
  const suggestDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastSuggestedKeyRef = useRef<string | null>(null)
  const manualCategoryPickRef = useRef(false)
  const lastSuggestedTitleRef = useRef<string | null>(null)
  // One offer per variant row - once the owner has seen the suggested price, clearing it is their choice
  const hasOfferedPreviousVariantPriceRef = useRef(false)

  const { categories: allCategories, hydrate: hydrateCategories } = useCategories()
  const previousImageIndexRef = useRef(0)
  const pendingTranslationsAmountRef = useRef(0)
  const pendingCreatedProductsRef = useRef<TPendingCreatedProduct[]>([])
  const createdProductsRef = useRef<{ id: string; title: string }[]>([])

  const onChange = (imageList: ImageListType) => {
    const sortableImages = addSortableImageIds(imageList)
    setImages(sortableImages)
    setActiveImageIndex(current => {
      if (sortableImages.length === 0) return 0
      return Math.min(current, sortableImages.length - 1)
    })
  }

  /**
   * Swaps the photo the print area was marked on for the one the AI drew. It replaces in place instead
   * of appending, because the generated image is a correction of that photo, not an extra product image.
   *
   * It also skips `readPastedImages`: those limits guard what a person drops in, while this file comes
   * from our own image route, and a generated PNG is regularly over the 1 MB paste cap - which is why
   * this used to report success while the image was silently rejected. Tinify still compresses it at
   * submit, so nothing oversized reaches the bucket.
   *
   * Returns the new data URL so the editor can point its mockup at it. Nothing here touches the router
   * or the modal - only this form's own image list moves.
   */
  const replaceMockupImage = async (mockupFile: File, replacedDataUrl: string) => {
    const replacedIndex = images.findIndex(image => image.data_url === replacedDataUrl)
    const nextImage: TSortableProductImage = {
      file: mockupFile,
      data_url: await toDataUrl(mockupFile),
      sortableId: images[replacedIndex]?.sortableId ?? crypto.randomUUID(),
    }

    setImages(
      replacedIndex >= 0 ? images.map((image, index) => (index === replacedIndex ? nextImage : image)) : [...images, nextImage],
    )
    setActiveImageIndex(replacedIndex >= 0 ? replacedIndex : images.length)

    return nextImage.data_url
  }

  // One way in for every file that did not come through the uploader's own picker - a Ctrl+V paste and
  // the AI's generated mockup both get the same limits and the same rejection toast. Returns the data
  // URL of the first image added, which is how the print-area editor picks the photo it just asked for.
  const addImageFiles = async (newFiles: File[]) => {
    const readPastedImagesResp = await readPastedImages(newFiles, images.length)

    if (readPastedImagesResp.images.length) {
      const nextImages = [...images, ...addSortableImageIds(readPastedImagesResp.images)]
      setImages(nextImages)
      setActiveImageIndex(nextImages.length - 1)
    }

    if (Object.keys(readPastedImagesResp.errors).length) {
      void showToastWarningFn(
        tGlobal,
        readPastedImagesResp.errors,
        { maxNumber: MAX_PRODUCT_IMAGES, maxFileSize: MAX_IMAGE_FILE_SIZE_BYTES, minResolution: MIN_IMAGE_RESOLUTION },
        readPastedImagesResp.rejectedFiles,
      )
    }

    return readPastedImagesResp.images[0]?.data_url ?? null
  }

  // Ctrl+V with a screenshot in the clipboard adds it to the gallery, same limits as the drop zone.
  usePasteImages(pastedFiles => void addImageFiles(pastedFiles), { isHookEnabled: !isSubmitting })

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    trigger,
    formState: { errors, isDirty: hasFormChanges },
  } = useForm<IFormDataAddProduct>({
    defaultValues: EMPTY_PRODUCT_FORM_VALUES,
    mode: "onSubmit",
    reValidateMode: "onSubmit",
  })

  const titleValue = useWatch({ control, name: "title" })
  const descriptionValue = useWatch({ control, name: "subTitle" })
  const hasDraft =
    hasFormChanges ||
    images.length > 0 ||
    variants.length > 0 ||
    Boolean(variantLabelValue || variantPriceValue || variantQuantityValue || Object.keys(variantOptions).length) ||
    categoryId !== null ||
    personalizationState.isEnabled ||
    Boolean(personalizationState.draft) ||
    !isVariantImageAttached

  useAdminPanelChanged("add-product-draft", hasDraft)

  // Register subTitle manually since it's no longer backed by a ProductInput/textarea
  useEffect(() => {
    register("subTitle", { validate: validateDescription })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const defaultVariant = variants[0]
  const previewPrice = defaultVariant?.price ? formatCurrency(defaultVariant.price) : "--"

  // Product stock = sum of every variant's stock. There is no separate on_stock input —
  // a product here always has variants, so a manual total would just contradict the per-variant counts.
  const totalStock = variants.reduce((sum, variant) => sum + variant.quantity, 0)
  const previewStock = variants.length ? formatGroupedNumberInput(String(totalStock)) : "--"
  const previewCategory = allCategories.find(category => category.id === categoryId)?.name ?? tGlobal("category.uncategorized")

  // Memoized: the print-area editor watches this list, and a fresh array each render would keep
  // re-reporting its draft. The same helper turns a restored draft back into a config for the editor.
  const imageDataUrls = useMemo(() => images.map(image => image.data_url || "").filter(Boolean), [images])
  const restoredPersonalization = useMemo(
    () => resolveUploadedPersonalization(personalizationState.draft, imageDataUrls),
    [personalizationState.draft, imageDataUrls],
  )
  // Personalization was asked for but the print area is not usable yet - the product stays uncreatable
  // until it is, so buyers never get a preview whose shape disagrees with the physical product.
  const isPersonalizationIncomplete = personalizationState.isEnabled && !personalizationState.draft

  // Shared className applied to every ProductInput — guarantees identical backgrounds
  const inputCn =
    "w-full border-white/15 !bg-white/[0.07] text-[14px] text-white placeholder:text-white/70 shadow-none transition-colors focus:border-success-accent/35 focus:!bg-white/[0.09] disabled:opacity-50"
  const isLoading = isSubmitting

  const updateBackgroundToast = (nextPendingTranslationsAmount: number) => {
    if (nextPendingTranslationsAmount <= 0) {
      closeToast()
      return
    }

    const pluralForm = getProductProcessingPluralForm(nextPendingTranslationsAmount, locale)
    const pendingProductsLabel =
      pluralForm === "one"
        ? t("one_product_processing", { count: nextPendingTranslationsAmount })
        : pluralForm === "few"
          ? t("few_products_processing", { count: nextPendingTranslationsAmount })
          : t("products_processing", { count: nextPendingTranslationsAmount })

    showToast(
      "success",
      t("creating_translating"),
      <div className="grid gap-2">
        <p>{pendingProductsLabel} {t("create_another_meanwhile")}</p>
        <ul className="max-h-40 space-y-1 overflow-y-auto">
          {pendingCreatedProductsRef.current.map(product => <li key={product.optimisticProductId}>… {product.title}</li>)}
          {createdProductsRef.current.map(product => (
            <li key={product.id}>
              ✓ <a className="underline underline-offset-2" href={`/${locale}/products/${product.id}`} target="_blank" rel="noreferrer">{product.title}</a>
            </li>
          ))}
        </ul>
      </div>,
      null,
    )
  }

  const increasePendingTranslations = () => {
    const nextPendingTranslationsAmount = pendingTranslationsAmountRef.current + 1
    if (nextPendingTranslationsAmount === 1) createdProductsRef.current = []
    pendingTranslationsAmountRef.current = nextPendingTranslationsAmount
    updateBackgroundToast(nextPendingTranslationsAmount)
  }

  const decreasePendingTranslations = (showCompletedToast = false, productId?: string, productTitle?: string) => {
    if (showCompletedToast && productId && productTitle) createdProductsRef.current.push({ id: productId, title: productTitle })
    const nextPendingTranslationsAmount = Math.max(0, pendingTranslationsAmountRef.current - 1)
    pendingTranslationsAmountRef.current = nextPendingTranslationsAmount

    if (nextPendingTranslationsAmount > 0) {
      updateBackgroundToast(nextPendingTranslationsAmount)
    } else if (showCompletedToast) {
      showToast(
        "success",
        t("created_products_title"),
        <ul className="max-h-40 space-y-1 overflow-y-auto">
          {createdProductsRef.current.map(product => (
            <li key={product.id}>
              ✓ <a className="underline underline-offset-2" href={`/${locale}/products/${product.id}`} target="_blank" rel="noreferrer">{product.title}</a>
            </li>
          ))}
        </ul>,
      )
    } else {
      closeToast()
    }
  }

  const rollbackOptimisticProduct = (optimisticProductId: string, errorMessage: string) => {
    const { removeProduct, setError } = useOwnerProductsStore.getState()

    removeProduct(optimisticProductId)
    setError(errorMessage)
  }

  // Fetch categories once for the dropdown
  useEffect(() => {
    if (allCategories.length > 0) return
    categoriesSDK.selectDBCategories().then(result => {
      if ("categories" in result) hydrateCategories(result.categories)
    })
  }, [allCategories.length, hydrateCategories])

  const runSuggestCategory = async (trimmed: string, isAfterManualPick = false) => {
    if (trimmed.length < 10) return
    if (!allCategories.length) return
    if (!isAfterManualPick && lastSuggestedKeyRef.current === trimmed) return
    lastSuggestedKeyRef.current = trimmed
    setIsSuggestingCategory(true)
    try {
      const response = await aiSDK.suggestCategory({ title: trimmed })
      if ("category_id" in response && response.category_id) {
        const found = allCategories.find(category => category.id === response.category_id)
        if (found) {
          setCategoryId(response.category_id)
          setAutoAssignedName(found.name)
        }
      }
    } catch {}
    setIsSuggestingCategory(false)
  }

  // Debounced AI auto-assign: fires 800ms after title stops changing, only when no category assigned yet.
  // Exception - a title edit that comes AFTER the admin picked a category by hand re-runs the suggest even
  // for an already-suggested title; picking a category on its own never triggers it (no fighting the admin).
  useEffect(() => {
    if (suggestDebounceRef.current) clearTimeout(suggestDebounceRef.current)
    const trimmed = titleValue?.trim() ?? ""
    const isTitleEdited = lastSuggestedTitleRef.current !== trimmed
    lastSuggestedTitleRef.current = trimmed
    const isAfterManualPick = isTitleEdited && manualCategoryPickRef.current

    if (categoryId && !isAfterManualPick) return
    if (trimmed.length < 10) return
    if (!allCategories.length) return
    if (!isAfterManualPick && lastSuggestedKeyRef.current === trimmed) return

    suggestDebounceRef.current = setTimeout(() => {
      manualCategoryPickRef.current = false
      void runSuggestCategory(trimmed, isAfterManualPick)
    }, 800)

    return () => {
      if (suggestDebounceRef.current) clearTimeout(suggestDebounceRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runSuggestCategory is redefined every render, never add fns to deps
  }, [titleValue, allCategories, categoryId])

  const handleTitleBlur = () => {
    if (!categoryId) return
    void runSuggestCategory(titleValue?.trim() ?? "")
  }

  const clearForm = () => {
    reset(EMPTY_PRODUCT_FORM_VALUES)
    setImages([])
    setVariants([])
    setPersonalizationState({ isEnabled: false, draft: null })
    setPersonalizationFormKey(currentKey => currentKey + 1)
    setActiveImageIndex(0)
    previousImageIndexRef.current = 0
    lastSuggestedKeyRef.current = null
    lastSuggestedTitleRef.current = null
    manualCategoryPickRef.current = false
    setVariantLabelValue("")
    setVariantPriceValue("")
    setVariantQuantityValue("")
    setVariantOptions({})
    setVariantDraftKey(currentKey => currentKey + 1)
    hasOfferedPreviousVariantPriceRef.current = false
    setCategoryId(null)
    setAutoAssignedName(null)
  }

  const restoreFormSnapshot = (snapshot: PendingFormSnapshot) => {
    reset(snapshot.values)
    setImages(snapshot.images)
    setVariants(snapshot.variants)
    // The editor reads its starting values once, so a new key re-mounts it on the restored config
    setPersonalizationState(snapshot.personalization)
    setPersonalizationFormKey(currentKey => currentKey + 1)
    setActiveImageIndex(snapshot.activeImageIndex)
    previousImageIndexRef.current = snapshot.activeImageIndex
    setVariantLabelValue(snapshot.variantLabel)
    setVariantPriceValue(snapshot.variantPrice)
    setVariantQuantityValue(snapshot.variantQuantity)
    setVariantOptions(snapshot.variantOptions)
    setVariantDraftKey(currentKey => currentKey + 1)
    hasOfferedPreviousVariantPriceRef.current = Boolean(snapshot.variantPrice)
  }

  const removePendingCreatedProduct = (optimisticProductId: string) => {
    pendingCreatedProductsRef.current = pendingCreatedProductsRef.current.filter(
      product => product.optimisticProductId !== optimisticProductId,
    )
  }

  useSubscribeToProductCreated({
    pendingCreatedProductsRef,
    decreasePendingTranslations,
    onProductCreated: router.refresh,
  })

  const createProductInBackgroundFn = async ({
    optimisticProductId,
    normalizedTitle,
    normalizedDescription,
    formattedOnStock,
    submitImages,
    resolvedVariants,
    submittedPersonalization,
    snapshot,
    submittedCategoryId,
  }: {
    optimisticProductId: string
    normalizedTitle: string
    normalizedDescription: string
    formattedOnStock: number
    submitImages: ImageListType
    resolvedVariants: TProductVariantDraft[]
    submittedPersonalization: TPersonalizationDraftState["draft"]
    snapshot: PendingFormSnapshot
    submittedCategoryId: string | null
  }) => {
    try {
      await createProductFn(tGlobal, {
        title: normalizedTitle,
        description: normalizedDescription,
        onStock: formattedOnStock,
        images: submitImages,
        variants: resolvedVariants,
        personalization: submittedPersonalization,
        manageLoading: false,
        category_id: submittedCategoryId,
      })

      useOwnerProductsStore.getState().setError(null)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error)

      removePendingCreatedProduct(optimisticProductId)
      rollbackOptimisticProduct(optimisticProductId, errorMessage)
      restoreFormSnapshot(snapshot)
      decreasePendingTranslations(false)
      showToast("error", "Failed to create product", errorMessage)
    }
  }

  const onSubmit = async (data: IFormDataAddProduct) => {
    if (isSubmitting) return

    setIsSubmitting(true)

    try {
      const normalizedTitle = data.title.trim()
      const normalizedDescription = data.subTitle.trim()

      if (!images.length) {
        showToast("warning", "Image required", "Please upload at least 1 product image")
        return
      }

      // The button is already blocked in this state - this repeats the rule in code, so a submit that
      // reaches here another way (Enter in a field, a stale render) is refused the same way.
      if (isPersonalizationIncomplete) {
        showToast(
          "warning",
          tGlobal("personalize.admin_dimensions_required_title"),
          tGlobal("personalize.admin_dimensions_required"),
        )
        return
      }

      // imageIndex -1 means the variant has no image of its own - valid for a size variant (S/M/L),
      // which shows as a text chip and uses the product's first photo wherever one is unavoidable
      const resolvedVariants = variants.map(variant => ({
        ...variant,
        imageIndex: variant.imageDataUrl ? images.findIndex(image => image.data_url === variant.imageDataUrl) : -1,
      }))
      const optimisticVariants = resolvedVariants
        .map(variant => ({
          id: variant.id,
          label: variant.label.trim(),
          options: expandVariantOptionValues(variant.options ?? {})[0],
          group_id: variant.group_id,
          image_url: images[variant.imageIndex]?.data_url ?? null,
          price: variant.price,
          quantity: variant.quantity,
        }))
        .filter(variant => variant.label)
      const defaultVariantPrice = optimisticVariants[0]?.price
      // Product stock is the accumulated stock of its variants (no separate manual field)
      const formattedOnStock = optimisticVariants.reduce((sum, variant) => sum + variant.quantity, 0)
      const optimisticImages = normalizeProductImageUrls(images.map(image => image.data_url || ""))
      const optimisticProductId = `optimistic-${crypto.randomUUID()}`

      if (!defaultVariantPrice || defaultVariantPrice <= 0) {
        showToast("warning", t("variant"), t("manage_variant_empty"))
        return
      }

      const optimisticProduct: TProductDB = {
        id: optimisticProductId,
        price_id: optimisticProductId,
        owner_id: getUserId(),
        translations: createRawProductTranslations(normalizedTitle, normalizedDescription),
        price: defaultVariantPrice,
        img_url: optimisticImages,
        variants: optimisticVariants.length ? optimisticVariants : null,
        on_stock: formattedOnStock,
        category_id: categoryId,
      }

      useOwnerProductsStore.getState().setError(null)
      useOwnerProductsStore.getState().addProduct(optimisticProduct)
      pendingCreatedProductsRef.current.push({
        optimisticProductId,
        owner_id: optimisticProduct.owner_id,
        title: normalizedTitle,
        description: normalizedDescription,
        price: defaultVariantPrice,
        on_stock: formattedOnStock,
        img_url: optimisticProduct.img_url,
        variants: optimisticProduct.variants,
        category_id: categoryId,
      })

      const snapshot: PendingFormSnapshot = {
        values: data,
        images: [...images],
        variants: [...variants],
        personalization: personalizationState,
        activeImageIndex,
        variantLabel: variantLabelValue,
        variantPrice: variantPriceValue,
        variantQuantity: variantQuantityValue,
        variantOptions: { ...variantOptions },
      }
      const submitImages = [...images]

      clearForm()
      onCreated?.()

      increasePendingTranslations()

      void createProductInBackgroundFn({
        optimisticProductId,
        normalizedTitle,
        normalizedDescription,
        formattedOnStock,
        submitImages,
        resolvedVariants,
        submittedPersonalization: personalizationState.draft,
        snapshot,
        submittedCategoryId: categoryId,
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleFormSubmit = handleSubmit(onSubmit)

  const navigateToImage = (nextIndex: number) => {
    setActiveImageIndex(currentIndex => (nextIndex === currentIndex ? currentIndex : nextIndex))
  }

  const reorderImages = (sourceId: string, destinationId: string) => {
    const reorderedProductImages = reorderProductImages(images, activeImageIndex, sourceId, destinationId)
    setImages(reorderedProductImages.images)
    setActiveImageIndex(reorderedProductImages.activeImageIndex)
  }

  const makeImagePrimary = (imageIndex: number) => {
    if (imageIndex <= 0) return
    const selectedImage = images[imageIndex]
    const primaryImage = images[0]
    if (!selectedImage || !primaryImage) return
    reorderImages(selectedImage.sortableId, primaryImage.sortableId)
  }

  // The next variant of the same product nearly always costs what the last one costs, so the previous
  // variant's price is filled in as soon as the label is a real one and the price box is still empty.
  const changeVariantLabel = (nextLabel: string) => {
    setVariantLabelValue(nextLabel)

    const previousVariantPrice = variants[variants.length - 1]?.price
    if (hasOfferedPreviousVariantPriceRef.current || !previousVariantPrice || variantPriceValue) return
    if (nextLabel.trim().length < VARIANT_LABEL_LENGTH_FOR_PRICE_AUTOFILL) return

    hasOfferedPreviousVariantPriceRef.current = true
    setVariantPriceValue(formatGroupedNumberInput(String(previousVariantPrice)))
  }

  const addVariant = () => {
    const normalizedLabel = variantLabelValue.trim()
    const normalizedPrice = parseFormattedNumber(variantPriceValue)
    // Stock is optional — empty/invalid means 0 = sold out. Owner can restock later via the Edit tab.
    const parsedQuantity = parseFormattedNumber(variantQuantityValue)
    const normalizedQuantity = Number.isFinite(parsedQuantity) && parsedQuantity > 0 ? Math.floor(parsedQuantity) : 0

    const optionCombinations = expandVariantOptionValues(variantOptions)
    const groupId = crypto.randomUUID()
    if (variants.length + optionCombinations.length > MAX_PRODUCT_VARIANTS) {
      return showToast(
        "warning",
        t("warning.max_variants_title", { maxVariants: MAX_PRODUCT_VARIANTS }),
        t("warning.max_variants_subtitle", { maxVariants: MAX_PRODUCT_VARIANTS }),
      )
    }

    if (!normalizedLabel) {
      return showToast("warning", "Variant label required", "Enter a variant label like Bright Black Gray")
    }

    if (!Number.isFinite(normalizedPrice) || normalizedPrice <= 0) {
      return showToast("warning", t("variant_price"), t("manage_variant_price_required"))
    }

    setVariants(currentVariants => [
      ...currentVariants,
      ...optionCombinations.map((options, index) => ({
        id: index === 0 ? groupId : crypto.randomUUID(),
        label: normalizedLabel,
        options: toVariantOptionValues(options),
        group_id: groupId,
        imageIndex: isVariantImageAttached ? activeImageIndex : -1,
        imageDataUrl: isVariantImageAttached ? (images[activeImageIndex]?.data_url ?? null) : null,
        price: normalizedPrice,
        quantity: normalizedQuantity,
      })),
    ])
    setVariantLabelValue("")
    setVariantPriceValue("")
    setVariantQuantityValue("")
    setVariantOptions({})
    setVariantDraftKey(currentKey => currentKey + 1)
    // The row is empty again, so the next label earns its own price offer
    hasOfferedPreviousVariantPriceRef.current = false
  }

  const removeVariant = (groupId: string) => {
    setVariants(currentVariants => currentVariants.filter(variant => (variant.group_id ?? variant.id) !== groupId))
  }

  useEffect(() => {
    previousImageIndexRef.current = activeImageIndex
  }, [activeImageIndex])

  return (
    <div
      className="panel-scroll mx-auto flex h-full min-h-0 w-full flex-col gap-3 overflow-y-auto tablet:grid tablet:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] tablet:overflow-hidden"
      data-cy="add-product-layout">
      {/* ── LEFT: Image Gallery and print area ── */}
      <ImageUploading
        multiple
        value={images}
        onChange={onChange}
        maxNumber={MAX_PRODUCT_IMAGES}
        maxFileSize={MAX_IMAGE_FILE_SIZE_BYTES}
        resolutionWidth={MIN_IMAGE_RESOLUTION.width}
        resolutionHeight={MIN_IMAGE_RESOLUTION.height}
        resolutionType="more"
        dataURLKey="data_url"
        onError={(errors, files) => {
          void showToastWarningFn(
            tGlobal,
            errors,
            {
              maxNumber: MAX_PRODUCT_IMAGES,
              maxFileSize: MAX_IMAGE_FILE_SIZE_BYTES,
              minResolution: MIN_IMAGE_RESOLUTION,
            },
            files,
          )
        }}>
        {({ imageList, onImageUpload, onImageRemoveAll, onImageRemove, isDragging, dragProps }) => {
          const safeActiveImageIndex = imageList[activeImageIndex] ? activeImageIndex : 0
          const activeImage = imageList[safeActiveImageIndex]
          const isPrimaryImage = safeActiveImageIndex === 0
          const hasPrevImage = safeActiveImageIndex > 0
          const hasNextImage = safeActiveImageIndex < imageList.length - 1
          const imageDirection = safeActiveImageIndex >= previousImageIndexRef.current ? "next" : "prev"

          return (
            <section className="panel-scroll flex shrink-0 flex-col gap-2 pb-1 tablet:min-h-0 tablet:overflow-y-auto">
              {/* Upload trigger */}
              <button
                className={twMerge(
                  "group flex shrink-0 flex-col items-center justify-center gap-1 rounded border border-dashed border-white/15 bg-white/[0.02] px-4 py-2.5 text-center transition-colors duration-150",
                  "hover:border-success-accent/40 hover:bg-success-accent/10",
                  isDragging && "border-success-accent/60 bg-success-accent/12",
                  isDraggingg && "fixed inset-0 z-[101] rounded-none border-0 bg-[#0a0f15]/95",
                )}
                ref={dragZone}
                data-testid="add-product-upload"
                onClick={onImageUpload}
                disabled={isLoading}
                type="button"
                onKeyDown={event => {
                  if (event.key === "Tab" && !event.shiftKey) {
                    event.preventDefault()
                    titleInputRef.current?.focus()
                  }
                }}
                {...dragProps}>
                <div className="flex h-8 w-8 items-center justify-center rounded bg-white/[0.05] text-success-accent">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <path
                      d="M8 2v8M5 5l3-3 3 3"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M2 11v1a2 2 0 002 2h8a2 2 0 002-2v-1"
                      stroke="rgba(255,255,255,0.3)"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <div>
                  <p className="text-xs font-medium text-white/80">
                    {isDragging ? t("drop_files_here") : t("click_or_drop_here")}
                  </p>
                </div>
              </button>

              {/* 16:9 main preview — black bars only behind a real image, panel surface when empty
                  so clearing the form on submit doesn't flash a black slab */}
              <div
                style={{ aspectRatio: activeImage ? "16/9" : undefined }}
                className={twMerge(
                  "relative w-full shrink-0 overflow-hidden rounded",
                  activeImage ? "max-h-60 bg-black" : "h-24 bg-white/[0.02]",
                )}>
                {activeImage ? (
                  <>
                    <AnimatePresence initial={false} custom={imageDirection} mode="popLayout">
                      <motion.div
                        className="absolute inset-0"
                        key={`${safeActiveImageIndex}-${activeImage.data_url}`}
                        custom={imageDirection}
                        variants={previewImageVariants}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        transition={{ duration: 0.5, ease: "easeInOut" }}>
                        <Image
                          className="h-full w-full object-contain"
                          src={activeImage.data_url}
                          alt={`product-preview-${safeActiveImageIndex + 1}`}
                          fill
                          sizes="(max-width: 768px) 100vw, 45vw"
                        />
                      </motion.div>
                    </AnimatePresence>

                    {imageList.length > 1 && (
                      <>
                        <button
                          className={twMerge(
                            "absolute inset-y-0 left-0 z-10 flex w-[44px] items-center justify-center bg-black/40 transition-opacity duration-200",
                            hasPrevImage ? "cursor-pointer hover:bg-black/55" : "cursor-default opacity-30",
                          )}
                          type="button"
                          aria-label={tGlobal("common.previous_image")}
                          onClick={() => hasPrevImage && navigateToImage(safeActiveImageIndex - 1)}
                          disabled={!hasPrevImage}>
                          <FaAngleLeft className="h-6 w-6 text-white" />
                        </button>
                        <button
                          className={twMerge(
                            "absolute inset-y-0 right-0 z-10 flex w-[44px] items-center justify-center bg-black/40 transition-opacity duration-200",
                            hasNextImage ? "cursor-pointer hover:bg-black/55" : "cursor-default opacity-30",
                          )}
                          type="button"
                          aria-label={tGlobal("common.next_image")}
                          onClick={() => hasNextImage && navigateToImage(safeActiveImageIndex + 1)}
                          disabled={!hasNextImage}>
                          <FaAngleRight className="h-6 w-6 text-white" />
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2">
                    <div className="flex h-12 w-12 items-center justify-center rounded bg-white/[0.04]">
                      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                        <rect x="2" y="4" width="16" height="12" rx="2" stroke="rgba(255,255,255,0.15)" strokeWidth="1.5" />
                        <circle cx="7" cy="8.5" r="1.5" stroke="rgba(255,255,255,0.15)" strokeWidth="1.5" />
                        <path
                          d="M2 13l4-3 3 2.5 3-4 4 4.5"
                          stroke="rgba(255,255,255,0.15)"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    <p className="text-[11px] text-white/70">{t("click_or_drop_here")}</p>
                  </div>
                )}

                {imageList.length > 1 && (
                  <span className="absolute bottom-3 right-3 rounded-lg bg-black/50 px-2 py-1 text-[10px] text-white/60 backdrop-blur-sm">
                    {safeActiveImageIndex + 1} / {imageList.length}
                  </span>
                )}
              </div>

              {/* Thumbnail strip */}
              {imageList.length > 1 && (
                <SortableProductImageStrip
                  activeImageIndex={safeActiveImageIndex}
                  disabled={isLoading}
                  images={imageList as TSortableProductImage[]}
                  onReorder={reorderImages}
                  onSelect={navigateToImage}
                />
              )}

              {/* Image actions */}
              {activeImage && (
                <div className={twMerge("grid shrink-0 gap-1.5", imageList.length > 1 ? "grid-cols-3" : "grid-cols-2")}>
                  <button
                    className={twMerge(
                      "flex h-9 items-center justify-center gap-2 rounded border text-[11px] font-medium transition-colors disabled:opacity-40",
                      isPrimaryImage
                        ? "border-success-accent/35 bg-success-accent/12 text-success-accent"
                        : "border-white/10 bg-white/[0.04] text-white/60 hover:bg-white/[0.07] hover:text-white/80",
                    )}
                    type="button"
                    onClick={() => makeImagePrimary(safeActiveImageIndex)}
                    disabled={isLoading}
                    aria-pressed={isPrimaryImage}>
                    <span
                      className={twMerge(
                        "flex h-4 w-4 items-center justify-center rounded border transition-colors",
                        isPrimaryImage
                          ? "border-success-accent bg-success-accent text-title-foreground"
                          : "border-white/18 bg-transparent text-transparent",
                      )}>
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                        <path
                          d="M2 5.2L4.1 7.3L8 2.8"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                    {t("primary_image")}
                  </button>
                  <button
                    className="h-9 rounded border border-danger/50 bg-danger/8 text-[11px] font-medium text-danger transition-colors hover:bg-danger/12 disabled:opacity-40"
                    type="button"
                    onClick={() => onImageRemove(safeActiveImageIndex)}
                    disabled={isLoading}>
                    {t("remove")}
                  </button>
                  {imageList.length > 1 && (
                    <button
                      className="h-9 rounded border border-danger/50 bg-danger/8 text-[11px] font-medium text-danger transition-colors hover:bg-danger/12 disabled:opacity-40"
                      type="button"
                      onClick={() => {
                        onImageRemoveAll()
                        setActiveImageIndex(0)
                      }}
                      disabled={isLoading}>
                      {t("remove_all_images")}
                    </button>
                  )}
                </div>
              )}

              <div className="grid gap-1 rounded border border-white/10 bg-foreground/20 px-2.5 py-2" data-cy="add-product-preview">
                {titleValue && <p className="line-clamp-2 text-sm font-semibold text-title">{titleValue}</p>}
                <p className="truncate text-xs text-subTitle" title={previewCategory}>{previewCategory}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <p className="font-semibold text-success">{previewPrice}</p>
                  <p className="text-subTitle">{t("on_stock")} {previewStock}</p>
                </div>
              </div>

              <details className="group shrink-0 rounded border border-white/8 bg-white/[0.02]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-3 text-sm font-semibold text-white/80 marker:hidden">
                  <span>{tGlobal("personalize.admin_title")}</span>
                  <span className="text-success-accent transition-transform group-open:rotate-180" aria-hidden="true">▾</span>
                </summary>
                <div className="grid gap-1.5 border-t border-white/8 p-3">
                  <p className="text-[11px] text-white/70">{tGlobal("personalize.admin_add_product_hint")}</p>
                  <PersonalizationForm
                    className="rounded-none border-0 bg-transparent p-0 shadow-none"
                    key={personalizationFormKey}
                    imageUrls={imageDataUrls}
                    personalization={restoredPersonalization}
                    onDraftChange={setPersonalizationState}
                    onGeneratedMockup={replaceMockupImage}
                  />
                </div>
              </details>
            </section>
          )
        }}
      </ImageUploading>

      {/* ── RIGHT: Details Form + Variants ── */}
      <form
        className="panel-scroll flex shrink-0 flex-col gap-2.5 px-1 pb-1 tablet:min-h-0 tablet:overflow-y-auto"
        noValidate
        onSubmit={event => {
          event.preventDefault()
          event.stopPropagation()
          event.currentTarget.scrollTo({ top: 0, behavior: "smooth" })
          void handleFormSubmit(event)
        }}>
        <div className="grid items-end gap-2 tablet:grid-cols-[minmax(0,1fr)_auto]">
          {/* Category */}
          <div className="grid gap-1.5">
            <div className="flex items-center gap-2">
              <label
                className="px-0.5 text-[11px] font-semibold uppercase tracking-widest text-white/70"
                id="add-product-category-label">
                {tGlobal("category.edit_category")}
              </label>
              {isSuggestingCategory && (
                <span className="text-[10px] text-white/70 animate-pulse">{tGlobal("category.ai_suggesting")}</span>
              )}
              {!isSuggestingCategory && autoAssignedName && categoryId && (
                <span className="flex items-center gap-1 rounded bg-success/10 px-1.5 py-0.5 text-[10px] text-success">
                  {tGlobal("category.auto_assigned")}: {autoAssignedName}
                  <button
                    className="ml-0.5 text-success/60 hover:text-success"
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      setCategoryId(null)
                      setAutoAssignedName(null)
                    }}>
                    ×
                  </button>
                </span>
              )}
            </div>
            <CategoryDropdown
              categories={allCategories}
              value={categoryId}
              onChange={id => {
                setCategoryId(id)
                setAutoAssignedName(null)
                manualCategoryPickRef.current = true
              }}
              disabled={isLoading}
              uncategorizedLabel={tGlobal("category.uncategorized")}
              ariaLabelledBy="add-product-category-label"
            />
          </div>
          <dl className="flex h-10 items-center gap-4 rounded border border-white/10 px-3 text-xs" data-cy="add-product-summary">
            <div className="flex items-center gap-1.5"><dt className="text-subTitle">{t("price")}</dt><dd className="font-semibold text-title">{previewPrice}</dd></div>
            <div className="flex items-center gap-1.5"><dt className="text-subTitle">{t("on_stock")}</dt><dd className="font-semibold text-title">{previewStock}</dd></div>
          </dl>
        </div>

        {/* Title */}
        <div className="grid gap-1.5">
          <label className="px-0.5 text-[11px] font-semibold uppercase tracking-widest text-white/70" htmlFor="title">
            {t("title")}
          </label>
          <ProductInput
            className={twMerge(inputCn, "h-10")}
            id="title"
            register={register}
            errors={errors}
            disabled={isLoading}
            required
            placeholder={t("placeholder.title")}
            onBlur={handleTitleBlur}
            externalInputRef={element => {
              titleInputRef.current = element
            }}
          />
        </div>

        {/* Description */}
        <div className="grid gap-1.5">
          <div className="grid gap-0.5">
            <div className="flex items-center gap-2">
              <label
                className="px-0.5 text-[11px] font-semibold uppercase tracking-widest text-white/70"
                id="add-product-description-label">
                {t("description")}
              </label>
              <RichTextToolbar onWrap={marker => wrapRef.current?.(marker)} />
            </div>
            <MarkdownEditor
              className={twMerge(inputCn, "min-h-20 [&_.ProseMirror]:min-h-16")}
              ref={descriptionRef}
              id="add-product-description"
              ariaLabelledBy="add-product-description-label"
              onWrapRef={wrapRef}
              value={descriptionValue ?? ""}
              onChange={nextValue => setValue("subTitle", nextValue, { shouldValidate: false })}
              onBlur={() => void trigger("subTitle")}
              onTabAtEnd={() => variantLabelInputRef.current?.focus()}
              disabled={isLoading}
              placeholder={t("placeholder.description")}
            />
          </div>
          {errors.subTitle?.message && <p className="font-secondary text-danger text-xs">{errors.subTitle.message as string}</p>}
        </div>

        {/* ── Variants (moved from left col) ── */}
        <div className="grid gap-2 rounded border border-white/8 bg-white/[0.02] p-2.5">
          <div
            className="grid gap-2 tablet:grid-cols-2 laptop:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
            data-cy="variant-entry-fields">
            <label className="grid flex-1 gap-1.5">
              <span className="whitespace-nowrap px-0.5 text-[11px] font-semibold uppercase tracking-widest text-white/70">
                {t("variant_label")}
              </span>
              <input
                className="h-10 w-full rounded border border-white/15 bg-white/[0.07] px-3 text-[14px] text-white outline-none transition-colors placeholder:text-white/70 focus:border-success-accent/35 focus:bg-white/[0.09]"
                data-cy="add-product-variant-label"
                ref={variantLabelInputRef}
                value={variantLabelValue}
                onChange={event => changeVariantLabel(event.target.value)}
                placeholder={t("variant_label")}
                disabled={isLoading}
              />
            </label>
            <label className="grid gap-1.5">
              <span className="whitespace-nowrap px-0.5 text-[11px] font-semibold uppercase tracking-widest text-white/70">
                {t("variant_price")}
              </span>
              <input
                className="h-10 w-full rounded border border-white/15 bg-white/[0.07] px-3 text-[14px] text-white outline-none transition-colors placeholder:text-white/70 focus:border-success-accent/35 focus:bg-white/[0.09]"
                data-cy="add-product-variant-price"
                value={variantPriceValue}
                onChange={event => setVariantPriceValue(formatGroupedNumberInput(event.target.value))}
                placeholder={t("placeholder.price")}
                disabled={isLoading}
                inputMode="decimal"
              />
            </label>
            <label className="grid gap-1.5">
              <span className="whitespace-nowrap px-0.5 text-[11px] font-semibold uppercase tracking-widest text-white/70">
                {t("variant_quantity")}
              </span>
              <input
                className="h-10 w-full rounded border border-white/15 bg-white/[0.07] px-3 text-[14px] text-white outline-none transition-colors placeholder:text-white/70 focus:border-success-accent/35 focus:bg-white/[0.09]"
                data-cy="add-product-variant-quantity"
                value={variantQuantityValue}
                onChange={event => setVariantQuantityValue(formatGroupedNumberInput(event.target.value))}
                placeholder="0"
                disabled={isLoading}
                inputMode="numeric"
              />
            </label>
            <button
              className="h-10 rounded border border-success-accent/30 bg-success-accent/10 px-4 text-[13px] font-semibold text-success-accent transition-colors tablet:self-end hover:bg-success-accent/15 disabled:cursor-default disabled:opacity-40"
              data-cy="add-product-variant-submit"
              type="button"
              onClick={addVariant}
              disabled={isLoading || variants.length >= MAX_PRODUCT_VARIANTS}>
              {t("add_variant_action")}
            </button>
          </div>

          <details className="group rounded border border-white/8 px-2" data-cy="add-product-variant-options">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-2 text-xs font-semibold text-subTitle marker:hidden">
              {t("variant_options_for_new")}
              <span className="transition-transform group-open:rotate-180" aria-hidden="true">▾</span>
            </summary>
            <div className="grid gap-2 border-t border-white/8 py-2">
              <VariantOptionsEditor
                key={variantDraftKey}
                variantLabel={variantLabelValue}
                options={variantOptions}
                onChange={setVariantOptions}
                disabled={isLoading}
              />

              <label className="flex w-fit items-center gap-2 text-[11px] text-white/70">
                <input
                  type="checkbox"
                  checked={isVariantImageAttached}
                  onChange={event => setIsVariantImageAttached(event.target.checked)}
                  disabled={isLoading || !images.length}
                />
                {t("variant_image_optional")}
              </label>

              {/* The print area is measured against the attached photo, so a variant showing another
                  variant's photo makes the buyer's preview lie about what gets printed */}
              {isVariantImageAttached && <p className="text-[11px] text-white/70">{t("variant_image_matches_hint")}</p>}

              <p className="text-[11px] text-white/70">{t("manage_variant_help")}</p>
              {variants.length === 0 && <p className="px-0.5 text-xs text-subTitle">{t("add_variant_required")}</p>}
            </div>
          </details>

          {variants.length > 0 && (
            <div className="grid gap-2 tablet:grid-cols-2">
              {groupVariantDrafts(variants).map(group => {
                const variant = group[0]
                const groupId = variant.group_id ?? variant.id
                const variantImage = images.find(image => image.data_url === variant.imageDataUrl)
                const variantImageIndex = images.findIndex(image => image.data_url === variant.imageDataUrl)

                return (
                  <div className="flex items-center gap-2 rounded border border-white/8 bg-white/[0.03] p-2" key={groupId}>
                    {variantImage?.data_url && (
                      <button
                        className="relative h-14 w-14 shrink-0 overflow-hidden rounded border border-white/10"
                        type="button"
                        tabIndex={-1}
                        onClick={() => variantImageIndex >= 0 && navigateToImage(variantImageIndex)}>
                        <Image
                          className="h-full w-full object-cover"
                          src={variantImage.data_url}
                          alt={variant.label}
                          fill
                          sizes="56px"
                        />
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium text-white">{getVariantGroupLabel(group)}</p>
                      {Object.entries(getVariantGroupOptions(group)).map(([name, values]) => (
                        <p className="text-[11px] text-subTitle" key={name}>{name}: {values.join(", ")}</p>
                      ))}
                      <p className="mt-0.5 text-[11px] text-success">{formatCurrency(variant.price)}</p>
                      <p className={twMerge("mt-0.5 text-[11px]", variant.quantity > 0 ? "text-white/70" : "text-warning")}>
                        {variant.quantity > 0 ? `${variant.quantity} ${t("on_stock")}` : t("out_of_stock_label")}
                      </p>
                    </div>
                    <button
                      className="rounded border border-danger/50 bg-danger/8 px-3 py-2 text-[11px] font-medium text-danger transition-colors hover:bg-danger/12"
                      type="button"
                      tabIndex={-1}
                      onClick={() => removeVariant(groupId)}>
                      {t("remove")}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Submit */}
        <button
          className={twMerge(
            "ml-0.5 mt-auto min-h-[40px] w-[calc(100%-0.25rem)] rounded border border-success-accent/30 bg-success-accent/10 px-4 py-2 text-[14px] font-semibold text-success-accent transition-colors duration-150",
            "hover:bg-success-accent/15",
            (isLoading || !images.length || variants.length === 0 || isPersonalizationIncomplete) &&
              "cursor-not-allowed opacity-50",
          )}
          type="submit"
          data-cy="create-product"
          disabled={isLoading || !images.length || variants.length === 0 || isPersonalizationIncomplete}>
          {t("create_product")}
        </button>
        {isPersonalizationIncomplete && (
          <p className="text-[11px] text-warning" role="status">
            {tGlobal("personalize.admin_dimensions_required")}
          </p>
        )}
      </form>
    </div>
  )
}
