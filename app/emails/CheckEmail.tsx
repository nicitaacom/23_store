// do it in this way to reduce bundle size for better performance - https://github.com/resend/react-email/issues/1329#issuecomment-1980561233
// do it in this way to reduce bundle size for better performance - https://github.com/resend/react-email/issues/1329#issuecomment-1980561233
import { Fragment } from "react"
// do it in this way to reduce bundle size for better performance - https://github.com/resend/react-email/issues/1329#issuecomment-1980561233
import { Html } from "@react-email/html"
import { Head } from "@react-email/head"
import { Preview } from "@react-email/preview"
import { Body } from "@react-email/body"
import { Section } from "@react-email/section"
import { Img } from "@react-email/img"
import { Heading } from "@react-email/heading"
import { Text } from "@react-email/text"
import { Link } from "@react-email/link"
import { Tailwind } from "@react-email/tailwind"
import { twMerge } from "tailwind-merge"

import { TProductAfterDB } from "../ts/product/TProductAfterDB"
import { formatCurrency } from "../utils/currencyFormatter"
import { getProductVariantSelectionLabel } from "@/utils/variantOptions"
import { getVariantImageUrl } from "@/utils/cartProducts"
import { toProductLocale } from "@/utils/product"

interface CheckEmailProps {
  embedImages?: boolean
  products: TProductAfterDB[]
  locale: string
  deliveryDate: string
  previewText: string
  orderConfirmed: string
  willBeDelivered: string
  quantityText: string
  totalText: string
  trackYourOrder: string
  weKeepYouUpdated: string
  supportText: string
  allRightsReserved: string
  variantLabel: string
  needHelpText: string
}

const JOKI_STOREFRONT = "https://www.jokik.fi/"
const JOKI_BRAND_NAME = "Joki"
const RECEIPT_SURFACE = "#191919"

function getReceiptImageUrl(imageUrl: string) {
  try {
    const image = new URL(imageUrl, JOKI_STOREFRONT)
    if (image.protocol === "https:") return image.href
  } catch {}
  return new URL("no-image-fallback.png", JOKI_STOREFRONT).href
}

