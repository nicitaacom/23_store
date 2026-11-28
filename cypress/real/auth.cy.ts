describe("auth", () => {
  it("[auth.login] signs in through the auth modal and shows the account menu", () => {
    cy.loginAs("owner")
    cy.visit("/en")
    cy.get('[data-cy="user-menu"]').should("exist")
  })

  it("[auth.register] creates a public user from the register form", () => {
    const suffix = Date.now().toString(36)
    const email = `e2e-reg-${suffix}@example.test`
    cy.visit("/en?modal=AuthModal&variant=register")
    cy.get("#email").type(email)
    cy.get("#password").type("E2eStore9", { log: false })
    cy.get("#username").type(`e2ereg${suffix.slice(0, 6)}`)
    cy.get('[data-cy="auth-submit"]').click()
    cy.get('[data-cy="auth-response"]', { timeout: 30000 }).should("exist")
    cy.task("readPublicUser", email).should("include", { email })
  })

  it("[auth.anonymous.denied] rejects a signed-out product update", () => {
    cy.request({
      method: "POST",
      url: "/api/products/update",
      body: { productId: "prod_e2e_local", onStock: 1 },
      failOnStatusCode: false,
    }).its("status").should("eq", 401)
  })
})
