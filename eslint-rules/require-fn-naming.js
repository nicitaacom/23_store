"use strict"

// His own rule, 13.09.2026: "function names like attachmentKey is not allowed because it would be
// const so should be getAttachmentKey". A name with no verb reads as a value someone could assign
// once and reuse (`const attachmentKey = "..."`) - calling it as a function every time
// (`attachmentKey(file)`) hides that a computation runs on every call. RedisKey.ts's own
// getXxxKey/setXxxKey/updXxxKey/delXxxKey convention (100% consistent there, confirmed
// 13.09.2026) already proves this - every key-builder function in that file is CRUD-verb-prefixed.
//
// Scoped to names ending in "Key" only, for now - the one shape confirmed both by a violation
// that exists today (app/functions/attachmentKey.ts) and an already-consistent convention to hold
// it to (RedisKey.ts). A universal "every function needs a verb prefix" rule would need
// calibrating against far more of the codebase before it's safe to ship - this is the small,
// evidenced slice of it.
//
// The verb list below is NOT just get/set/upd/del - a repo-wide scan on 13.09.2026 turned up
// legitimate *Key functions using validate/handle/trigger/generate/resolve/decrypt/encrypt/
// check/read/request/is/split, all real verbs this codebase already uses elsewhere (checkEnvs.ts
// alone has 8: checkSupabaseAnonKey, checkStripeSecretKey, etc). Any of these is a real ACTION
// verb - the ban is only on a BARE NOUN with no verb at all (attachmentKey, threadKey, cellKey).
//
// 👎 Bad:
//   export function attachmentKey(file: File): string { ... }
// 👍 Good:
//   export function getAttachmentKey(file: File): string { ... }
const KEY_SUFFIX_NAME = /Key$/
const VERB_PREFIX =
  /^(?:get|set|upd|del|select|insert|update|delete|validate|handle|trigger|generate|resolve|decrypt|encrypt|check|read|request|is|has|extract|build|create|make|parse|format|verify|split|merge|apply|convert|normalize|fetch|toggle|count|find|should|can|ensure|sort|clone|copy|move|rename|replace|walk|bind|dispatch|schedule)[A-Z]/

function isHookName(name) {
  return /^use[A-Z]/.test(name)
}

function checkName(context, nameNode) {
  const name = nameNode.name
  if (!KEY_SUFFIX_NAME.test(name)) return
  if (VERB_PREFIX.test(name)) return
  if (isHookName(name)) return

  const suggested = `get${name[0].toUpperCase()}${name.slice(1)}`
  context.report({ node: nameNode, messageId: "missingVerbPrefix", data: { name, suggested } })
}

module.exports = {
  "require-fn-naming": {
    meta: {
      type: "suggestion",
      docs: {
        description: 'a function whose name ends in "Key" must start with a CRUD verb (get/set/upd/del) - a bare noun name reads as a value, not a function call',
      },
      schema: [],
      messages: {
        missingVerbPrefix:
          '"{{name}}" reads as a value, not a function call - a *Key-named function computes something on every call, so it needs a verb. Rename to "{{suggested}}" (or set/upd/del, matching what it actually does).',
      },
    },
    create(context) {
      return {
        FunctionDeclaration(node) {
          if (node.id) checkName(context, node.id)
        },
        VariableDeclarator(node) {
          if (node.id.type !== "Identifier") return
          const init = node.init
          if (!init) return
          if (init.type !== "ArrowFunctionExpression" && init.type !== "FunctionExpression") return
          checkName(context, node.id)
        },
      }
    },
  },
}
