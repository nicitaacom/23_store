"use strict"

const fs = require("fs")
const path = require("path")

const { findAppRoot } = require("./utils/sharedFolderBuckets")
const { resolveImportToAppRelative } = require("./utils/resolveImportPath")
const { isComponentFile } = require("./utils/isComponentFile")

// component-rendering-useMemo-isSkeleton-hook-patterns.md's 5-state priority, in order:
//   1. isSkeleton   (initial loading)
//   2. emptyState   (.length === 0 but the request succeeded)
//   3. error        (the request itself failed - no permission / DB down / network lost)
//   4. the .map()   (the actual list, memo'd rows + a shared callback) - this is the TRIGGER for
//      checking this rule at all, not something that can be "missing" on its own. Only a .map()
//      physically inside the JSX the component returns counts - one used elsewhere (a useEffect
//      building strings, an ordinary data-transform helper) never becomes a rendered row.
//   5. isLocalLoading (a row is being updated/inserted - animate-pulse on that one row)
// This checks for PRESENCE of each signal anywhere in the component (not their structural
// correctness - a ternary-vs-early-return problem is no-inline-empty-state-ternary's concern, not
// this rule's), and reports ONLY the highest-priority one missing, in the order above. Best-effort:
// checks for recognizable identifiers/JSX shapes, not real data flow - a component using a
// genuinely differently-named signal can suppress with a reason.
//
// Bad:
//   {rules.map(rule => <Row key={rule.id} rule={rule} />)} // no isSkeleton/empty/error/isLocalLoading anywhere
// Good:
//   if (isSkeleton) return <Skeleton />
//   if (fetchError) return <ErrorState />
//   if (!rules.length) return <EmptyState />
//   return rules.map(rule => <Row key={rule.id} rule={rule} isLocalLoading={...} />)

// A `*DropdownContent.tsx` component is the row-only half of a Dropdown/DropdownContent split -
// the neighboring `*Dropdown.tsx` file owns opening/closing, and the rows read straight from a
// store already resident by the time a user can open the dropdown (accounts, niches, timezones,
// notification groups) or from a hardcoded UI config/prop. None of the 16 `*DropdownContent.tsx`
// components in this codebase import a useSetXxx hook - none of them select or get anything of
// their own for isSkeleton/emptyState/error to describe, so none of the 5 states apply here at all.
function isDropdownContentComponent(filename) {
  const basename = filename
    .split("/")
    .pop()
    .replace(/\.tsx$/, "")
  return /DropdownContent$/.test(basename)
}

// React's own built-in hooks hold local UI state only (a checkbox toggle, a ref) - never a select,
// a get, or any other async operation - so calling one of these does not count as this component
// owning a fetch of its own.
const REACT_BUILT_IN_HOOKS = new Set([
  "useState",
  "useEffect",
  "useLayoutEffect",
  "useInsertionEffect",
  "useCallback",
  "useMemo",
  "useRef",
  "useContext",
  "useReducer",
  "useImperativeHandle",
  "useDeferredValue",
  "useTransition",
  "useId",
  "useSyncExternalStore",
  "useDebugValue",
])

