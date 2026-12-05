import assert from "node:assert/strict"
import test from "node:test"

import { assessOperationCoverage } from "../../scripts/e2e/acceptance-coverage.mjs"

const route = { operationId: "route-example", sourcePath: "route.ts" }
const callback = { operationId: "async-example", sourcePath: "route.ts" }
const source = { fingerprint: "current", files: { "route.ts": "file-hash" } }
const review = { classification: "route", rationale: "invoked by checkout", sourceHash: "file-hash" }
const config = {
  source, attempt: "attempt-1", inventory: { operations: [route], asyncExpressions: [callback] },
  passedScenarios: new Set(["success", "guard"]),
}
const success = {
  operationId: route.operationId, attempt: "attempt-1", sourceFingerprint: "current",
  scenario: "success", case: "success", traceId: "req-2", verificationReference: "record-1",
  assertionPassed: true, originalOutcome: "success",
}

test("a green feature result with stale source or reviews cannot satisfy the gate", () => {
  const coverage = assessOperationCoverage({
    ...config,
    reviews: { "route-example": { ...review, sourceHash: "old" } },
    outcomes: [{ ...success, sourceFingerprint: "old" }],
  })
  assert.equal(coverage.counts.reviewed, 0)
  assert.equal(coverage.counts.verified, 0)
  assert.equal(coverage.blockers.length, 2)
})

test("a successful retry does not remove an unexpected original failure", () => {
  const coverage = assessOperationCoverage({
    ...config,
    outcomes: [
      { ...success, traceId: "req-1", originalOutcome: "failure" },
      success,
      { ...success, attempt: "previous", originalOutcome: "failure" },
    ],
  })
  assert.equal(coverage.counts.unexpectedFailures, 1)
})

test("an unreachable operation requires a current guard that ran", () => {
  const reviews = {
    "async-example": { ...review, reachability: "unreachable", guard: {
      sourcePath: "route.ts", sourceHash: "file-hash", scenario: "guard",
    } },
  }
  const outcome = {
    ...success, operationId: "async-example", case: "unreachable", originalOutcome: "unreachable",
    scenario: "guard",
  }
  assert.equal(assessOperationCoverage({ ...config, reviews }).counts.verified, 0)
  assert.equal(assessOperationCoverage({ ...config, reviews, outcomes: [outcome] }).counts.verified, 1)
})
