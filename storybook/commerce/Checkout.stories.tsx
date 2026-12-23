import { useLayoutEffect } from "react"
import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"

import { fixtureCart } from "../fixtures"
import useCartStore from "@/store/user/cartStore"
import { useDoYouWantRecieveCheckModal } from "@/store/ui/useDoYouWantRecieveCheckModal"
import { CartModal } from "@/components/ui/Modals/CartModal/CartModal"
import { DoYouWantReceiveCheckModal } from "@/components/ui/Modals/DoYouWantReceiveCheckModal"
import { PayWithKlarnaButton } from "@/components/ui/Modals/CartModal/PaymentButtons/components/PayWithClarnaButton"
import { PayWithMetamaskButton } from "@/components/ui/Modals/CartModal/PaymentButtons/components/PayWithMetamaskButton"
import { PayWithPaypalButton } from "@/components/ui/Modals/CartModal/PaymentButtons/components/PayWithPaypalButton"
import { PayWithSolanaButton } from "@/components/ui/Modals/CartModal/PaymentButtons/components/PayWithSolanaButton"
import { PayWithStripeButton } from "@/components/ui/Modals/CartModal/PaymentButtons/components/PayWithStripeButton"
import { PaymentButtons } from "@/components/ui/Modals/CartModal/PaymentButtons/PaymentButtons"
import ToastProvider from "@/providers/ToastProvider"

function CartModalExample({ isEmpty = false }: { isEmpty?: boolean }) {
  useLayoutEffect(() => {
    useCartStore.setState({ products: isEmpty ? {} : fixtureCart })
  }, [isEmpty])

  return <CartModal />
}

function CheckRequestExample() {
  useLayoutEffect(() => {
    useDoYouWantRecieveCheckModal.getState().openModal("customer@example.com")
  }, [])

  return <DoYouWantReceiveCheckModal />
}

const meta = {
  title: "Commerce/Checkout",
  parameters: {
    layout: "fullscreen",
    nextjs: { navigation: { pathname: "/en", query: { modal: "CartModal" } } },
    // Report mode - the checkout surfaces ship with the dark palette and axe flags the light-theme
    // contrast of subTitle text inside them.
    a11y: { test: "todo" },
  },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Cart: Story = {
  render: () => <CartModalExample />,
}

export const EmptyCartModal: Story = {
  render: () => <CartModalExample isEmpty />,
}

function DeletedCartProductExample() {
  useLayoutEffect(() => {
    useCartStore.setState({ products: { "deleted-product": { id: "deleted-product", quantity: 1, variantId: null } } })
  }, [])

  return (
    <>
      <CartModal />
      <ToastProvider />
    </>
  )
}

export const DeletedCartProduct: Story = {
  render: () => <DeletedCartProductExample />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const warning = await canvas.findByText("Items removed from your cart")

    await expect(warning.closest("[data-toast-variant]")).toHaveAttribute("data-toast-variant", "warning")
    await waitFor(() => expect(canvas.getByText("Some items are no longer available and were removed from your cart.")).toBeVisible())
    await expect(useCartStore.getState().products).toEqual({})
    await expect(useCartStore.getState().hasRemovedProductsWarning).toBe(false)
  },
}

// Regression cover for "the X in the cart modal does nothing": the close has to hide the modal on
// its own, without waiting for the router to report the stripped ?modal= param.
export const CartClosesOnX: Story = {
  render: () => <CartModalExample />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvas.getByRole("heading", { name: "Your Cart" })).toBeVisible())

    await userEvent.click(canvas.getByRole("button", { name: "Close modal" }))

    await waitFor(() => expect(canvas.queryByRole("heading", { name: "Your Cart" })).not.toBeInTheDocument(), { timeout: 3000 })
  },
}

export const AllPaymentMethods: Story = {
  render: () => (
    <div className="grid max-w-md gap-2 p-3">
      <PaymentButtons />
    </div>
  ),
}

export const PaymentMethodsOneByOne: Story = {
  render: () => (
    <div className="grid max-w-md gap-2 p-3">
      <PayWithStripeButton />
      <PayWithPaypalButton />
      <PayWithKlarnaButton />
      <PayWithMetamaskButton />
      <PayWithSolanaButton />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvas.getAllByRole("button").length).toBeGreaterThanOrEqual(4))
  },
}

export const MetamaskChainSelectorClosesOnOutsideClick: Story = {
  render: () => (
    <div className="grid max-w-md gap-2 p-3">
      <PayWithMetamaskButton />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const trigger = await waitFor(() => canvas.getByTitle("Select network"))
    await userEvent.click(trigger)
    await waitFor(() => expect(canvas.getByText("BNB Chain")).toBeVisible())

    await userEvent.click(canvasElement.ownerDocument.body)
    await waitFor(() => expect(canvas.queryByText("BNB Chain")).not.toBeInTheDocument())
  },
}

export const CheckRequest: Story = {
  render: () => <CheckRequestExample />,
}
