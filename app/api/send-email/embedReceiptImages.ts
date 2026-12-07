import { readFile } from "node:fs/promises"
import { join } from "node:path"

const storeOrigin = "https://www.jokik.fi"
const fallbackPath = "/no-image-fallback.png"
const maxImageBytes = 512 * 1024
const maxProductImages = 6
const supportedImageTypes = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"])
const productImageTagPattern = /<img\b[^>]*\bdata-receipt-product-image=""[^>]*>/gi
const imageSourcePattern = /(\ssrc=")([^"]+)(")/i

async function getImageAttachment(url: URL, contentId: string) {
  try {
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(2500) })
    const contentType = response.headers.get("content-type")?.split(";")[0]
    if (!response.ok || !contentType || !supportedImageTypes.has(contentType) || !response.body) return

    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxImageBytes) {
        await reader.cancel()
        return
      }
      chunks.push(value)
    }
    if (!size) return

    return {
      content: Buffer.concat(chunks).toString("base64"),
      content_type: contentType,
      content_id: contentId,
      filename: `${contentId}.${contentType.split("/")[1]}`,
    }
  } catch {
    // The receipt can still be delivered with the bundled placeholder.
  }
}

export async function embedReceiptImages(html: string) {
  const attachments = []
  if (html.includes('src="cid:joki-logo"')) {
    attachments.push({
      content: await readFile(join(process.cwd(), "public", "joki-light.png"), "base64"),
      filename: "joki-light.png",
      content_type: "image/png",
      content_id: "joki-logo",
    })
  }

  const imageSources = new Set<string>()
  for (const [imageTag] of html.matchAll(productImageTagPattern)) {
    const source = imageTag.match(imageSourcePattern)?.[2]
    if (source) imageSources.add(source)
  }

  const productImages = new Map<string, string>()
  const productAttachments = await Promise.all([...imageSources].map(async (source, index) => {
    const decodedSource = source.replaceAll("&amp;", "&")
    const url = URL.canParse(decodedSource, storeOrigin) ? new URL(decodedSource, storeOrigin) : undefined
    const isHttps = url?.protocol === "https:" && !url.username && !url.password
    const isStoreAsset = url?.origin === storeOrigin && /^\/[^?#]+\.(png|jpe?g|gif|webp|avif)$/i.test(url.pathname)
    const isProductStorage = url?.origin === process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") &&
      url?.pathname.startsWith("/storage/v1/object/public/23_product-images/")

    const contentId = `receipt-product-${index + 1}`
    if (url && isHttps && (isStoreAsset || isProductStorage) && url.pathname !== fallbackPath && index < maxProductImages) {
      const getImageAttachmentResp = await getImageAttachment(url, contentId)
      if (getImageAttachmentResp) {
        productImages.set(source, `cid:${contentId}`)
        return getImageAttachmentResp
      }
    }

    const keepRemote = url && isHttps && url.pathname !== fallbackPath &&
      (!(isStoreAsset || isProductStorage) || index >= maxProductImages)
    productImages.set(source, keepRemote ? url.href.replaceAll("&", "&amp;").replaceAll('"', "&quot;") : "cid:receipt-product-fallback")
  }))
  for (const attachment of productAttachments) {
    if (attachment) attachments.push(attachment)
  }

  if ([...productImages.values()].includes("cid:receipt-product-fallback")) {
    attachments.push({
      content: await readFile(join(process.cwd(), "public", "no-image-fallback.png"), "base64"),
      filename: "no-image-fallback.png",
      content_type: "image/png",
      content_id: "receipt-product-fallback",
    })
  }

  const receiptHtml = html.replace(productImageTagPattern, imageTag =>
    imageTag.replace(imageSourcePattern, (_match, prefix: string, source: string, suffix: string) =>
      `${prefix}${productImages.get(source) ?? source}${suffix}`))

  return { html: receiptHtml, attachments }
}