// A component calling ZERO hooks beyond React's own built-ins (no zustand store read, no
// useSetXxx, no other project hook) has no mechanism to hold isSkeleton/emptyState/error/
// isLocalLoading of its own - everything it renders is a prop a parent already resolved, so that
// parent is responsible for all 5 states, not this component. Verified against both real bugs this
// rule caught in one pass across app/: GuestAccessTable.tsx (needed isSkeleton threaded down as a
// prop) called useGuestAccesses/useResponsiveColumnWidths/useLoading/useEnvs/useAccountsStore, and
// LambdaControlPanel.tsx (needed isSkeleton renamed from isLoading) called useDNCResults - neither
// would be masked by this carve, since both call real hooks of their own.
function hasNoOwnDataHooks(sourceCode) {
  const hookCalls = sourceCode.getText().match(/\buse[A-Z]\w*(?=\()/g) || []
  return hookCalls.every(hookName => REACT_BUILT_IN_HOOKS.has(hookName))
}

function isMapCallExpression(node) {
  return (
    node.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.property.type === "Identifier" &&
    node.callee.property.name === "map"
  )
}

// Every .map() CallExpression physically inside a JSX subtree - a .map() elsewhere in the file (a
// useEffect building log strings, a data-transform helper, a subscribe callback) never becomes
// a rendered row, so the 5 render states this rule enforces do not apply to it at all. Stops at a
// JSXAttribute and never walks into its value: an event-handler prop (`onChange={value =>
// value.map(...)}` - DragAndDropArea.tsx picks one File out of the callback array the upload
// library itself provides) runs a data transform inside a callback, never JSX children, so a .map() found
// only inside an attribute value was never really a rendered row to begin with.
function findMapCallsInside(node) {
  const calls = []
  function walk(child) {
    if (!child || typeof child.type !== "string") return
    if (child.type === "JSXAttribute") return
    if (isMapCallExpression(child)) calls.push(child)
    for (const key in child) {
      if (key === "parent") continue
      const value = child[key]
      if (Array.isArray(value)) value.forEach(walk)
      else if (value && typeof value.type === "string") walk(value)
    }
  }
  walk(node)
  return calls
}

function isJsxNode(node) {
  return !!node && (node.type === "JSXElement" || node.type === "JSXFragment")
}

// Every JSX subtree the component itself directly returns - stops at any nested function boundary
// (a .map(item => <Row/>) callback has its own return, belonging to that row, not the component;
// a helper function defined in the same file has a separate return of its own, not this component).
function findOwnReturnedJsx(bodyNode) {
  const results = []
  function walk(node, insideNestedFn) {
    if (!node || typeof node.type !== "string") return
    if (node.type === "ReturnStatement" && !insideNestedFn && isJsxNode(node.argument)) {
      results.push(node.argument)
      return
    }
    const isFn =
      node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression"
    for (const key in node) {
      if (key === "parent") continue
      const value = node[key]
      if (Array.isArray(value)) value.forEach(child => walk(child, insideNestedFn || isFn))
      else if (value && typeof value.type === "string") walk(value, insideNestedFn || isFn)
    }
  }
  walk(bodyNode, false)
  return results
}

// An arrow component with an implicit-return JSX body (`() => <div>...</div>`, no braces at all)
// has no ReturnStatement node at all - the body itself IS the returned value.
function findReturnedJsxNodes(componentNode) {
  if (componentNode.type === "ArrowFunctionExpression" && componentNode.body.type !== "BlockStatement") {
    return isJsxNode(componentNode.body) ? [componentNode.body] : []
  }
  return componentNode.body ? findOwnReturnedJsx(componentNode.body) : []
}

function findRenderedMapCalls(componentNode) {
  return findReturnedJsxNodes(componentNode).flatMap(findMapCallsInside)
}

// Resolves a length/count expression to a raw number only when it is provably fixed at lint time -
// a literal (`12`), a local `const` assigned a literal (`SEGMENTS`), or simple arithmetic between
// two resolvable numbers (`SEGMENTS - 1`). Returns null for anything traced back to a prop, a store
// value, a function call, or an import - same conservative direction as the static-array detection
// below.
function resolveLiteralNumber(node, scopeManager) {
  if (node.type === "Literal" && typeof node.value === "number") return node.value
  if (node.type === "Identifier") {
    for (const scope of scopeManager.scopes) {
      const variable = scope.variables.find(item => item.name === node.name)
      if (!variable) continue
      const def = variable.defs.find(item => item.type === "Variable" && item.node.init)
      return def ? resolveLiteralNumber(def.node.init, scopeManager) : null
    }
    return null
  }
  if (node.type === "BinaryExpression" && (node.operator === "-" || node.operator === "+")) {
    const left = resolveLiteralNumber(node.left, scopeManager)
    const right = resolveLiteralNumber(node.right, scopeManager)
    if (left === null || right === null) return null
    return node.operator === "-" ? left - right : left + right
  }
  return null
}

// `Array.from({ length: 10 }, ...)` builds a fixed-size list from a number, exactly as static as
// the `const MODES = [...]` array literal below it - the 10 decoration bulbs in NewYearLights.tsx
// (app/(routes)/emails/modules/EmailsSection/components/NewYearLights.tsx) are the real case. The
// length must resolve to a literal number: `Array.from({ length: emails.length })` follows real
// data and stays subject to all 5 states.
function isFixedLengthArrayFrom(node, scopeManager) {
  if (node.type !== "CallExpression") return false
  const { callee } = node
  if (callee.type !== "MemberExpression" || callee.computed) return false
  if (callee.object.type !== "Identifier" || callee.object.name !== "Array") return false
  if (callee.property.type !== "Identifier" || callee.property.name !== "from") return false

  const source = node.arguments[0]
  if (!source || source.type !== "ObjectExpression") return false
  const lengthProperty = source.properties.find(
    property =>
      property.type === "Property" && !property.computed && property.key.type === "Identifier" && property.key.name === "length",
  )
  return !!lengthProperty && resolveLiteralNumber(lengthProperty.value, scopeManager) !== null
}

// `Array(6).fill(0)` chained straight into `.map()` builds a fixed-size placeholder list from a
// number - exactly as static as `Array.from({ length: 10 })` above, just a different way to write
// it. The 7 shimmer rows in `EmailSkeleton.tsx` and the 6 shimmer tabs in `CustomTabsSkeleton.tsx`
// both use this shape.
function isFixedLengthArrayFill(node, scopeManager) {
  if (node.type !== "CallExpression") return false
  const { callee } = node
  if (callee.type !== "MemberExpression" || callee.computed) return false
  if (callee.property.type !== "Identifier" || callee.property.name !== "fill") return false

  const arrayCall = callee.object
  if (arrayCall.type !== "CallExpression") return false
  if (arrayCall.callee.type !== "Identifier" || arrayCall.callee.name !== "Array") return false
  const lengthArg = arrayCall.arguments[0]
  return !!lengthArg && resolveLiteralNumber(lengthArg, scopeManager) !== null
}

// `[...Array(SEGMENTS)]` (spreading a sparse `Array(N)` into a real array) builds the exact same
// fixed-length placeholder list as `Array(N).fill(0)` above, just via spread syntax - MetricTube.tsx
// uses this shape twice: the 12-segment tank-gauge fill (`SEGMENTS = 12`) and the `SEGMENTS - 1`
// notch row below it.
function isSpreadOfFixedLengthArray(node, scopeManager) {
  if (node.type !== "ArrayExpression" || node.elements.length !== 1) return false
  const [element] = node.elements
  if (!element || element.type !== "SpreadElement") return false
  const argument = element.argument
  if (argument.type !== "CallExpression") return false
  if (argument.callee.type !== "Identifier" || argument.callee.name !== "Array") return false
  const lengthArg = argument.arguments[0]
  return !!lengthArg && resolveLiteralNumber(lengthArg, scopeManager) !== null
}

// A hardcoded array literal (`const MODES = [{ value: "link", ... }, ...]` for a static radio
// group) is a fixed UI list - but only when every element is written in place, not spread in from
// somewhere else. A spread element (`[...(user?.email ? [user.email] : []), ...sorted.filter(...)]`)
// pulls in runtime data, so the array as a whole stays dynamic even though the syntax itself is an
// ArrayExpression - `sortedMailboxes` in SESMailboxes.tsx builds a list exactly this way from a live
// store value, and still needs its own missing empty state caught.
function isPureLiteralArrayExpression(node) {
  return node.type === "ArrayExpression" && node.elements.every(element => element !== null && element.type !== "SpreadElement")
}

function isStaticArrayInit(initNode, scopeManager) {
  return (
    isPureLiteralArrayExpression(initNode) ||
    isFixedLengthArrayFrom(initNode, scopeManager) ||
    isFixedLengthArrayFill(initNode, scopeManager) ||
    isSpreadOfFixedLengthArray(initNode, scopeManager)
  )
}

function resolveModuleFile(resolvedAppRelative, appRoot) {
  const base = path.join(appRoot, resolvedAppRelative)
  const candidates = [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]
  return candidates.find(candidate => fs.existsSync(candidate)) || null
}

// A .map() over a name imported from another file in this codebase (`import { BG_VIDEO_POSITIONS }
// from "../../consts/bgVideoOptions"` - the fixed video-position picker in YTBgDropdown.tsx) can be
// confirmed static without a full cross-file parse: reading the raw text of the exporting file and
// checking the `export const NAME = [...]` initializer has no spread is enough, same bar
// isPureLiteralArrayExpression already applies locally. Best-effort: any shape this regex does not
// recognize (a multi-line array, a re-export, a computed value) falls through to the safe default -
// stays unresolved/dynamic, same as any other import that does not resolve.
function isImportedStaticArray(importedName, importSource, filename, appRoot) {
  if (!appRoot) return false
  const resolvedAppRelative = resolveImportToAppRelative(importSource, filename, appRoot)
  if (!resolvedAppRelative) return false
  const moduleFile = resolveModuleFile(resolvedAppRelative, appRoot)
  if (!moduleFile) return false
  const content = fs.readFileSync(moduleFile, "utf8")
  const exportPattern = new RegExp(`export const ${importedName}(?:\\s*:[^=]+)?=\\s*(\\[[^\\]]*\\])`)
  const match = exportPattern.exec(content)
  return !!match && !match[1].includes("...")
}

// A TS type annotation node (`x as T[]`, `<T[]>x`, `x!`, `x satisfies T`) sits around the real
// expression without changing what it computes at runtime - peel it off before any static-shape
// check below, or a config object written `{...} satisfies Record<K, V>` (VERIFICATION_CONFIG in
// VerifyEmailRules.tsx) or `Object.keys(x) as T[]` (the provider list in that same file) would be
// misread as "some other expression type" and fall through to dynamic/unresolved.
function unwrapTypeExpression(node) {
  if (!node) return node
  if (node.type === "TSAsExpression" || node.type === "TSTypeAssertion" || node.type === "TSSatisfiesExpression") {
    return unwrapTypeExpression(node.expression)
  }
  if (node.type === "TSNonNullExpression") return unwrapTypeExpression(node.expression)
  return node
}

// `error.split("\n").map((line, index) => <p key={index}>{line}</p>)` (EmailVerifyingResultsHeader.tsx)
// breaks ONE string into display lines - it is text formatting, not a selected row list, so none of
// the 5 states apply no matter what `error` itself is (already the error-state signal, not the
// data this rule is about).
function isStringSplitMapSource(node) {
  let source = node
  // `.split("\n").flatMap(...)` / `.filter(...)` - still that same string's display lines (STATIC_PRESERVING_ARRAY_METHODS)
  while (
    source.type === "CallExpression" &&
    source.callee.type === "MemberExpression" &&
    !source.callee.computed &&
    source.callee.property.type === "Identifier" &&
    STATIC_PRESERVING_ARRAY_METHODS.has(source.callee.property.name)
  )
    source = source.callee.object
  if (source.type !== "CallExpression") return false
  const { callee } = source
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.type === "Identifier" &&
    callee.property.name === "split"
  )
}

