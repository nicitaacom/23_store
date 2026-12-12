import type { TStorageUploadDestination } from "../../../app/ts/storage"

const bucket = "23_product-images"
const productId = "prod_e2e_local"
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="

describe("storage", () => {
  it("[storage.expired] rejects an expired owner session before preparing an upload", () => {
    cy.task<string>("expiredOwnerToken", null, { log: false }).then(token => {
      cy.request({
        method: "POST",
        url: "/api/storage/prepare",
        body: { bucket, entityId: productId, filename: "expired.png", size: 67, contentType: "image/png" },
        headers: { authorization: `Bearer ${token}` },
        failOnStatusCode: false,
        log: false,
      }).then(response => {
        expect(response.status).to.equal(401)
        expect(response.body).to.deep.equal({ error: "Unauthorized" })
      })
    })
  })

  it("[storage.product] uploads bytes, reconciles repeated completion, and checks ownership", () => {
    const bytes = Uint8Array.from(atob(png), character => character.charCodeAt(0))
    const file = new File([bytes], "acceptance.png", { type: "image/png" })
    cy.loginAs("owner")
    cy.request<TStorageUploadDestination>("POST", "/api/storage/prepare", {
      bucket, entityId: productId, filename: "acceptance.png", size: file.size, contentType: file.type,
    }).then(({ status, body }) => {
      expect(status).to.equal(200)
      expect(body.uploadId).to.match(/^[a-f0-9-]{36}$/)
      expect(body.reference).to.include({ bucket, provider: "supabase" })
      expect(body.signedUrl).to.match(/^http:\/\/127\.0\.0\.1:55421\/storage\/v1\//)
      const reference = body.reference
      const object = { bucket, objectPath: reference.path }
      const complete = () => cy.request<{ publicUrl: string }>("POST", "/api/storage/complete", { uploadId: body.uploadId })
      cy.window({ log: false }).then(async browser => {
        const formData = new FormData()
        if (body.formField !== null) formData.append(body.formField, file)
        const payload = body.formField === null ? file : formData
        const response = await browser.fetch(body.signedUrl, { method: body.method, headers: body.headers, body: payload })
        expect(response.status).to.be.within(200, 299)
      })

      complete().then(first => {
        expect(first.status).to.equal(200)
        expect(first.body.publicUrl).to.match(/^http:\/\/127\.0\.0\.1:55421\/storage\/v1\//)
        complete().its("body").should("deep.equal", first.body)
      })
      cy.task("readStorage", object).should("deep.equal", {
        count: 1, size: file.size, sha256: "431ced6916a2a21a156e38701afe55bbd7f88969fbbfc56d7fe099d47f265460",
      })

      cy.clearCookies()
      cy.loginAs("support")
      cy.request({ method: "POST", url: "/api/storage/delete", body: { reference }, failOnStatusCode: false })
        .then(response => {
          expect(response.status).to.equal(403)
          expect(response.body.error).to.equal("Product owner required")
        })
      cy.task("readStorage", object).should("include", { count: 1 })

      cy.clearCookies()
      cy.loginAs("owner")
      cy.request("POST", "/api/storage/delete", { reference }).its("body").should("deep.equal", { success: true })
      cy.task("readStorage", object).should("deep.equal", { count: 0 })
    })
  })
})
