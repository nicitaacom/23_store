import { cache } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { BiArrowBack, BiChevronRight } from "react-icons/bi"

import type { TCategory } from "@/ts/categories/TCategory"
import { ProductDetailView } from "./ProductDetailView"
import { createPublicCatalogClient } from "@/libs/publicCatalog"
import { getScopedI18n } from "@/locales/server"
import { normalizeProduct } from "@/utils/productVariants"
import supabaseServer from "@/libs/supabase/supabaseServer"
import { toProductLocale } from "@/utils/product"

interface ProductPageProps {
  params: Promise<{
    locale: string
    productId: string
  }>
}

const getProductById = cache(async (productId: string) => {
  const supabase = createPublicCatalogClient()
  const productResponse = await supabase.from("23_products").select("*").eq("id", productId).maybeSingle()

  if (productResponse.error) {
    throw productResponse.error
  }

  if (!productResponse.data) {
    return null
  }

  return normalizeProduct(productResponse.data)
})

const getCategoryById = cache(async (categoryId: string | null): Promise<TCategory | null> => {
  if (!categoryId) return null

  const supabase = createPublicCatalogClient()
  const categoryResponse = await supabase
    .from("23_categories")
    .select("id, name, parent_id")
    .eq("id", categoryId)
    .maybeSingle()

  if (categoryResponse.error) throw categoryResponse.error
  return categoryResponse.data as TCategory | null
})

export async function generateMetadata({ params: paramsPromise }: ProductPageProps): Promise<Metadata> {
  const params = await paramsPromise
  const getProductByIdResp = await getProductById(params.productId)
  const translation = getProductByIdResp
    ? getProductByIdResp.translations[toProductLocale(params.locale)] ?? getProductByIdResp.translations.fi
    : null

  return {
    title: translation ? `${translation.title} - Joki` : "Product - Joki",
    description: translation?.description ?? "Product page",
  }
}

export default async function ProductPage({ params: paramsPromise }: ProductPageProps) {
  const params = await paramsPromise
  const t = await getScopedI18n("product")
  const tCategory = await getScopedI18n("category")
  const supabase = await supabaseServer()
  const { data: { user } } = await supabase.auth.getUser()
  const getProductByIdResp = await getProductById(params.productId)
  const translation = getProductByIdResp
    ? getProductByIdResp.translations[toProductLocale(params.locale)] ?? getProductByIdResp.translations.fi
    : null

  if (!getProductByIdResp) {
    notFound()
  }

  const getCategoryByIdResp = await getCategoryById(getProductByIdResp.category_id ?? null)
  const categoryHref = getCategoryByIdResp
    ? `/${params.locale}?category=${getCategoryByIdResp.id}&page=1`
    : `/${params.locale}`

  return (
    <div className="product-detail-page min-h-[calc(100dvh-64px)] w-full bg-background px-3 py-4 text-title tablet:px-6 tablet:py-6">
      <section className="mx-auto flex w-full max-w-[1440px] flex-col gap-3">
        <nav className="flex flex-wrap items-center gap-2 text-sm text-subTitle">
          <Link className="transition-colors duration-200 hover:text-success" href={categoryHref}>
            {getCategoryByIdResp?.name ?? tCategory("uncategorized")}
          </Link>
          <BiChevronRight className="text-base opacity-60" />
          <span className="max-w-full truncate text-title">{translation?.title}</span>
        </nav>

        <Link
          className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-[4px] border border-success/40 bg-background/85 px-4 py-2 text-sm font-semibold text-title shadow-sm backdrop-blur-sm transition-colors duration-200 hover:border-success hover:bg-success hover:text-title-foreground hover:shadow-[0_0_0_2px_hsl(var(--success)/0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-success/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background max-[767px]:px-2 max-[767px]:py-1"
          href={`/${params.locale}`}>
          <BiArrowBack className="text-lg" />
          {t("back_to_catalog")}
        </Link>

        <ProductDetailView category={getCategoryByIdResp} product={getProductByIdResp} isAuthenticated={!!user} />
      </section>
    </div>
  )
}