// A hardcoded object literal (`const AI_CONFIG: Record<TAIModel, {...}> = { openai: {...}, ... }`,
// or with `satisfies Record<...>` instead of a type annotation - VerifyEmailRules.tsx's
// VERIFICATION_CONFIG) is a fixed UI config, same bar as isPureLiteralArrayExpression: every
// property written in place, no spread pulling in runtime data.
function isPureLiteralObjectExpression(node) {
  return node.type === "ObjectExpression" && node.properties.every(property => property.type === "Property")
}

// `Object.keys(AI_CONFIG)` / `Object.values(AI_CONFIG)` - returns the argument being enumerated, or
// null if this is not that shape at all.
function getObjectKeysOrValuesArgument(node) {
  if (node.type !== "CallExpression") return null
  const { callee } = node
  if (callee.type !== "MemberExpression" || callee.computed) return null
  if (callee.object.type !== "Identifier" || callee.object.name !== "Object") return null
  if (callee.property.type !== "Identifier") return null
  if (callee.property.name !== "keys" && callee.property.name !== "values") return null
  return node.arguments[0] || null
}

// Scans forward from an opening `{` counting brace depth to find its real matching `}`, so a
// cross-file config object with properties that are themselves object literals (AI_CONFIG's
// `{ label, iconSrc }` per key) extracts whole, not truncated at the first inner `}`.
function extractBalancedBraceText(content, openBraceIndex) {
  let depth = 0
  for (let index = openBraceIndex; index < content.length; index++) {
    if (content[index] === "{") depth++
    else if (content[index] === "}") {
      depth--
      if (depth === 0) return content.slice(openBraceIndex, index + 1)
    }
  }
  return null
}

