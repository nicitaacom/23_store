type TProviderAttempt = { requestId: string; result: string }

describe("all-ai-req", () => {
  let priorAttempts: number

  beforeEach(() => {
    cy.task<TProviderAttempt[]>("providerJournal").then(journal => {
      priorAttempts = journal.length
    })
  })

  function verifyAttempts(results: string[], requestIds?: string[]) {
    cy.task<TProviderAttempt[]>("providerJournal").then(journal => {
      const current = journal.slice(priorAttempts)
      expect(current.map(attempt => attempt.result)).to.deep.equal(results)
      if (requestIds) expect(current.map(attempt => attempt.requestId)).to.deep.equal(requestIds)
    })
  }

  it("[ai.empty] rejects an empty prompt before a provider call", () => {
    cy.request({
      method: "POST",
      url: "/api/ai",
      body: { prompt: "   " },
      failOnStatusCode: false,
    }).then(response => {
      expect(response.status).to.equal(400)
      expect(response.body.message).to.contain("Enter a question")
      verifyAttempts([])
    })
  })

  it("[ai.reply] returns a complete answer from the controlled provider", () => {
    cy.request("POST", "/api/ai", { prompt: "Which mug is blue?" }).then(response => {
      expect(response.status).to.equal(200)
      expect(response.body.aiMessage).to.contain("Local store assistant reply")
      expect(response.headers["x-openai-attempt-count"]).to.equal("1")
      verifyAttempts(["success"], [String(response.headers["x-openai-request-id"])])
    })
  })

  it("[ai.rate-limit.recovered] retains both provider attempts", () => {
    cy.request("POST", "/api/ai", { prompt: "Recover after the limit" }).then(response => {
      expect(response.body.aiMessage).to.contain("Local store assistant reply")
      expect(response.headers["x-openai-attempt-count"]).to.equal("2")
      verifyAttempts(["rate-limit", "success"], JSON.parse(String(response.headers["x-openai-request-ids"])))
    })
  })

  it("[ai.rate-limit.failed] reports a second rate-limit rejection", () => {
    cy.request({
      method: "POST", url: "/api/ai", body: { prompt: "Still rate limited" }, failOnStatusCode: false,
    }).then(response => {
      expect(response.status).to.equal(429)
      expect(response.body.code).to.equal("OPENAI_RATE_LIMITED")
      expect(response.body.message).to.include("still limiting requests")
      expect(response.headers["x-openai-attempt-count"]).to.equal("2")
      verifyAttempts(["rate-limit", "rate-limit"], JSON.parse(String(response.headers["x-openai-request-ids"])))
    })
  })

  it("[ai.disconnect] reports a lost response after one submission", () => {
    cy.request({
      method: "POST", url: "/api/ai", body: { prompt: "Disconnect after submission" }, failOnStatusCode: false,
    }).then(response => {
      expect(response.status).to.equal(502)
      expect(response.body.code).to.equal("OPENAI_UNAVAILABLE")
      expect(response.headers["x-openai-attempt-count"]).to.equal("1")
      verifyAttempts(["disconnect"])
    })
  })

  it("[ai.malformed] rejects HTTP 200 without a response identifier", () => {
    cy.request({
      method: "POST", url: "/api/ai", body: { prompt: "Missing response identifier" }, failOnStatusCode: false,
    }).then(response => {
      expect(response.status).to.equal(502)
      expect(response.body.code).to.equal("OPENAI_INVALID_OUTPUT")
      expect(response.body.message).to.include("did not return a usable result")
      expect(response.headers["x-openai-attempt-count"]).to.equal("1")
      verifyAttempts(["malformed"], [String(response.headers["x-openai-request-id"])])
    })
  })
})
