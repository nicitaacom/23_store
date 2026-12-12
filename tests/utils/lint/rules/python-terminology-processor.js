"use strict"

module.exports = {
  "python-terminology": {
    meta: { name: "local-rules/python-terminology" },
    preprocess(text) {
      const lines = text.split(/\r\n|[\n\r\u2028\u2029]/)
      return [{ filename: "0.js", text: lines.map(line => `// ${line.replaceAll("_", " ")}`).join("\n") }]
    },
    postprocess(messages) {
      return messages[0] ?? []
    },
  },
}
