import { CatalogProductGrid } from "@/[locale]/(site)/components/CatalogProductGrid"

const catalogPlaceholders = Array.from({ length: 8 }, (_, index) => index)

// http://localhost:6006/?path=/story/foundations-skeletons--page-loading
export function CatalogSkeleton() {
  return (
    <div
      className="mx-auto grid w-full max-w-[2200px] grid-cols-1 gap-1 px-3 pt-2 motion-safe:animate-pulse laptop:grid-cols-[minmax(0,1fr)_minmax(320px,25%)] laptop:px-4 4xl:max-w-[3000px]"
      aria-hidden="true">
      <div className="min-w-0 rounded border border-success/15 bg-foreground/20 px-4 py-2">
        <div className="mb-2 flex flex-col gap-2 tablet:flex-row tablet:items-center tablet:justify-between">
          <div className="h-6 w-52 max-w-full rounded bg-foreground-accent/60" />
          <div className="h-11 w-full rounded bg-foreground-accent/40 tablet:max-w-[440px]" />
        </div>
        <div className="mb-2 flex gap-2">
          <div className="h-11 w-12 rounded bg-foreground-accent/40" />
          <div className="h-11 w-24 rounded bg-foreground-accent/40" />
          <div className="h-11 w-20 rounded bg-foreground-accent/40" />
        </div>

        <CatalogProductGrid>
          {catalogPlaceholders.map(placeholder => (
            <li className="min-w-0 overflow-hidden rounded-md border border-border-color/20" key={placeholder}>
              <div className="aspect-[4/3] bg-foreground-accent/50" />
              <div className="flex flex-col gap-1.5 bg-background/90 p-2">
                <div className="h-4 w-3/4 rounded bg-foreground-accent/60" />
                <div className="flex items-center justify-between gap-1.5">
                  <div className="h-8 w-16 rounded bg-foreground-accent/40" />
                  <div className="hidden h-8 w-20 rounded bg-foreground-accent/40 laptop:block" />
                </div>
              </div>
            </li>
          ))}
        </CatalogProductGrid>
      </div>

      <div className="hidden min-w-0 rounded border border-success/15 bg-foreground/20 p-3 laptop:block">
        <div className="mb-3 h-5 w-40 rounded bg-foreground-accent/60" />
        <div className="h-24 rounded bg-foreground-accent/40" />
      </div>
    </div>
  )
}
