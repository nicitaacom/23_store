"use strict"

// Only flag trivially constant primitive values. More complex calculations and component
// memoization need profiling and context, so this rule deliberately leaves them alone.
function isPrimitiveConstant(node) {
  if (!node) return false
  if (node.type === "Literal") return node.value === null || ["string", "number", "boolean"].includes(typeof node.value)
  if (node.type === "TemplateLiteral") return node.expressions.length === 0
  return node.type === "UnaryExpression" && ["+", "-", "!", "~", "void"].includes(node.operator) && isPrimitiveConstant(node.argument)
}

module.exports = {
  "no-pointless-memo": {
    meta: {
      type: "suggestion",
      docs: { description: "report useMemo calls that return a constant primitive" },
      schema: [],
      messages: { constant: "This useMemo returns a constant primitive; use the value directly." },
    },
    create(context) {
      return {
        CallExpression(node) {
          const callee = node.callee
          const isUseMemo = (callee.type === "Identifier" && callee.name === "useMemo") ||
            (callee.type === "MemberExpression" && !callee.computed && callee.object.type === "Identifier" && callee.object.name === "React" && callee.property.name === "useMemo")
          if (!isUseMemo || node.arguments.length !== 2) return
          const [callback, deps] = node.arguments
          if (!callback || !["ArrowFunctionExpression", "FunctionExpression"].includes(callback.type) || callback.async || callback.generator || callback.params.length) return
          if (deps.type !== "ArrayExpression" || deps.elements.length !== 0) return
          const body = callback.body
          const value = body.type === "BlockStatement" && body.body.length === 1 && body.body[0].type === "ReturnStatement" ? body.body[0].argument : body
          if (isPrimitiveConstant(value)) context.report({ node, messageId: "constant" })
        },
      }
    },
  },
}
