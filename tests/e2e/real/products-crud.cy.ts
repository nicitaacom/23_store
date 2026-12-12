describe("products-crud", () => {
  it("[products.catalog] shows the run-owned product title", () => {
    cy.visit("/en")
    cy.get("body").should("include.text", "E2E local product")
  })

  it("[products.update] stores the owner stock change", () => {
    cy.loginAs("owner")
    cy.visit("/en/products/prod_e2e_local/manage")
    cy.intercept("POST", "/api/products/update").as("updateProduct")
    cy.get('input[aria-label$="Variant stock"]').should("have.value", "4").clear().type("7")
    cy.get('[data-cy="manage-save"]').should("be.enabled").click()
    cy.wait("@updateProduct").then(({ response }) => {
      expect(response?.statusCode).to.equal(200)
      expect(response?.body.product).to.include({ id: "prod_e2e_local", on_stock: 7 })
    })
    cy.contains("Changes saved").should("be.visible")
    cy.task("readProduct", "prod_e2e_local").should("include", { on_stock: 7 })
    cy.waitForBrowserRequests()
    cy.visit("/en/products/prod_e2e_local")
    cy.waitForBrowserRequests()
    cy.reload()
    cy.contains("7 units available").should("be.visible")
    cy.screenshot("product-stock-after-reload", { capture: "viewport" })
  })

  it("[products.forbidden] rejects a stock change from another account", () => {
    cy.task<{ on_stock: number }>("readProduct", "prod_e2e_local").then(before => {
      cy.loginAs("support")
      cy.request({
        method: "POST",
        url: "/api/products/update",
        body: { productId: "prod_e2e_local", onStock: 3 },
        failOnStatusCode: false,
      }).then(response => {
        expect(response.status).to.equal(403)
        expect(response.body.error).to.equal("Forbidden")
      })
      cy.task("readProduct", "prod_e2e_local").should("deep.equal", before)
    })
  })
})
