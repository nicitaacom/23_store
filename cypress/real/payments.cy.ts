describe("payments", () => {
  it("[payments.checkout] opens a test checkout address and the canceled payment screen", () => {
    cy.request("POST", "/api/create-checkout-session", {
      products: [{ productId: "prod_e2e_local", quantity: 1 }],
    }).then(response => {
      expect(response.status).to.equal(200)
      expect(response.body.url).to.contain("status=canceled")
      expect(response.body.url).to.contain("cs_test_e2e_local")
    })

    const cart = JSON.stringify({
      state: { products: { prod_e2e_local: { id: "prod_e2e_local", quantity: 1, variantId: null } } },
      version: 0,
    })
    cy.visit("/en")
    cy.window().then(browserWindow => {
      browserWindow.localStorage.setItem("cart", cart)
    })
    cy.visit("/en/payment?status=canceled")
    cy.contains("Your payment canceled").should("be.visible")
  })
})
