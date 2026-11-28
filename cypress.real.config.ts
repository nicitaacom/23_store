import { readFileSync } from "node:fs"
import { createClient } from "@supabase/supabase-js"
import { defineConfig } from "cypress"

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error("Local group run requires the disposable Supabase URL and service role key")
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

function accounts() {
  const file = process.env.E2E_ACCOUNTS_FILE
  if (!file) throw new Error("Local group run requires E2E_ACCOUNTS_FILE")
  return JSON.parse(readFileSync(file, "utf8")) as Record<string, { id: string; email: string; password: string }>
}

export default defineConfig({
  video: false,
  screenshotOnRunFailure: true,
  retries: { openMode: 0, runMode: 0 },
  e2e: {
    baseUrl: "http://127.0.0.1:3023",
    specPattern: ["cypress/real/**/*.cy.ts", "cypress/e2e/responsiveness.cy.ts"],
    supportFile: "cypress/real-support/e2e.ts",
    defaultCommandTimeout: 20000,
    requestTimeout: 20000,
    responseTimeout: 40000,
    taskTimeout: 60000,
    setupNodeEvents(on) {
      on("task", {
        account(role: string) {
          const account = accounts()[role]
          if (!account) throw new Error(`No local account for ${role}`)
          return account
        },
        async readProduct(productId: string) {
          const { data, error } = await serviceClient().from("23_products").select("id, on_stock, owner_id").eq("id", productId).maybeSingle()
          if (error) throw new Error(error.message)
          return data
        },
        async readTicket(ticketId: string) {
          const { data, error } = await serviceClient().from("23_tickets").select("id, owner_id, is_open").eq("id", ticketId).maybeSingle()
          if (error) throw new Error(error.message)
          return data
        },
        async readCategory(name: string) {
          const { data, error } = await serviceClient().from("23_categories").select("id, name").eq("name", name).maybeSingle()
          if (error) throw new Error(error.message)
          return data
        },
        prepareFixtures() {
          const owner = accounts().owner
          return { owner, ownerProduct: { id: "prod_e2e_local" } }
        },
        async readPublicUser(email: string) {
          const { data, error } = await serviceClient().from("23_users").select("id, email, username").eq("email", email).maybeSingle()
          if (error) throw new Error(error.message)
          return data
        },
      })
    },
  },
})
