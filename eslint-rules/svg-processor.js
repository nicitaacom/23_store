"use strict"

// Keep SVG source as line comments so ESLint can run a rule on the original text without an XML
// parser. Prefixing each line preserves the SVG's line numbers in reported messages.
module.exports = {
  svg: {
    meta: { name: "local-rules/svg" },
    supportsAutofix: false,
    preprocess(text) {
      return [{ text: text.split(/\r?\n/).map(line => `// ${line}`).join("\n"), filename: "0.js" }]
    },
    postprocess(messages) {
      return messages[0] ?? []
    },
  },
}
