type TAccount = { id: string; email: string; password: string }

type TBrowserRequest = { method: string; path: string; startedAt: number; status: number | null; durationMs?: number }

const requests: TBrowserRequest[] = []
beforeEach(() => {
  requests.length = 0
  cy.intercept({ url: `${Cypress.config("baseUrl")}/api/**`, middleware: true }, request => {
    const trace: TBrowserRequest = {
      method: request.method, path: new URL(request.url).pathname, startedAt: Date.now(), status: null,
    }
    requests.push(trace)
    request.on("after:response", response => {
      trace.status = response.statusCode
      trace.durationMs = Date.now() - trace.startedAt
    })
  })
})

function pendingBrowserRequests() {
  return requests.filter(request => request.status === null)
}

Cypress.Commands.add("waitForBrowserRequests", () => {
  cy.wrap(null, { log: false }).should(() => {
    expect(pendingBrowserRequests().map(request => request.path), "pending website requests").to.deep.equal([])
  })
})

afterEach(function () {
  const scenario = this.currentTest?.fullTitle()
  cy.then(async () => {
    const deadline = Date.now() + 5000
    while (pendingBrowserRequests().length && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    return { scenario, requests }
  }).then(evidence => cy.task("recordBrowserRequests", evidence, { log: false }))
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

Cypress.Commands.add("signIn", account => {
  const password = account.password
  if (!password) throw new Error("Local login requires the disposable account password")
  cy.session(["local-account", account.id], () => {
    cy.visit("/en?modal=AuthModal&variant=login")
    cy.get("#email").type(account.email)
    cy.get("#password").type(password, { log: false })
    cy.get('[data-cy="auth-submit"]').click()
    cy.get('[data-cy="user-menu"]', { timeout: 30000 }).should("exist")
  })
})

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Cypress command declarations use namespace merging.
  namespace Cypress {
    interface Chainable {
      loginAs(role: "admin" | "owner" | "support"): Chainable<void>
      waitForBrowserRequests(): Chainable<void>
    }
  }
}

export {}
