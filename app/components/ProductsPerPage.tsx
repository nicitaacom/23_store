"use client"
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { BiChevronUp } from "react-icons/bi"

import { defaultPerPage, perPage } from "@/constant/perPage"
import { useScopedI18n } from "@/locales/client"

// http://localhost:6006/?path=/story/commerce-catalog--search-form
export default function ProductsPerPage({ className }: { className?: string }) {
  const t = useScopedI18n("product")
  const [showDropdown, setShowDropdown] = useState(false)
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const selectedPerPage = Number(searchParams?.get("perPage") || defaultPerPage)
  const selectedQuery = searchParams?.get("query")?.trim() || ""
  const selectedCategory = searchParams?.get("category")

  /* for close on clicking outside */
  const dropdownContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showDropdown) return

    const handler = (e: MouseEvent) => {
      if (e.target instanceof Element && !dropdownContainerRef.current?.contains(e.target)) {
        setShowDropdown(false)
      }
    }

    document.addEventListener("mousedown", handler)

    return () => {
      document.removeEventListener("mousedown", handler)
    }
  }, [showDropdown])

  /* for closing on esc */
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowDropdown(false)
      }
    }

    if (typeof document !== "undefined") {
      document.addEventListener("keydown", handleKeyDown)
    }

    return () => {
      if (typeof document !== "undefined") {
        document.removeEventListener("keydown", handleKeyDown)
      }
    }
  }, [])

  const createHref = (nextPerPage: number) => {
    const params = new URLSearchParams({
      page: "1",
      perPage: String(nextPerPage),
    })

    if (selectedQuery) {
      params.set("query", selectedQuery)
    }
    if (selectedCategory) params.set("category", selectedCategory)

    return `${pathname}?${params.toString()}`
  }

  return (
    <div className={`relative shrink-0 ${className ?? ""}`} ref={dropdownContainerRef}>
      {/* Container content */}
      <button
        className="flex h-11 min-w-[112px] items-center justify-between gap-3 rounded border border-success/25 bg-[#111315] px-3 text-sm font-medium text-title transition-colors duration-150 hover:border-success/50 hover:bg-success/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background tablet:min-w-[156px] tablet:text-base"
        data-cy="products-per-page"
        type="button"
        aria-label={`${selectedPerPage} ${t("per_page")}`}
        aria-expanded={showDropdown}
        aria-controls="products-per-page-menu"
        onClick={() => setShowDropdown(!showDropdown)}>
        <span className="flex items-center gap-1">
          {selectedPerPage} <span className="hidden tablet:inline">{t("per_page")}</span>
        </span>
        <BiChevronUp
          aria-hidden="true"
          className={`shrink-0 text-lg text-success transition-transform duration-150 ${showDropdown ? "rotate-180" : ""}`}
        />
      </button>

      {/* Dropdown content */}
      <div
        className={`absolute bottom-full left-0 right-0 z-10 mb-1 flex flex-col overflow-hidden rounded border border-success/25 bg-[#111315] p-1 text-center text-sm shadow-[0_10px_28px_rgba(0,0,0,0.28)] transition-all duration-150 ${
          showDropdown ? "visible translate-y-0 opacity-100" : "pointer-events-none invisible -translate-y-1 opacity-0"
        }`}
        id="products-per-page-menu">
        {perPage.map(perPage => (
          <Link
            className={`flex min-h-[44px] items-center justify-center rounded px-3 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/70 ${
              selectedPerPage === perPage ? "bg-success/15 text-success" : "text-title hover:bg-white/5"
            }`}
            onClick={() => {
              setShowDropdown(false)
            }}
            href={createHref(perPage)}
            prefetch={false}
            scroll={false}
            data-cy="products-per-page-option"
            key={perPage}>
            {perPage}
          </Link>
        ))}
      </div>
    </div>
  )
}
