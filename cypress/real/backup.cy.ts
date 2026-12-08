describe("backup", () => {
  it("[backup.signed-out] rejects a database export without an admin session", () => {
    cy.request({ url: "/api/backup/rows", failOnStatusCode: false }).its("status").should("eq", 401)
  })

  it("[backup.rows] exports the local catalog and restores one category", () => {
    const name = `E2E category ${Date.now().toString(36)}`
    cy.loginAs("admin")
    cy.request("/api/backup/rows").then(response => {
      expect(response.status).to.equal(200)
      expect(response.body.tables["23_products"].some((row: { id: string }) => row.id === "prod_e2e_local")).to.equal(true)
    })
    const id = crypto.randomUUID()
    cy.request("POST", "/api/backup/rows", {
      table: "23_categories",
      rows: [{ id, name }],
    }).then(response => {
      expect(response.status).to.equal(200)
      expect(response.body).to.deep.equal({ rows: 1, skipped: 0 })
    })
    cy.task("readCategory", name).should("include", { id, name })
  })
})