// http://localhost:6006/?path=/story/foundations-emails--order-confirmation
export function CheckEmail({
  embedImages = false,
  products,
  locale,
  deliveryDate,
  previewText,
  orderConfirmed,
  willBeDelivered,
  quantityText,
  totalText,
  trackYourOrder,
  weKeepYouUpdated,
  supportText,
  allRightsReserved,
  variantLabel,
  needHelpText,
}: CheckEmailProps) {
  const productLocale = toProductLocale(locale)
  const totalAmount = products.reduce((total, product) => total + product.price * product.quantity, 0)

  return (
    <Tailwind
      config={{
        theme: {
          extend: {
            colors: {
              brand: "#81e99b",
              subTitle: "#b5b5b5",
              "border-color": "#454545",
              title: "#f2f2f2",
            },
          },
        },
      }}>
      <Fragment>
        <Html>
          <Head />
          <Preview>{previewText}</Preview>

          <Body style={{ width: "100%", margin: "0 auto", padding: "24px 12px", fontFamily: "Arial, Helvetica, sans-serif", backgroundColor: "#202020", colorScheme: "dark" }}>
            {/* HEADER */}
            <Section
              style={{
                width: "100%",
                maxWidth: "600px",
                background: RECEIPT_SURFACE,
                borderRadius: "12px",
                padding: "32px 24px",
                marginBottom: "12px",
              }}>
              <Img
                style={{ display: "block", margin: "0 auto 16px" }}
                src={embedImages ? "cid:joki-logo" : new URL("joki-light.png", JOKI_STOREFRONT).href}
                alt={JOKI_BRAND_NAME}
                width="135"
                height="49"
              />
              <Heading style={{ lineHeight: "1.3", letterSpacing: "-0.02em" }} className="m-0 text-[26px] font-bold text-title text-center">
                {orderConfirmed}
              </Heading>
              <Text style={{ lineHeight: "1.5" }} className="m-0 mt-3 text-[16px] text-subTitle text-center">
                {willBeDelivered} <strong className="text-title">{deliveryDate}</strong>
              </Text>
            </Section>

            {/* PRODUCTS */}
            <Section
              style={{
                width: "100%",
                maxWidth: "600px",
                background: RECEIPT_SURFACE,
                borderRadius: "12px",
                padding: "24px",
                marginBottom: "12px",
              }}>
              {products?.map((product, index) => {
                const translation = product.translations[productLocale] ?? product.translations.fi

                return (
                  <Section
                    style={{ padding: 0 }}
                    className={twMerge(index !== products.length - 1 && "pb-6 mb-6 border-b border-border-color")}
                    key={product.cartKey}>
                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                      <tbody>
                        <tr>
                          <td style={{ width: "96px", verticalAlign: "top", paddingRight: "16px" }}>
                            <Img
                              style={{ objectFit: "cover", borderRadius: "8px", display: "block", maxWidth: "100%" }}
                              data-receipt-product-image={embedImages ? "" : undefined}
                              src={getReceiptImageUrl(getVariantImageUrl(product, product.selectedVariant))}
                              width="96"
                              height="96"
                              alt={product.selectedVariant?.label || translation.title}
                            />
                          </td>
                          <td style={{ verticalAlign: "top" }}>
                            <Text
                              style={{ lineHeight: "1.4", marginBottom: "8px", overflowWrap: "anywhere" }}
                              className="m-0 text-[16px] font-semibold text-title">
                              {translation.title}
                            </Text>
                            <Text style={{ lineHeight: "1.5", marginBottom: "12px" }} className="m-0 text-[14px] text-subTitle">
                              {quantityText}: {product.quantity}
                            </Text>
                            {product.selectedVariant?.label && (
                              <Text style={{ lineHeight: "1.5", marginBottom: "12px" }} className="m-0 text-[14px] text-subTitle">
                                {variantLabel}: {getProductVariantSelectionLabel(product.selectedVariant)}
                              </Text>
                            )}
                            <Text className="m-0 text-[16px] font-medium text-title">
                              {formatCurrency(product.price * product.quantity, productLocale)}
                            </Text>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </Section>
                )
              })}

              {/* TOTAL */}
              <Section style={{ borderTop: "1px solid #454545", paddingTop: "20px", marginTop: "20px" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <tbody>
                    <tr>
                      <td style={{ textAlign: "left" }}>
                        <Text className="m-0 text-[18px] font-bold text-title">{totalText}</Text>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <Text className="m-0 text-[22px] font-bold text-title">{formatCurrency(totalAmount, productLocale)}</Text>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </Section>
            </Section>

            {/* CTA SECTION */}
            <Section
              style={{
                width: "100%",
                maxWidth: "600px",
                background: RECEIPT_SURFACE,
                borderRadius: "12px",
                padding: "24px",
                marginBottom: "12px",
                textAlign: "center",
              }}>
              <Link
                style={{
                  display: "inline-block",
                  background: "#087239",
                  color: "#ffffff",
                  padding: "14px 32px",
                  borderRadius: "8px",
                  textDecoration: "none",
                  fontSize: "16px",
                  fontWeight: "600",
                  marginBottom: "16px",
                }}
                href={new URL(`${productLocale}/track-order`, JOKI_STOREFRONT).href}>
                {trackYourOrder}
              </Link>
              <Text style={{ lineHeight: "1.5" }} className="m-0 text-[14px] text-subTitle">
                {weKeepYouUpdated}
              </Text>
            </Section>

            {/* FOOTER */}
            <Section style={{ width: "100%", maxWidth: "600px", textAlign: "center", paddingTop: "24px" }}>
              <Text className="m-0 text-[14px] text-subTitle mb-3">{needHelpText}</Text>
              <table style={{ width: "100%", textAlign: "center" }}>
                <tbody>
                  <tr>
                    <td>
                      <Link
                        style={{ textDecoration: "none", fontWeight: "500" }}
                        className="text-[14px] text-brand mx-3"
                        href={new URL(`${productLocale}/support`, JOKI_STOREFRONT).href}>
                        {supportText}
                      </Link>
                    </td>
                  </tr>
                </tbody>
              </table>
              <Text style={{ lineHeight: "1.5" }} className="m-0 mt-6 text-[12px] text-subTitle">
                {/* "Joki" is the brand name, not translated */}©{" "}
                {new Date().getFullYear()} {"Joki."} {allRightsReserved}
              </Text>
            </Section>
          </Body>
        </Html>
      </Fragment>
    </Tailwind>
  )
}

export default CheckEmail
