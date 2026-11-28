"use strict"

const fs = require("fs")
const parser = require("@typescript-eslint/parser")

// One parsed AST per file path for this eslint process. ESLint hands a rule the AST of the file it
// is linting, but never of a NEIGHBORING file - so 6 rules read a neighbor off disk and parse it
// themselves, and the same neighbor gets parsed again by the next rule, and again for the next
// linted file that names it. Counted over app/widgets + app/modules: 220 of 1085 parses were
// repeats, 182 of them from no-pointless-component alone, with one file parsed 14 times.
//
// `loc: true` for every reader, even the ones that only asked for `range` - loc is extra data on
// the same nodes, never different nodes, so one held AST answers both shapes.
const astByFile = new Map()
const textByFile = new Map()

function readFileText(filePath) {
  if (textByFile.has(filePath)) return textByFile.get(filePath)

  let text
  try {
    text = fs.readFileSync(filePath, "utf8")
  } catch {
    text = null
  }
  textByFile.set(filePath, text)
  return text
}

// null when the file is unreadable OR fails to parse - the same fail-open answer every one of these
// rules already gave for both cases.
function getFileAst(filePath) {
  if (astByFile.has(filePath)) return astByFile.get(filePath)

  const text = readFileText(filePath)
  let ast = null
  if (text !== null) {
    try {
      ast = parser.parse(text, { sourceType: "module", ecmaFeatures: { jsx: true }, range: true, loc: true })
    } catch {
      ast = null
    }
  }
  astByFile.set(filePath, ast)
  return ast
}

module.exports = { getFileAst, readFileText }
