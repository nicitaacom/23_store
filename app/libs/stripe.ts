import Stripe from "stripe"

const localStripe = process.env.NEXT_PUBLIC_E2E === "true"

export const stripe = new Stripe(process.env.NEXT_STRIPE_SECRET_KEY ?? "", {
  apiVersion: "2023-10-16",
  appInfo: {
    name: "Joki",
    version: "0.1.0",
  },
  ...(localStripe ? { host: "127.0.0.1", port: Number(process.env.E2E_STRIPE_PORT || 54329), protocol: "http" as const } : {}),
})
