"use client"

import { memo } from "react"

import { TProductDB } from "@/ts/product/TProductDB"
import { Product } from "."
import { PersonalizeModal } from "@/components/ui/Modals/PersonalizeModal/PersonalizeModal"

interface ProductsProps {
  products: TProductDB[] | undefined
}

function Products({ products }: ProductsProps) {
  // output products with product.quantity that I take from user ? cart_products : anonymousCart.cartProducts
  // set individual quantity for each user in updatedProducts variable

  return (
    <div className="w-full min-w-0 rounded mobile:border-[1px] broder-border-color">
      <ul className="grid grid-cols-1 items-stretch gap-3 mobile:grid-cols-2 tablet:grid-cols-3 desktop:grid-cols-4">
        {products?.map(product => (
          <li className="min-w-0" key={product.id}>
            <Product {...product} compact />
          </li>
        ))}
      </ul>

      {/* One modal for the whole list - it reads which product to show from ?productId= */}
      <PersonalizeModal products={products ?? []} />
    </div>
  )
}
export default memo(Products)