// Cross-file counterpart to isPureLiteralObjectExpression, same bar as isImportedStaticArray:
// reads the raw text of the exporting file, finds `export const NAME ... = {`, and confirms the
// brace-balanced object text has no spread - AI_CONFIG (app/consts/aiModels.ts) is a `Record<TAIModel,
// {label, iconSrc}>` this way, imported into AIPrettifySettingsModal.tsx for its 3 fixed provider tabs.
function isImportedStaticObject(importedName, importSource, filename, appRoot) {
  if (!appRoot) return false
  const resolvedAppRelative = resolveImportToAppRelative(importSource, filename, appRoot)
  if (!resolvedAppRelative) return false
  const moduleFile = resolveModuleFile(resolvedAppRelative, appRoot)
  if (!moduleFile) return false
  const content = fs.readFileSync(moduleFile, "utf8")
  // `[^=]*` (not `[^={]*`) - a `Record<K, { nested: T }>` type annotation has its own `{` before
  // the real assignment, and must stay inside the match so the pattern reaches the actual `=`.
  const declarationPattern = new RegExp(`export const ${importedName}\\b[^=]*=\\s*\\{`)
  const match = declarationPattern.exec(content)
  if (!match) return false
  const objectText = extractBalancedBraceText(content, match.index + match[0].length - 1)
  return !!objectText && !objectText.includes("...")
}

// Resolves the argument of an Object.keys()/Object.values() call to a static object the same way
// isStaticArrayExpression resolves a mapped array: a literal written in place, one level of local
// `const` indirection, or one level of import indirection.
function isStaticObjectSource(node, scopeManager, filename, appRoot) {
  const unwrapped = unwrapTypeExpression(node)
  if (isPureLiteralObjectExpression(unwrapped)) return true
  if (unwrapped.type !== "Identifier") return false
  for (const scope of scopeManager.scopes) {
    const variable = scope.variables.find(item => item.name === unwrapped.name)
    if (!variable) continue
    const localDef = variable.defs.find(def => def.type === "Variable" && def.node.init)
    if (localDef) return isPureLiteralObjectExpression(unwrapTypeExpression(localDef.node.init))
    const importDef = variable.defs.find(def => def.type === "ImportBinding")
    if (importDef) return isImportedStaticObject(unwrapped.name, importDef.parent.source.value, filename, appRoot)
    return false
  }
  return false
}

// CAPSLOCK_SNAKE_CASE is this codebase's own convention for "a real constant, never reassigned"
// (TABS, LAMBDA_CONFIG_MAP, BOOT_SEQUENCE, ...) - the naming itself is the proof, no need to also
// confirm the value's own shape is a literal.
function isScreamingConstantName(name) {
  return /^[A-Z][A-Z0-9_]*$/.test(name)
}

// Array/object methods that only reshape an already-static source or select a subset of it into
// another array - they never introduce new data from anywhere, so a
// `.filter()`/`.slice()`/`.sort()`/`.concat()` chained off a static source is still entirely static
// itself. `.map()` is deliberately excluded - resolving a DIFFERENT rendered `.map()`'s own source
// is this function's job, not something to recurse through blindly.
const STATIC_PRESERVING_ARRAY_METHODS = new Set(["filter", "slice", "sort", "concat", "reverse", "flat", "flatMap"])

