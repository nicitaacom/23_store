type TAccount = { id: string; email: string; password: string }

Cypress.on("uncaught:exception", error => {
  if (error.message.includes("Hydration failed")) return false
})

Cypress.Commands.add("loginAs", (role: "admin" | "owner" | "support") => {
  cy.task<TAccount>("account", role, { log: false }).then(account => {
    cy.visit("/en?modal=AuthModal&variant=login")
    cy.get("#email").type(account.email)
    cy.get("#password").type(account.password, { log: false })
    cy.get('[data-cy="auth-submit"]').click()
    cy.get('[data-cy="user-menu"]', { timeout: 30000 }).should("exist")
  })
})

Cypress.Commands.add("signIn", (account: TAccount) => {
  cy.session(["local-account", account.id], () => {
    cy.visit("/en?modal=AuthModal&variant=login")
    cy.get("#email").type(account.email)
    cy.get("#password").type(account.password, { log: false })
    cy.get('[data-cy="auth-submit"]').click()
    cy.get('[data-cy="user-menu"]', { timeout: 30000 }).should("exist")
  })
})

declare global {
  namespace Cypress {
    interface Chainable {
      loginAs(role: "admin" | "owner" | "support"): Chainable<void>
      signIn(account: TAccount): Chainable<void>
    }
  }
}
