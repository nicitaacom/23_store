import { afterEach, describe, expect, it, vi } from "vitest"

import { embedReceiptImages } from "@/api/send-email/embedReceiptImages"

describe("receipt images", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("embeds the logo and downloads a repeated product photo once", async () => {
    const getImage = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), {
      headers: { "content-type": "image/png" },
    }))
    vi.stubGlobal("fetch", getImage)
    const productImage = '<img data-receipt-product-image="" src="/product.png">'
    const receipt = await embedReceiptImages(`<img src="cid:joki-logo">${productImage}${productImage}`)

    expect(getImage).toHaveBeenCalledTimes(1)
    expect(receipt.attachments.map(attachment => attachment.content_id)).toEqual(["joki-logo", "receipt-product-1"])
    expect(receipt.html.match(/src="cid:receipt-product-1"/g)).toHaveLength(2)
  })

  it("uses the bundled fallback when the storefront returns 404", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })))
    const receipt = await embedReceiptImages('<img data-receipt-product-image="" src="/missing.png">')

    expect(receipt.attachments.map(attachment => attachment.content_id)).toEqual(["receipt-product-fallback"])
    expect(receipt.html).toContain('src="cid:receipt-product-fallback"')
  })

  it("keeps a third-party HTTPS photo without downloading it", async () => {
    const getImage = vi.fn()
    vi.stubGlobal("fetch", getImage)
    const html = '<img data-receipt-product-image="" src="https://images.example.com/product.png?size=96&amp;fit=cover">'
    const receipt = await embedReceiptImages(html)

    expect(getImage).not.toHaveBeenCalled()
    expect(receipt.attachments).toEqual([])
    expect(receipt.html).toBe(html)
  })
})