// Recognizes a value that traces back - through any chain of Object.entries/keys/values, computed
// or direct member access, and the array methods above - to a CAPSLOCK_SNAKE_CASE constant, either
// declared in this file or imported from another. LambdaEnvsContent.tsx's `staticInputs`/
// `dynamicInputs` are the real case: `envEntries.filter(...)`, where `envEntries` is
// `Object.entries(LAMBDA_CONFIG_MAP[activeTab])` - `activeTab` only ever selects among LAMBDA_CONFIG_MAP's
// own already-fixed entries, it never introduces a selected/requested value. Best-effort: an import
// resolves only far enough to confirm the imported name IS CAPSLOCK_SNAKE_CASE (same naming-is-proof
// bar as the local case) - it does not need to also read the exporting file's content.
function resolvesToScreamingConstant(node, scopeManager) {
  const unwrapped = unwrapTypeExpression(node)
  if (unwrapped.type === "Identifier") {
    if (isScreamingConstantName(unwrapped.name)) return true
    for (const scope of scopeManager.scopes) {
      const variable = scope.variables.find(item => item.name === unwrapped.name)
      if (!variable) continue
      const localDef = variable.defs.find(def => def.type === "Variable" && def.node.init)
      if (localDef) return resolvesToScreamingConstant(localDef.node.init, scopeManager)
      const importDef = variable.defs.find(def => def.type === "ImportBinding")
      return !!importDef && isScreamingConstantName(unwrapped.name)
    }
    return false
  }
  if (unwrapped.type === "MemberExpression") return resolvesToScreamingConstant(unwrapped.object, scopeManager)
  if (unwrapped.type === "CallExpression") {
    const { callee } = unwrapped
    if (callee.type !== "MemberExpression" || callee.computed) return false
    if (callee.object.type === "Identifier" && callee.object.name === "Object") {
      const argument = unwrapped.arguments[0]
      return !!argument && resolvesToScreamingConstant(argument, scopeManager)
    }
    if (callee.property.type === "Identifier" && STATIC_PRESERVING_ARRAY_METHODS.has(callee.property.name)) {
      return resolvesToScreamingConstant(callee.object, scopeManager)
    }
  }
  return false
}

function findProgramRoot(node) {
  let current = node
  while (current.parent) current = current.parent
  return current
}

function findEnclosingFunction(node) {
  let current = node.parent
  while (current) {
    if (
      current.type === "FunctionDeclaration" ||
      current.type === "FunctionExpression" ||
      current.type === "ArrowFunctionExpression"
    )
      return current
    current = current.parent
  }
  return null
}

