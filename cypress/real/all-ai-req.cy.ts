describe("all-ai-req", () => {
  it("[ai.empty] rejects an empty prompt before a provider call", () => {
    cy.request({
      method: "POST",
      url: "/api/ai",
      body: { prompt: "   " },
      failOnStatusCode: false,
    }).then(response => {
      expect(response.status).to.equal(400)
      expect(response.body.message).to.contain("Enter a question")
    })
  })

  it("[ai.reply] shows the assistant reply from the real request path", () => {
    cy.request("POST", "/api/ai", { prompt: "Which mug is blue?" }).then(response => {
      expect(response.status).to.equal(200)
      expect(response.body.aiMessage).to.contain("Local store assistant reply")
    })
  })
})
