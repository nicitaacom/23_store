describe("support-chat", () => {
  it("[support.open] saves a ticket and keeps the support control on screen", () => {
    const ticketId = `e2e-ticket-${Date.now().toString(36)}`
    cy.task<{ id: string; email: string }>("account", "owner", { log: false }).then(owner => {
      cy.request("POST", "/api/tickets/open", {
        ticketId,
        ownerId: owner.id,
        ownerUsername: "e2eowner",
        ownerAvatarUrl: null,
        messageBody: "Local support check",
      }).then(response => {
        expect(response.status).to.equal(200)
        expect(response.body).to.deep.equal({ status: 200, realtimeDelivered: false })
      })
    })
    cy.task("readTicket", ticketId).should("include", { is_open: true })
    cy.visit("/en")
    cy.get('[data-cy="open-support"]').should("be.visible")
  })
})
