import "react-loading-skeleton/dist/skeleton.css"

import { NavbarSkeleton } from "./NavbarSkeleton"
import { CatalogSkeleton } from "./InitialPageLoading/CatalogSkeleton"

// http://localhost:6006/?path=/story/foundations-skeletons--page-loading
export function InitialPageLoadingSkeleton() {
  return (
    <div className="inset-0 z-[99] h-[100dvh] overflow-hidden bg-background" aria-busy="true" id="initial-loading">
      <div className="h-16" aria-hidden="true">
        <NavbarSkeleton />
      </div>
      <CatalogSkeleton />
    </div>
  )
}
