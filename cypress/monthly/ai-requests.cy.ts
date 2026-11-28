import type { Interception } from "cypress/types/net-stubbing"

import { postJsonInBrowser, recordVerifiedRoute } from "./support"

describe("monthly real-service AI request rejection", function () {
  this.timeout(120000)

  beforeEach(() => cy.visit("/en/"))

  it("rejects an empty assistant question before a provider call", () => {
    cy.intercept("POST", "/api/ai").as("rejectEmptyAiQuestion")
    postJsonInBrowser("/api/ai", JSON.stringify({ prompt: "   " }))
    cy.wait<Interception>("@rejectEmptyAiQuestion", { timeout: 30000 }).then(interception => {
      expect(interception.response?.statusCode, "empty AI question").to.equal(400)
      expect(interception.response?.body).to.deep.equal({
        message: "Enter a question before sending it to the AI assistant.",
      })
      expect(interception.response?.headers).not.to.have.property("x-openai-request-ids")
      return recordVerifiedRoute({
        method: "POST",
        route: "/api/ai",
        scenarioId: "ai-tools",
        requestId: String(interception.id),
        resourceId: "empty-ai-question",
        verificationReference: "ai-input:empty-question:http-400:no-provider-request-id",
        details: { validationCase: "empty-question" },
      })
    })
  })

  it("rejects an unreadable assistant question before a provider call", () => {
    cy.intercept("POST", "/api/ai").as("rejectUnreadableAiQuestion")
    postJsonInBrowser("/api/ai", "{")
    cy.wait<Interception>("@rejectUnreadableAiQuestion", { timeout: 30000 }).then(interception => {
      expect(interception.response?.statusCode, "unreadable AI question").to.equal(400)
      expect(interception.response?.body).to.deep.equal({
        message: "The AI request could not be read. Enter a question and submit it again.",
      })
      expect(interception.response?.headers).not.to.have.property("x-openai-request-ids")
      return recordVerifiedRoute({
        method: "POST",
        route: "/api/ai",
        scenarioId: "ai-tools",
        requestId: String(interception.id),
        resourceId: "unreadable-ai-question",
        verificationReference: "ai-input:unreadable-question:http-400:no-provider-request-id",
        details: { validationCase: "unreadable-question" },
      })
    })
  })

  it("rejects an empty sales message before a provider call", () => {
    cy.intercept("POST", "/api/ai/sales-assistant").as("rejectEmptySalesMessage")
    postJsonInBrowser("/api/ai/sales-assistant", JSON.stringify({ promptValue: "" }))
    cy.wait<Interception>("@rejectEmptySalesMessage", { timeout: 30000 }).then(interception => {
      expect(interception.response?.statusCode, "empty sales message").to.equal(400)
      expect(interception.response?.body).to.deep.equal({
        error: "Enter a message before contacting the sales assistant.",
      })
      expect(interception.response?.headers).not.to.have.property("x-openai-request-ids")
      return recordVerifiedRoute({
        method: "POST",
        route: "/api/ai/sales-assistant",
        scenarioId: "ai-chat-memory",
        requestId: String(interception.id),
        resourceId: "empty-sales-message",
        verificationReference: "sales-input:empty-message:http-400:no-provider-request-id",
        details: { validationCase: "empty-sales-message" },
      })
    })
  })
})
