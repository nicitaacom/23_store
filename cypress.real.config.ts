import { appendFileSync, readFileSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { createHash, createHmac } from "node:crypto"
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

const artifactDirectory = process.env.E2E_ARTIFACT_DIR

export default defineConfig({
  video: true,
  videosFolder: artifactDirectory && path.join(artifactDirectory, "videos"),
  screenshotsFolder: artifactDirectory && path.join(artifactDirectory, "screenshots"),
  reporter: "junit",
  reporterOptions: artifactDirectory ? { mochaFile: path.join(artifactDirectory, "junit-[hash].xml") } : undefined,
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
      if (!artifactDirectory) throw new Error("Local group run requires E2E_ARTIFACT_DIR")
      const outputDirectory = artifactDirectory
      const specs: Array<{ path: string; video: string | null; tests: Array<{ title: string[]; state: string }> }> = []
      on("after:spec", (spec, results) => {
        if (!results) return
        const video = results.video && statSync(results.video, { throwIfNoEntry: false })?.size
          ? path.relative(artifactDirectory, results.video)
          : null
        specs.push({
          path: spec.relative,
          video,
          tests: results.tests.map(test => ({ title: test.title, state: test.state })),
        })
        writeFileSync(path.join(artifactDirectory, "browser-results.json"), JSON.stringify({ specs }, null, 2))
      })
      function recordReadback(table: string, key: string, data: unknown) {
        appendFileSync(path.join(outputDirectory, "independent-state.jsonl"), JSON.stringify({ table, key, data }) + "\n")
        return data
      }
      on("task", {
        recordBrowserRequests(evidence: unknown) {
          appendFileSync(path.join(outputDirectory, "browser-requests.jsonl"), JSON.stringify(evidence) + "\n")
          return null
        },
        async expiredOwnerToken() {
          const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL
          const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
          const signingKey = process.env.E2E_LOCAL_JWT_SECRET
          if (!endpoint || !publishableKey || !signingKey) throw new Error("Missing disposable Auth settings")
          const auth = createClient(endpoint, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } }).auth
          const { data: login, error: loginError } = await auth.signInWithPassword(accounts().owner)
          if (loginError || !login.session) throw new Error("Disposable owner could not authenticate")
          const [header, tokenClaims] = login.session.access_token.split(".")
          const claims = JSON.parse(Buffer.from(tokenClaims, "base64url").toString())
          const now = Math.floor(Date.now() / 1000)
          const encoded = Buffer.from(JSON.stringify({ ...claims, iat: now - 7200, exp: now - 3600 })).toString("base64url")
          const signature = createHmac("sha256", signingKey).update(`${header}.${encoded}`).digest("base64url")
          const expired = `${header}.${encoded}.${signature}`
          const { error } = await auth.getUser(expired)
          if (!error || !/expir/i.test(error.message)) throw new Error("GoTrue did not reject the expired session for expiration")
          return expired
        },
        async readStorage({ bucket, objectPath }: { bucket: string; objectPath: string }) {
          const storage = serviceClient().storage.from(bucket)
          const separator = objectPath.lastIndexOf("/")
          const name = objectPath.slice(separator + 1)
          const { data: objects, error: listError } = await storage.list(objectPath.slice(0, separator), { search: name })
          if (listError) throw new Error(listError.message)
          const count = objects.filter(object => object.name === name).length
          if (!count) return recordReadback(bucket, objectPath, { count: 0 })
          const { data, error } = await storage.download(objectPath)
          if (error || !data) throw new Error(error?.message ?? "Storage bytes were missing")
          const sha256 = createHash("sha256").update(Buffer.from(await data.arrayBuffer())).digest("hex")
          return recordReadback(bucket, objectPath, { count, size: data.size, sha256 })
        },
        async providerJournal() {
          const port = Number(process.env.E2E_PROVIDER_PORT)
          if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Missing local provider port")
          const response = await fetch(`http://127.0.0.1:${port}/journal`)
          if (!response.ok) throw new Error("Controlled provider journal could not be read")
          return response.json()
        },
        account(role: string) {
          const account = accounts()[role]
          if (!account) throw new Error(`No local account for ${role}`)
          return account
        },
        async readProduct(productId: string) {
          const { data, error } = await serviceClient().from("23_products").select("id, on_stock, owner_id").eq("id", productId).maybeSingle()
          if (error) throw new Error(error.message)
          return recordReadback("23_products", productId, data)
        },
        async readTicket(ticketId: string) {
          const { data, error } = await serviceClient().from("23_tickets").select("id, owner_id, is_open").eq("id", ticketId).maybeSingle()
          if (error) throw new Error(error.message)
          return recordReadback("23_tickets", ticketId, data)
        },
        async readCategory(name: string) {
          const { data, error } = await serviceClient().from("23_categories").select("id, name").eq("name", name).maybeSingle()
          if (error) throw new Error(error.message)
          return recordReadback("23_categories", name, data)
        },
        prepareFixtures() {
          const owner = accounts().owner
          return { owner, ownerProduct: { id: "prod_e2e_local" } }
        },
        async readPublicUser(email: string) {
          const { data, error } = await serviceClient().from("23_users").select("id, email, username").eq("email", email).maybeSingle()
          if (error) throw new Error(error.message)
          return recordReadback("23_users", email, data)
        },
      })
    },
  },
})
