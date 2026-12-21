import type { ReactNode } from "react"

// http://localhost:6006/?path=/story/commerce-catalog--product-grid
export function CatalogProductGrid({ children }: { children: ReactNode }) {
  return (
    <ul className="grid grid-cols-1 items-stretch gap-3 mobile:grid-cols-2 tablet:grid-cols-3 desktop:grid-cols-4">
      {children}
    </ul>
  )
}