// Whether `scopeNode` (a function, or the Program itself for a top-level call) contains an await
// anywhere in its own body - stops at any NESTED function boundary, since that is a separate scope
// with its own await or lack of one.
function scopeHasAwait(scopeNode) {
  let found = false
  function walk(node) {
    if (found || !node || typeof node.type !== "string") return
    if (node.type === "AwaitExpression") {
      found = true
      return
    }
    const isNestedFn =
      node !== scopeNode &&
      (node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression")
    if (isNestedFn) return
    for (const key in node) {
      if (key === "parent") continue
      const value = node[key]
      if (Array.isArray(value)) value.forEach(walk)
      else if (value && typeof value.type === "string") walk(value)
    }
  }
  walk(scopeNode)
  return found
}

// Every CallExpression anywhere in the file whose callee is a bare Identifier matching setterName,
// paired with the scope (nearest enclosing function, or the Program itself) each call sits in.
function findSetterCallScopes(programNode, setterName) {
  const scopes = []
  function walk(node) {
    if (!node || typeof node.type !== "string") return
    if (node.type === "CallExpression" && node.callee.type === "Identifier" && node.callee.name === setterName) {
      scopes.push(findEnclosingFunction(node) || programNode)
    }
    for (const key in node) {
      if (key === "parent") continue
      const value = node[key]
      if (Array.isArray(value)) value.forEach(walk)
      else if (value && typeof value.type === "string") walk(value)
    }
  }
  walk(programNode)
  return scopes
}

// The other property destructured in that SAME pattern matching this codebase's "set" +
// PascalCase(field) convention (`const { lines, setLines, ... } = useLambdaTerminal()` - lines
// pairs with setLines), or null if objectNode is not destructured this way, or that setter was
// never actually destructured alongside it.
function findCoDestructuredSetterName(objectNode, scopeManager) {
  const fieldName = findHookDestructuredFieldName(objectNode, scopeManager)
  if (!fieldName) return null
  for (const scope of scopeManager.scopes) {
    const variable = scope.variables.find(item => item.name === objectNode.name)
    if (!variable) continue
    for (const def of variable.defs) {
      if (def.type !== "Variable" || def.node.id.type !== "ObjectPattern") continue
      const expectedSetterName = toSetterName(fieldName)
      const isAlsoDestructured = def.node.id.properties.some(
        property =>
          property.type === "Property" &&
          !property.computed &&
          property.key.type === "Identifier" &&
          property.key.name === expectedSetterName,
      )
      if (isAlsoDestructured) return expectedSetterName
    }
    return null
  }
  return null
}

// A field whose setter is called ONLY from synchronous scopes (no await anywhere in whichever
// function - or top-level scope - each call site sits in) is never behind a select/get.
// LambdaTerminal.tsx's `lines` only ever grows via `setLines(prev => [...])` calls inside
// setTimeout/forEach callbacks with no await anywhere in reach - a genuine boot-sequence log, not
// selected data.
function isOnlySynchronouslySet(objectNode, scopeManager) {
  const setterName = findCoDestructuredSetterName(objectNode, scopeManager)
  if (!setterName) return false
  const callScopes = findSetterCallScopes(findProgramRoot(objectNode), setterName)
  if (callScopes.length === 0) return false
  return callScopes.every(scopeNode => !scopeHasAwait(scopeNode))
}

// Whether a hook's own file (resolved the same way isImportedStaticArray resolves any other
// import) contains an `await` anywhere in its raw text - best-effort, same bar as every other
// cross-file text check in this rule: a hook that never awaits anything can never be mid-request,
// so whatever it returns is always already computed from data it already has.
const hookHasAwaitByFile = new Map()

function hookFileHasAwait(importedName, importSource, filename, appRoot) {
  if (!appRoot) return true
  const resolvedAppRelative = resolveImportToAppRelative(importSource, filename, appRoot)
  if (!resolvedAppRelative) return true
  const moduleFile = resolveModuleFile(resolvedAppRelative, appRoot)
  if (!moduleFile) return true
  if (hookHasAwaitByFile.has(moduleFile)) return hookHasAwaitByFile.get(moduleFile)
  const content = fs.readFileSync(moduleFile, "utf8")
  const result = /\bawait\b/.test(content)
  hookHasAwaitByFile.set(moduleFile, result)
  return result
}

// A value destructured from a custom hook call (`const { perDomainSplit } =
// useAdvancedBlastPlan()`) whose OWN file never awaits anything is computed synchronously from
// whatever data it already has, not itself behind a select/get - useAdvancedBlastPlan.ts
// (AdvancedBlastSettings.tsx's perDomainSplit/continueAnchors) is the real case: pure derived
// capacity-preview math over already-loaded accounts/schedules, no request anywhere in the hook itself.
function isReturnedFromSynchronousHook(objectNode, scopeManager, filename, appRoot) {
  if (objectNode.type !== "Identifier") return false
  for (const scope of scopeManager.scopes) {
    const variable = scope.variables.find(item => item.name === objectNode.name)
    if (!variable) continue
    for (const def of variable.defs) {
      if (def.type !== "Variable" || !def.node.init) continue
      const { init, id } = def.node
      if (init.type !== "CallExpression" || init.callee.type !== "Identifier" || !/^use[A-Z]/.test(init.callee.name)) continue
      if (id.type !== "ObjectPattern") continue
      const isDestructuredHere = id.properties.some(
        property =>
          property.type === "Property" &&
          !property.computed &&
          property.key.type === "Identifier" &&
          property.key.name === objectNode.name,
      )
      if (!isDestructuredHere) continue
      for (const hookScope of scopeManager.scopes) {
        const hookVariable = hookScope.variables.find(item => item.name === init.callee.name)
        if (!hookVariable) continue
        const importDef = hookVariable.defs.find(hookDef => hookDef.type === "ImportBinding")
        if (!importDef) return false
        return !hookFileHasAwait(init.callee.name, importDef.parent.source.value, filename, appRoot)
      }
      return false
    }
    return false
  }
  return false
}

// A .map() called on a fixed UI list is static, never selected or requested data - it can never be
// empty, never errors, and is not behind a loading state, so none of the 5 states apply to it.
// Covers the list written several ways, each checked after peeling off any TS type annotation the
// expression might have around it: inline as the .map() object itself (`[1, 2, 3].map(...)`,
// `Array(6).fill(0).map(...)` - shimmer rows in a *Skeleton.tsx component build their placeholder
// count this way and were being flagged for a missing isSkeleton despite already BEING the loading
// state), a string broken into display lines (isStringSplitMapSource), the keys/values of a fixed
// config object (isStaticObjectSource), a chain tracing back to a CAPSLOCK_SNAKE_CASE constant
// (resolvesToScreamingConstant), a store field whose setter is only ever called synchronously
// (isOnlySynchronouslySet), or an import indirection resolved via isImportedStaticArray. One level
// of local-variable indirection (`const MODES = [...]` mapped by name, e.g. the 10 decoration lights
// in NewYearLights.tsx built via `Array.from({ length: 10 })`, or `const channelKeys =
// Object.keys(CONFIG)` mapped several lines later - the channel picker in NtfcnEnvsCreateForm.tsx)
// re-runs this SAME check on the resolved initializer, so any of the shapes above still resolves one
// hop away, not just when written directly at the .map() call site.
function isStaticArrayExpression(objectNode, scopeManager, filename, appRoot) {
  const unwrapped = unwrapTypeExpression(objectNode)
  if (isStaticArrayInit(unwrapped, scopeManager)) return true
  if (isStringSplitMapSource(unwrapped)) return true
  if (resolvesToScreamingConstant(unwrapped, scopeManager)) return true
  if (isOnlySynchronouslySet(unwrapped, scopeManager)) return true
  if (isReturnedFromSynchronousHook(unwrapped, scopeManager, filename, appRoot)) return true

  const objectKeysArgument = getObjectKeysOrValuesArgument(unwrapped)
  if (objectKeysArgument) return isStaticObjectSource(objectKeysArgument, scopeManager, filename, appRoot)

  if (unwrapped.type !== "Identifier") return false
  for (const scope of scopeManager.scopes) {
    const variable = scope.variables.find(item => item.name === unwrapped.name)
    if (!variable) continue
    const localDef = variable.defs.find(def => def.type === "Variable" && def.node.init)
    if (localDef) return isStaticArrayExpression(localDef.node.init, scopeManager, filename, appRoot)
    const importDef = variable.defs.find(def => def.type === "ImportBinding")
    if (importDef) return isImportedStaticArray(unwrapped.name, importDef.parent.source.value, filename, appRoot)
    return false
  }
  return false
}

// This codebase's own zustand convention names a store setter "set" + PascalCase(fieldName) -
// `accounts` pairs with `setAccounts`, `stats` with `setStats`, matched against every store in
// this codebase (useAccountsStore.ts, useStats.ts, ...). No file read needed to confirm the pairing
// - the convention itself is the source of truth.
function toSetterName(fieldName) {
  return "set" + fieldName.charAt(0).toUpperCase() + fieldName.slice(1)
}

// A `.map()`'d identifier destructured straight out of a store/hook call (`const { accounts } =
// useAccountsStore()`) - returns that field name, or null if objectNode is not this shape at all
// (a prop, a local computed value, an import).
function findHookDestructuredFieldName(objectNode, scopeManager) {
  if (objectNode.type !== "Identifier") return null
  for (const scope of scopeManager.scopes) {
    const variable = scope.variables.find(item => item.name === objectNode.name)
    if (!variable) continue
    for (const def of variable.defs) {
      if (def.type !== "Variable" || !def.node.init) continue
      const { init, id } = def.node
      if (init.type !== "CallExpression" || init.callee.type !== "Identifier") continue
      if (!/^use[A-Z]/.test(init.callee.name)) continue
      if (id.type !== "ObjectPattern") continue
      const isDestructuredHere = id.properties.some(
        property =>
          property.type === "Property" &&
          !property.computed &&
          property.key.type === "Identifier" &&
          property.key.name === objectNode.name,
      )
      if (isDestructuredHere) return objectNode.name
    }
    return null
  }
  return null
}

function findEnvWrapperDir(appRoot) {
  if (!appRoot) return null
  const dir = path.join(appRoot, "modules", "EnvWrapper")
  return fs.existsSync(dir) ? dir : null
}

function collectFilesRecursive(dir, results) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) collectFilesRecursive(fullPath, results)
    else if (/\.tsx?$/.test(entry.name)) results.push(fullPath)
  }
}

