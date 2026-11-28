describe("products-crud", () => {
  it("[products.catalog] shows the run-owned product title", () => {
    cy.visit("/en")
    cy.get("body").should("include.text", "E2E local product")
  })

  it("[products.update] stores the owner stock change", () => {
    cy.loginAs("owner")
    cy.request("POST", "/api/products/update", { productId: "prod_e2e_local", onStock: 7 })
      .its("status").should("eq", 200)
    cy.task("readProduct", "prod_e2e_local").should("include", { on_stock: 7 })
  })

  it("[products.forbidden] rejects a stock change from another account", () => {
    cy.loginAs("admin")
    cy.request({
      method: "POST",
      url: "/api/products/update",
      body: { productId: "prod_e2e_local", onStock: 3 },
      failOnStatusCode: false,
    }).its("status").should("eq", 403)
  })
})
