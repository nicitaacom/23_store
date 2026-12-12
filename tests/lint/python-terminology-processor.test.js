"use strict"

const assert = require("node:assert/strict")
const path = require("node:path")
const test = require("node:test")
const { ESLint } = require("eslint")

test("warns about EXEMPT in an uppercase underscore identifier in the terminology hook", async () => {
  const eslint = new ESLint({ cwd: path.resolve(__dirname, "../..") })
  const [result] = await eslint.lintText("# terminology\nEXEMPT_PATHS = set()\n", {
    filePath: "tests/utils/lint/check-terminology.py",
  })

  assert.equal(result.errorCount, 0)
  assert.equal(result.warningCount, 1)
  assert.equal(result.messages[0].ruleId, "local-rules/no-banned-words")
  assert.equal(result.messages[0].line, 2)
  assert.match(result.messages[0].message, /EXEMPT/)
})
