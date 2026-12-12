describe("payments", () => {
  it("[payments.checkout] reaches the cancellation screen through the controlled checkout", () => {
    cy.visit("/en/products/prod_e2e_local")
    cy.get('[data-cy="add-to-cart-prod_e2e_local-local-variant"]').should("be.enabled").click()
    cy.get('[data-cy="cart-quantity"]').should("contain", "1")
    cy.get('[data-cy="open-cart"]').filter(":visible").should("have.length", 1).click()
    cy.location("search").should("include", "modal=CartModal")
    cy.get('[data-cy="other-ways-to-pay"]').click()
    cy.intercept("POST", "/api/create-checkout-session").as("checkout")
    cy.get('[data-cy="pay-with-stripe"]').should("be.enabled").click()
    cy.wait("@checkout").then(({ request, response }) => {
      expect(request.body.products).to.deep.equal([{
        productId: "prod_e2e_local", variantId: "local-variant", designId: null, quantity: 1,
      }])
      expect(response?.statusCode).to.equal(200)
      expect(response?.headers["x-stripe-request-id"]).to.match(/^req_/)
      expect(response?.body.url).to.include("session_id=cs_test_e2e_local")
      cy.task<Array<{ path: string }>>("providerJournal").then(journal => {
        expect(journal.filter(event => event.path === "/v1/checkout/sessions")).to.deep.equal([{
          path: "/v1/checkout/sessions", result: "success", requestId: response?.headers["x-stripe-request-id"],
          sessionId: "cs_test_e2e_local", quantity: "1", unitAmount: "1250",
        }])
      })
    })
    cy.contains("Your payment canceled").should("be.visible")
    cy.reload()
    cy.contains("Your payment canceled").should("be.visible")
    cy.get('[data-cy="cart-quantity"]').should("contain", "1")
    cy.screenshot("controlled-checkout-canceled", { capture: "viewport" })
  })
})