// EnvWrapper mounts once, at the top of the whole website, and every one of its own hooks
// (app/modules/EnvWrapper/hooks/, plus nested folders like Navbar/OutreachesCounter/hooks/) runs
// once at that single mount - useSetAccountsWithSKs.ts calls setAccounts there, useSetAccountStats.ts
// calls setStats there. Any store field whose setter is called somewhere inside that tree is
// resolved before any other component in the website can ever render, so isSkeleton has nothing to
// represent for it. Kept in a module-level Map that survives across every file ESLint lints in one
// run, so the EnvWrapper tree is only read from disk once, not once per component checked.
const envWrapperSetterNamesByAppRoot = new Map()

function getEnvWrapperCalledSetters(appRoot) {
  if (envWrapperSetterNamesByAppRoot.has(appRoot)) return envWrapperSetterNamesByAppRoot.get(appRoot)
  const calledSetters = new Set()
  const envWrapperDir = findEnvWrapperDir(appRoot)
  if (envWrapperDir) {
    const files = []
    collectFilesRecursive(envWrapperDir, files)
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8")
      const matches = content.match(/\bset[A-Z]\w*(?=\()/g) || []
      matches.forEach(name => calledSetters.add(name))
    }
  }
  envWrapperSetterNamesByAppRoot.set(appRoot, calledSetters)
  return calledSetters
}

function isSessionResolvedBeforeMount(objectNode, scopeManager, appRoot) {
  const fieldName = findHookDestructuredFieldName(objectNode, scopeManager)
  if (!fieldName) return false
  return getEnvWrapperCalledSetters(appRoot).has(toSetterName(fieldName))
}

// Only skips the whole rule when EVERY rendered .map() call resolves to either a static array or a
// store field EnvWrapper already resolved before mount - a component mixing either of those with a
// real selected one still needs the check for the selected one.
function hasOnlyStaticArrayMaps(mapCalls, scopeManager, filename, appRoot) {
  if (mapCalls.length === 0) return false
  return mapCalls.every(
    call =>
      isStaticArrayExpression(call.callee.object, scopeManager, filename, appRoot) ||
      isSessionResolvedBeforeMount(call.callee.object, scopeManager, appRoot),
  )
}

function isMathNamespaceCall(node) {
  return (
    node.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    node.callee.object.type === "Identifier" &&
    node.callee.object.name === "Math"
  )
}

function bodyHasRealFunctionCall(node) {
  let found = false
  function walk(child) {
    if (found || !child || typeof child.type !== "string") return
    if (child.type === "CallExpression" && !isMathNamespaceCall(child)) {
      found = true
      return
    }
    for (const key in child) {
      if (key === "parent") continue
      const value = child[key]
      if (Array.isArray(value)) value.forEach(walk)
      else if (value && typeof value.type === "string") walk(value)
    }
  }
  walk(node)
  return found
}

// A .map() list whose row JSX never calls any real function (handleXxx, or any other fn(...)/
// smth(...) call - Math.* namespace calls, e.g. Math.round(...), do not count) has no editing/
// updating capability at all - it is informational only, so isLocalLoading (a per-row
// update-in-progress pulse) has nothing to ever indicate. Only skips the isLocalLoading check
// specifically (isSkeleton/emptyState/error still apply to any selected list regardless of
// interactivity) - and only when NONE of the rendered .map() calls have a real function call.
function isInformationalOnlyList(mapCalls) {
  const bodies = mapCalls
    .map(call => call.arguments[0])
    .filter(callback => callback && (callback.type === "ArrowFunctionExpression" || callback.type === "FunctionExpression"))
    .map(callback => callback.body)
  if (bodies.length === 0) return false
  return bodies.every(body => !bodyHasRealFunctionCall(body))
}

