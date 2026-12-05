const requiredCases = [
  "success", "validation", "authorization", "rejection", "timeout", "malformed", "disconnection", "recovery",
]

export function assessOperationCoverage({ inventory, source, attempt, reviews = {}, outcomes = [], passedScenarios }) {
  const operations = [...(inventory?.operations ?? []), ...(inventory?.asyncExpressions ?? [])]
  const ids = new Set(operations.map(operation => operation.operationId))
  const validOutcomes = outcomes.filter(outcome => outcome.attempt === attempt
    && outcome.sourceFingerprint === source?.fingerprint && ids.has(outcome.operationId))
  const blockers = []
  const counts = { discovered: operations.length, reviewed: 0, verified: 0, unexpectedFailures: 0 }
  if (!inventory?.operations?.length || !inventory.asyncExpressions?.length || ids.size !== operations.length) {
    blockers.push("The operation inventory was empty, incomplete or contained duplicate identifiers")
  }
  if (Object.keys(reviews).some(id => !ids.has(id))) blockers.push("Reviewed operation identifiers are stale")
  const evidenceByOperation = Map.groupBy(validOutcomes, outcome => outcome.operationId)

  for (const operation of operations) {
    const review = Object.hasOwn(reviews, operation.operationId) ? reviews[operation.operationId] : null
    const evidence = evidenceByOperation.get(operation.operationId) ?? []
    const sourceHash = source?.files?.[operation.sourcePath]
    const currentReview = Boolean(sourceHash && review?.sourceHash === sourceHash
      && review.classification && review.rationale)

    const verifiedCase = (name, scenario) => evidence.some(outcome => outcome.scenario === scenario && passedScenarios.has(scenario) && outcome.case === name
      && outcome.assertionPassed === true && outcome.traceId && outcome.verificationReference
      && (name === "success" ? outcome.originalOutcome === "success"
        : name === "unreachable" ? outcome.originalOutcome === "unreachable"
          : name === "recovery" ? outcome.originalOutcome === "success" && outcome.faultConsumed === true
            : outcome.originalOutcome === "failure" && outcome.faultConsumed === true))

    for (const outcome of evidence) {
      if (outcome.originalOutcome === "failure" && (!currentReview || outcome.case === "success"
        || review.cases?.[outcome.case]?.scenario !== outcome.scenario
        || outcome.assertionPassed !== true || outcome.faultConsumed !== true)) counts.unexpectedFailures += 1
    }
    if (!currentReview) continue

    if (review.reachability === "unreachable") {
      const guard = review.guard
      if (!guard?.sourcePath || source.files[guard.sourcePath] !== guard.sourceHash || !guard.scenario) continue
      counts.reviewed += 1
      if (verifiedCase("unreachable", guard.scenario)) counts.verified += 1
    } else if (review.reachability === "reachable" && review.cases?.success?.scenario
      && requiredCases.every(name => review.cases?.[name]?.scenario || review.cases?.[name]?.inapplicableReason)) {
      counts.reviewed += 1
      if (requiredCases.every(name => {
        const testCase = review.cases[name]
        return testCase.scenario ? verifiedCase(name, testCase.scenario) : true
      })) counts.verified += 1
    }
  }

  if (counts.reviewed !== counts.discovered) blockers.push(`${counts.discovered - counts.reviewed} operations lack current reviews`)
  if (counts.verified !== counts.discovered) blockers.push(`${counts.discovered - counts.verified} operations lack complete execution evidence`)
  if (counts.unexpectedFailures) blockers.push(`${counts.unexpectedFailures} unexpected operation failures`)
  return { counts, blockers }
}