function hasIsSkeletonEvidence(sourceCode) {
  return /is[A-Za-z0-9_]*Skeleton\b/.test(sourceCode.getText())
}

function hasEmptyStateEvidence(sourceCode) {
  const text = sourceCode.getText()
  if (/empty/i.test(text)) return true
  return /!\s*[A-Za-z0-9_.]+\.length\b|\.length\s*===\s*0/.test(text)
}

function hasErrorStateEvidence(sourceCode) {
  return /error/i.test(sourceCode.getText())
}

function hasIsLocalLoadingEvidence(sourceCode) {
  return /isLocalLoading/.test(sourceCode.getText())
}

// Reports belong on the component itself, not the whole Program node - the Program node's range
// spans the entire file, which would underline the import block above it too, even though imports
// have nothing to do with a missing render state. Finds the top-level component function
// (FunctionDeclaration or a PascalCase-named arrow/function expression, export'd or not) to report
// on instead; falls back to the Program node only if no such function is found (shouldn't happen -
// isComponentFile already confirmed component-like JSX text exists).
function isPascalCaseFunction(node) {
  if (node.type === "FunctionDeclaration") return node.id && /^[A-Z]/.test(node.id.name)
  return false
}

// Peels HOC wrappers (memo(fn), forwardRef(fn), memo(forwardRef(fn)), ...) down to the actual
// function node - only when the wrapped argument really is a function, so `createIcon(Foo)`-style
// calls that aren't components correctly return null instead of a false match.
function unwrapComponentExpression(node) {
  if (!node) return null
  if (node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression") return node
  if (node.type === "CallExpression" && node.arguments.length > 0) {
    return unwrapComponentExpression(node.arguments[0])
  }
  return null
}

function findPascalCaseDeclarator(declarations) {
  for (const declarator of declarations) {
    if (declarator.id.type === "Identifier" && /^[A-Z]/.test(declarator.id.name) && declarator.init) {
      const func = unwrapComponentExpression(declarator.init)
      if (func) return func
    }
  }
  return null
}

function findComponentNode(programNode) {
  for (const statement of programNode.body) {
    if (isPascalCaseFunction(statement)) return statement

    const isExport = statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
    const declaration = isExport ? statement.declaration : statement
    if (!declaration) continue

    if (isPascalCaseFunction(declaration)) return declaration
    const func = unwrapComponentExpression(declaration)
    if (func) return func
    if (declaration.type === "VariableDeclaration") {
      const found = findPascalCaseDeclarator(declaration.declarations)
      if (found) return found
    }
  }
  return programNode
}

module.exports = {
  "require-5-states": {
    meta: {
      type: "suggestion",
      docs: {
        description:
          "require a component that renders a .map() list to also show evidence of isSkeleton, emptyState, error, and isLocalLoading states, in that priority order",
      },
      schema: [],
      messages: {
        missingIsSkeleton:
          "This component renders a .map() list but shows no sign of isSkeleton (state 1/5, initial loading) - see dev_readme-eslint.md.",
        missingEmptyState:
          "This component has isSkeleton but no sign of an empty state (state 2/5, .length === 0) - see dev_readme-eslint.md.",
        missingErrorState:
          "This component has isSkeleton + empty state but no sign of an error state (state 3/5, request failed) - see dev_readme-eslint.md.",
        missingIsLocalLoading:
          "This component has isSkeleton + empty + error state but no sign of isLocalLoading (state 5/5, per-row update/insert pulse) - see dev_readme-eslint.md.",
      },
    },
    create(context) {
      const filename = context.filename ?? context.getFilename()
      const sourceCode = context.sourceCode ?? context.getSourceCode()
      if (!isComponentFile(filename, sourceCode)) return {}
      if (isDropdownContentComponent(filename)) return {}
      if (hasNoOwnDataHooks(sourceCode)) return {}
      const appRoot = findAppRoot(filename)

      return {
        "Program:exit"(programNode) {
          const node = findComponentNode(programNode)
          const renderedMapCalls = findRenderedMapCalls(node)
          if (renderedMapCalls.length === 0) return
          if (hasOnlyStaticArrayMaps(renderedMapCalls, sourceCode.scopeManager, filename, appRoot)) return

          // Report on the actual .map() call, not the whole component - a real, specific line to
          // jump to instead of highlighting the entire (often 100+ line) component body.
          const reportNode = renderedMapCalls[0]

          if (!hasIsSkeletonEvidence(sourceCode)) {
            context.report({ node: reportNode, messageId: "missingIsSkeleton" })
            return
          }
          if (!hasEmptyStateEvidence(sourceCode)) {
            context.report({ node: reportNode, messageId: "missingEmptyState" })
            return
          }
          if (!hasErrorStateEvidence(sourceCode)) {
            context.report({ node: reportNode, messageId: "missingErrorState" })
            return
          }
          if (!hasIsLocalLoadingEvidence(sourceCode)) {
            if (isInformationalOnlyList(renderedMapCalls)) return
            context.report({ node: reportNode, messageId: "missingIsLocalLoading" })
          }
        },
      }
    },
  },
}
