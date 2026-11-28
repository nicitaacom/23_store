"use strict"

const fs = require("fs")
const path = require("path")

const { findAppRoot } = require("./utils/sharedFolderBuckets")
const { resolveImportToAppRelative } = require("./utils/resolveImportPath")
const { getFileAst, readFileText } = require("./utils/parsedFile")

// 👎 Bad (a new arrow on a memo()'d row, so memo() re-renders every row):
//                                                 🔻
//   configs.map(config => <VPSConfig onUrlChange={value => handleUrlChange(config.name, value)} />)
// 👍 Good:
//                                                 ▼
//   configs.map(config => <VPSConfig onUrlChange={handleUrlChange} />)
//   VPSConfig already has config.name, so it runs onUrlChange(config.name, value)
//
// memo() only skips a re-render when every prop keeps the same reference between renders. Two
// shapes quietly break that for a function a custom hook hands to a memo()'d component:
//
// 1. the hook returns the function without useCallback - a new function every render
//      Bad (useAIReplyDecisionsProfileSelectorHandlers.tsx):
//        async function handleSelectProfile(id: string) { ... }
//        return { handleSelectProfile }
//      Good:
//        const handleSelectProfile = useCallback(async function handleSelectProfileSelf(id: string) { ... }, [deps])
//
// 2. the hook DOES use useCallback, but a deps entry is a `new X()` built in the hook body - a new
//    instance every render, so the useCallback is rebuilt every render anyway
//      Bad (useSpamRulesHandlers.ts):
//        const emailsSDK = new EmailsSDK()
//        const handleDeleteSpamRule = useCallback(async () => { ... }, [emailsSDK])
//      Good:
//        const emailsSDK = useMemo(() => new EmailsSDK(), [])
//
//    Same check, a deps entry that is STATE, when the function reaches every row of a .map() list -
//    the function changes whenever that state does, so every memo()'d row re-renders with it
//      Bad (useEditTab.ts, typing a folder name re-rendered every CustomTabRow):
//        const [inputValue, setInputValue] = useState("")      // useState
//        const { editingTab } = useEditTabStore()              // or a value destructured from a store
//        const newTab = inputValue.trim()                      // or a const re-defined from either
//        const renameTab = useCallback(async () => rename(editingTab, newTab), [editingTab, newTab])
//      Good: the values arrive as arguments, the function never changes
//        const renameTab = useCallback(async (prevTab: string, newTab: string) => rename(prevTab, newTab), [])
//        // the row: updateAction={() => renameTab(tab, inputValue)}
//    Not reported: a store action (setX / toggleX / handleX...) in deps, or a function used outside a .map()
//
// 3. a memo()'d row keyed by a stable id also gets the .map() index as a prop, and only passes it
//    on to handlers only (followed through every component and useXxx() hook it is handed to) -
//    never shows it. One item added or
//    removed above it changes that prop on every row below, so memo() re-renders all of them
//      Bad (Emails.tsx + EmailRow.tsx, a new email on top re-rendered the whole inbox):
//        emails.map((email, index) => <EmailRow key={email.id} email={email} index={index} />)
//        // EmailRow: <Email emailIndex={index} /> -> useEmailHandlers: onSelect(email.id, shiftKey, emailIndex)
//      Good: no index prop - the handler looks the position up at click time
//        emails.findIndex(row => row.id === email.id)
//    Not reported: key={index} (position IS the row's identity then), or a row that shows the index
//    (text, className, a condition) - like AIMoveDecisionBulkCard's "1st 2nd" listPosition.
//
// 4. every memo()'d row in a .map() gets the SAME value, and the row only compares it with its own item
//    (or only uses it in the branch that compare - or a per-row isX boolean - opens). When the value
//    changes, every row re-renders, though only the 1-2 rows whose result flips look any different
//      Bad (EmailTabsUl.tsx, closing the AI reply screen changed the unread count -> all 5 folder rows):
//        customTabs.map(tab => <CustomTabRow key={tab} tab={tab} activeTab={activeTab} unreadCount={unreadCount} />)
//        // CustomTabRow: activeTab === tab ? "bg-foreground-active" : ""   /   tab === activeTab ? unreadCount : null
//      Bad (EmailFiltersTab.tsx, every keystroke in the rule form re-rendered every rule row):
//        <EmailRuleRow isEditing={editingId === rule.id} emailRuleValues={emailRuleValues} />
//        // EmailRuleRow: {isEditing && emailRuleValues && <EmailRuleForm values={emailRuleValues} />}
//      Good: each row gets its own result, and a value only one row shows goes to that row only
//        <CustomTabRow isActive={activeTab === tab} countLabel={activeTab === tab ? label : undefined} />
//        <EmailRuleRow isEditing={editingId === rule.id} emailRuleValues={editingId === rule.id ? emailRuleValues : null} />
//    Not reported: a shared value the row also shows or uses any other way, a shared handler
//    (onSelect(tab) - a function, not compared), and a value passed on to a child (not followed yet)
//
// 5. a memo()'d component inside a .map() gets a prop that is a new function, object or array written
//    inline in that .map(). The prop is a new reference every time the list renders, so memo()
//    re-renders every row
//      Bad (VPSConfiguration.tsx, a parent render rebuilt every VPSConfig):
//        configs.map(([configName, config]) => (
//          <VPSConfig key={configName} onUrlChange={value => handleUrlChange(configName, value)} />
//        ))
//      Good: the handler keeps its reference, the row passes its own item
//        configs.map(([configName, config]) => <VPSConfig key={configName} onUrlChange={handleUrlChange} />)
//        // VPSConfig already has configName: onUrlChange(configName, value)
//    Same break one level up: the .map() lives in a child, and this file writes a new function
//    on the prop that child forwards straight onto the memo()'d row
//      Bad (LambdaEnvsTab.tsx -> LambdaEnvsContent.tsx -> DynamicEnvInput):
//        <LambdaEnvsContent setEditableValue={(key, value) => setEnvValues({ ...envValues, [key]: value })} />
//        // LambdaEnvsContent: dynamicInputs.map(([key]) => <DynamicEnvInput onChange={setEditableValue} />)
//      Good: the store action keeps its reference
//        <LambdaEnvsContent setEditableValue={setEnvValue} />
//
// Check 1 is reported on the component's JSX prop (where memo() breaks), naming the hook's own
// file:line (where the fix goes). The hook file is read off disk - prefer-memo-row-component's own
// isLocallyDefinedHandlerVariable treats ANY value from a custom hook as already stable, which is
// the gap useUpdateFolderOrder.tsx and useBgImgDropdownContentHandlers.tsx went through.
// Check 2 (`new X()` in ANY useCallback/useMemo/useEffect/useLayoutEffect deps array) runs in the
// hook's own file, so lint-staged sees it when that file is committed.
//
// Check 1 lives in the component file, so an edit to ONLY the hook file shows up at .husky/pre-push
// (whole HEAD lint), not at lint-staged.
//
// Fail-open, not reported (checked by hand when the rule was written, 29.09.2026):
// - a prop forwarded through a middle component that is not memo()'d itself (OutreachedTable's
//   onReset, AIProfilesLibrary's onImport, NtfcnRulesDropdownContent's handleSelectRule)
// - a useCallback deps entry that is one of the hook's own parameters, built fresh by the caller
//   (useBulkFilterConditionsHandlers' conditions, useNtfcnRulesDropdownHandlers' attachObj)
// - a hook that passes on another hook's function, a zustand store, a package hook

const DEPS_HOOKS = new Set(["useCallback", "useMemo", "useEffect", "useLayoutEffect"])

function resolveModuleFile(resolvedPath, appRoot) {
  const base = path.join(appRoot, resolvedPath)
  for (const filePath of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (fs.existsSync(filePath)) return filePath
  }
  return null
}

function findImport(programBody, localName) {
  for (const statement of programBody) {
    if (statement.type !== "ImportDeclaration" || statement.importKind === "type") continue
    for (const specifier of statement.specifiers) {
      if (specifier.local.name !== localName) continue
      if (specifier.type === "ImportDefaultSpecifier") return { source: statement.source.value, importedName: "default" }
      if (specifier.type === "ImportSpecifier") return { source: statement.source.value, importedName: specifier.imported.name }
    }
  }
  return null
}

// follows `export { name } from "./..."` through a barrel index.ts, a few levels deep at most
function resolveDeclaringFile(fromFile, source, name, appRoot, depth = 0) {
  const resolvedPath = resolveImportToAppRelative(source, fromFile, appRoot)
  if (!resolvedPath) return null
  const file = resolveModuleFile(resolvedPath, appRoot)
  if (!file || depth > 3) return file
  const ast = getFileAst(file)
  if (!ast) return file
  for (const statement of ast.body) {
    if (statement.type !== "ExportNamedDeclaration" || !statement.source) continue
    const specifier = statement.specifiers.find(item => item.exported.name === name)
    if (specifier) return resolveDeclaringFile(file, statement.source.value, specifier.local.name, appRoot, depth + 1)
  }
  return file
}

function isMemoCall(node) {
  return (
    node?.type === "CallExpression" &&
    ((node.callee.type === "Identifier" && node.callee.name === "memo") ||
      (node.callee.type === "MemberExpression" && node.callee.property.name === "memo"))
  )
}

function declaresMemoComponent(programBody, name) {
  for (const statement of programBody) {
    const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement
    if (declaration?.type !== "VariableDeclaration") continue
    if (declaration.declarations.some(item => item.id.type === "Identifier" && item.id.name === name && isMemoCall(item.init))) return true
  }
  return false
}

// memo() as seen from `fromFile`, not from the file being linted - a child list imports its own row
function isMemoComponentInFile(programBody, fromFile, name, appRoot) {
  if (declaresMemoComponent(programBody, name)) return true
  const imported = findImport(programBody, name)
  if (!imported || !appRoot) return false
  const declaringFile = resolveDeclaringFile(fromFile, imported.source, imported.importedName, appRoot)
  const text = declaringFile ? readFileText(declaringFile) : null
  const exportedName = imported.importedName === "default" ? name : imported.importedName
  return text !== null && new RegExp(`\\b${exportedName}\\s*=\\s*memo\\s*\\(`).test(text)
}

function findHookFunction(programBody, name) {
  for (const statement of programBody) {
    const declaration = statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration" ? statement.declaration : statement
    if (!declaration) continue
    if (declaration.type === "FunctionDeclaration" && declaration.id?.name === name) return declaration
    if (declaration.type !== "VariableDeclaration") continue
    for (const declarator of declaration.declarations) {
      if (declarator.id.type !== "Identifier" || declarator.id.name !== name) continue
      const init = declarator.init
      if (init && (init.type === "ArrowFunctionExpression" || init.type === "FunctionExpression")) return init
    }
  }
  return null
}

function walkOwnScope(node, visit, root) {
  if (!node || typeof node.type !== "string") return
  if (node !== root && /Function/.test(node.type)) return
  visit(node)
  for (const key in node) {
    if (key === "parent" || key === "loc" || key === "range") continue
    const value = node[key]
    if (Array.isArray(value)) value.forEach(child => walkOwnScope(child, visit, root))
    else if (value && typeof value.type === "string") walkOwnScope(value, visit, root)
  }
}

// the value the hook's own `return { ... }` hands out under propKey
function findReturnedValue(hookFn, propKey) {
  let found = null
  walkOwnScope(
    hookFn.body,
    node => {
      if (found || node.type !== "ReturnStatement" || node.argument?.type !== "ObjectExpression") return
      const property = node.argument.properties.find(
        item => item.type === "Property" && !item.computed && item.key.type === "Identifier" && item.key.name === propKey,
      )
      if (property) found = property.value
    },
    hookFn.body,
  )
  return found
}

function findTopLevelDeclaration(hookFn, name) {
  if (hookFn.body.type !== "BlockStatement") return null
  for (const statement of hookFn.body.body) {
    if (statement.type === "FunctionDeclaration" && statement.id?.name === name) return statement
    if (statement.type !== "VariableDeclaration") continue
    const declarator = statement.declarations.find(item => item.id.type === "Identifier" && item.id.name === name)
    if (declarator) return declarator
  }
  return null
}

function isBareFunction(node) {
  return node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression" || node.type === "FunctionDeclaration"
}

// { kind: "bare", line } | { kind: "freshDep", line, depName, className } | null (fail-open)
function checkReturnedFunction(hookFn, propKey) {
  const value = findReturnedValue(hookFn, propKey)
  if (!value) return null
  if (isBareFunction(value)) return { kind: "bare", line: value.loc.start.line }
  if (value.type !== "Identifier") return null

  const declaration = findTopLevelDeclaration(hookFn, value.name)
  if (!declaration) return null
  if (declaration.type === "FunctionDeclaration") return { kind: "bare", line: declaration.loc.start.line }
  const init = declaration.init
  if (!init) return null
  if (isBareFunction(init)) return { kind: "bare", line: declaration.loc.start.line }
  if (init.type !== "CallExpression" || init.callee.type !== "Identifier" || init.callee.name !== "useCallback") return null

  const deps = init.arguments[1]
  if (deps?.type !== "ArrayExpression") return null
  for (const element of deps.elements) {
    if (element?.type !== "Identifier") continue
    const depDeclaration = findTopLevelDeclaration(hookFn, element.name)
    if (depDeclaration?.init?.type === "NewExpression") {
      return { kind: "freshDep", line: depDeclaration.loc.start.line, depName: element.name, className: depDeclaration.init.callee.name ?? "X" }
    }
  }
  for (const element of deps.elements) {
    if (element?.type !== "Identifier") continue
    const stateSource = findStateSource(hookFn, element.name, 0)
    if (stateSource) {
      return { kind: "stateDep", line: stateSource.declarator.loc.start.line, depName: element.name, sourceText: stateSource.sourceText }
    }
  }
  return null
}

// store actions keep their reference - `const { setEditingTab } = useEditTabStore()` in deps costs nothing
const ACTION_NAME = /^(set|toggle|add|remove|delete|clear|reset|handle|update|open|close|select|insert|push)[A-Z]/

// where a deps name gets its value in the hook, when that value is state that changes:
//   const [inputValue, setInputValue] = useState("")      -> "useState"
//   const { inputValue } = useEditTabStore()               -> "useEditTabStore()"
//   const newTab = inputValue.trim()                       -> follows inputValue (a const re-defined from state)
// { declarator, sourceText } | null
function findStateSource(hookFn, name, depth) {
  if (hookFn.body.type !== "BlockStatement" || depth > 3) return null
  for (const statement of hookFn.body.body) {
    if (statement.type !== "VariableDeclaration") continue
    for (const declarator of statement.declarations) {
      const init = declarator.init
      const isHookCall = init?.type === "CallExpression" && init.callee.type === "Identifier" && /^use[A-Z]/.test(init.callee.name)
      if (declarator.id.type === "ArrayPattern" && declarator.id.elements[0]?.name === name && isHookCall && init.callee.name === "useState")
        return { declarator, sourceText: "useState" }
      // only store state this hook also WRITES (its setX is destructured next to it) - a value that
      // arrives alone (encryptedEnvsClient from useEnvs()) is config, set once, and costs nothing in deps
      if (declarator.id.type === "ObjectPattern" && isHookCall && !ACTION_NAME.test(name)) {
        const names = declarator.id.properties.map(item => (item.type === "Property" && item.value.type === "Identifier" ? item.value.name : null))
        const setterName = `set${name[0].toUpperCase()}${name.slice(1)}`
        if (names.includes(name) && names.includes(setterName)) return { declarator, sourceText: `${init.callee.name}()` }
      }
      if (declarator.id.type === "Identifier" && declarator.id.name === name && init && !isHookCall && !isBareFunction(init)) {
        const names = []
        walkOwnScope(init, node => node.type === "Identifier" && names.push(node.name), init)
        for (const usedName of names) {
          const source = findStateSource(hookFn, usedName, depth + 1)
          if (source) return { declarator, sourceText: `${usedName} (${source.sourceText})` }
        }
      }
    }
  }
  return null
}

function findScopeVariable(identifierNode, sourceCode) {
  let scope = sourceCode.getScope(identifierNode)
  while (scope) {
    const variable = scope.variables.find(item => item.name === identifierNode.name)
    if (variable) return variable
    scope = scope.upper
  }
  return null
}

// `const { handleX } = useXxx()` / `const { handleX: onX } = useXxx()` -> { hookName, propKey }
function findHookSource(variable) {
  const def = variable?.defs[0]
  if (def?.type !== "Variable" || def.node.id.type !== "ObjectPattern") return null
  const init = def.node.init
  if (init?.type !== "CallExpression" || init.callee.type !== "Identifier" || !/^use[A-Z]/.test(init.callee.name)) return null
  const property = def.node.id.properties.find(item => item.type === "Property" && item.value === def.name)
  if (!property || property.computed || property.key.type !== "Identifier") return null
  return { hookName: init.callee.name, propKey: property.key.name }
}

function isFunctionNode(node) {
  return node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression" || node.type === "FunctionDeclaration"
}

// the index param name (+ the callback) of the nearest .map()/.flatMap() callback this JSX sits in
function findEnclosingMapIndexName(node) {
  let current = node.parent
  while (current) {
    const call = current.parent
    if (
      (current.type === "ArrowFunctionExpression" || current.type === "FunctionExpression") &&
      call?.type === "CallExpression" &&
      call.arguments[0] === current &&
      call.callee.type === "MemberExpression" &&
      !call.callee.computed &&
      (call.callee.property.name === "map" || call.callee.property.name === "flatMap")
    ) {
      return current.params[1]?.type === "Identifier" ? { indexName: current.params[1].name, callback: current } : null
    }
    current = current.parent
  }
  return null
}

function walkWithAncestors(node, visit, ancestors = []) {
  if (!node || typeof node.type !== "string") return
  visit(node, ancestors)
  const nextAncestors = [...ancestors, node]
  for (const key in node) {
    if (key === "parent" || key === "loc" || key === "range") continue
    const value = node[key]
    if (Array.isArray(value)) value.forEach(child => walkWithAncestors(child, visit, nextAncestors))
    else if (value && typeof value.type === "string") walkWithAncestors(value, visit, nextAncestors)
  }
}

function referencesName(node, name) {
  let found = false
  walkWithAncestors(node, item => {
    if (item.type === "Identifier" && item.name === name) found = true
  })
  return found
}

// the component function a file declares under `name` - `const Name = memo(function Name() {})`,
// `const Name = () => {}` or `function Name() {}` - null when it is not found this way
function findComponentFunction(programBody, name) {
  for (const statement of programBody) {
    const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement
    if (!declaration) continue
    if (declaration.type === "FunctionDeclaration" && declaration.id?.name === name) return declaration
    if (declaration.type !== "VariableDeclaration") continue
    for (const declarator of declaration.declarations) {
      if (declarator.id.type !== "Identifier" || declarator.id.name !== name) continue
      const fn = isMemoCall(declarator.init) ? declarator.init.arguments[0] : declarator.init
      return fn && isFunctionNode(fn) ? fn : null
    }
  }
  return null
}

const MAX_FOLLOW_DEPTH = 4

// the local name a function's param binds for a prop/arg - `({ index })` / `({ index: position })`
// for an object param, or the plain param name at a position
function findParamLocalName(fn, { propName, argIndex }) {
  const param = fn.params[argIndex ?? 0]
  if (propName === undefined) return param?.type === "Identifier" ? param.name : null
  if (param?.type !== "ObjectPattern") return null
  const property = param.properties.find(
    item => item.type === "Property" && !item.computed && item.key.type === "Identifier" && item.key.name === propName,
  )
  return property?.value.type === "Identifier" ? property.value.name : null
}

// true when `localName` inside `fn` only ever reaches a handler or a deps array - following it into
// every component it is passed to and every useXxx() hook it is handed to (resolved through
// `resolveFn`). Any other use (text, className, a condition, a plain call) or anything that does
// not resolve counts as shown, so the check stays quiet - fail-open
function isOnlyUsedInHandlers(fn, localName, resolveFn, depth) {
  if (depth > MAX_FOLLOW_DEPTH) return false
  let useCount = 0
  let isShown = false
  walkWithAncestors(fn.body, (node, ancestors) => {
    if (isShown || node.type !== "Identifier" || node.name !== localName) return
    const parent = ancestors[ancestors.length - 1]
    if (parent?.type === "Property" && parent.key === node && !parent.computed) return
    if (parent?.type === "MemberExpression" && parent.property === node && !parent.computed) return
    useCount++
    if (ancestors.some(isFunctionNode)) return
    if (parent?.type === "ArrayExpression") {
      const call = ancestors[ancestors.length - 2]
      if (call?.type === "CallExpression" && call.callee.type === "Identifier" && DEPS_HOOKS.has(call.callee.name)) return
    }

    const attribute = ancestors[ancestors.length - 2]
    const element = ancestors[ancestors.length - 3]
    if (
      parent?.type === "JSXExpressionContainer" &&
      parent.expression === node &&
      attribute?.type === "JSXAttribute" &&
      element?.type === "JSXOpeningElement" &&
      element.name.type === "JSXIdentifier" &&
      /^[A-Z]/.test(element.name.name)
    ) {
      const child = resolveFn(element.name.name)
      const childLocal = child && findParamLocalName(child.fn, { propName: attribute.name.name })
      if (!childLocal || !isOnlyUsedInHandlers(child.fn, childLocal, child.resolveFn, depth + 1)) isShown = true
      return
    }

    if (parent?.type === "CallExpression" && parent.callee.type === "Identifier" && /^use[A-Z]/.test(parent.callee.name)) {
      const hook = resolveFn(parent.callee.name)
      const hookLocal = hook && findParamLocalName(hook.fn, { argIndex: parent.arguments.indexOf(node) })
      if (!hookLocal || !isOnlyUsedInHandlers(hook.fn, hookLocal, hook.resolveFn, depth + 1)) isShown = true
      return
    }

    isShown = true
  })
  return useCount > 0 && !isShown
}

// every name declared in the .map() callback whose value is built from the index (`const index =
// existingCount + relIndex`) - a key built from one of them is still position-based
function findIndexDerivedNames(callback, indexName) {
  const names = new Set([indexName])
  walkWithAncestors(callback.body, node => {
    if (node.type === "VariableDeclarator" && node.id.type === "Identifier" && node.init && referencesName(node.init, indexName)) {
      names.add(node.id.name)
    }
  })
  return names
}

// the nearest .map()/.flatMap() callback this JSX sits in, whatever its params
function findEnclosingMapCallback(node) {
  let current = node.parent
  while (current) {
    const call = current.parent
    if (
      (current.type === "ArrowFunctionExpression" || current.type === "FunctionExpression") &&
      call?.type === "CallExpression" &&
      call.arguments[0] === current &&
      call.callee.type === "MemberExpression" &&
      !call.callee.computed &&
      (call.callee.property.name === "map" || call.callee.property.name === "flatMap")
    ) {
      return current
    }
    current = current.parent
  }
  return null
}

// every name the .map() callback itself declares - its params (destructured too) and its own consts.
// A prop built from none of them is the same value for every row
function collectCallbackLocalNames(callback) {
  const names = new Set()
  const addPattern = pattern => {
    if (!pattern) return
    if (pattern.type === "Identifier") names.add(pattern.name)
    else if (pattern.type === "ObjectPattern") pattern.properties.forEach(item => addPattern(item.value ?? item.argument))
    else if (pattern.type === "ArrayPattern") pattern.elements.forEach(addPattern)
    else if (pattern.type === "AssignmentPattern") addPattern(pattern.left)
    else if (pattern.type === "RestElement") addPattern(pattern.argument)
  }
  callback.params.forEach(addPattern)
  walkWithAncestors(callback.body, node => {
    if (node.type === "VariableDeclarator") addPattern(node.id)
  })
  return names
}

function collectFreeNames(node) {
  const names = new Set()
  walkWithAncestors(node, (item, ancestors) => {
    if (item.type !== "Identifier") return
    const parent = ancestors[ancestors.length - 1]
    if (parent?.type === "MemberExpression" && parent.property === item && !parent.computed) return
    names.add(item.name)
  })
  return names
}

function referencesAnyName(node, names) {
  let found = false
  walkWithAncestors(node, item => {
    if (item.type === "Identifier" && names.has(item.name)) found = true
  })
  return found
}

const COMPARE_OPERATORS = new Set(["===", "!==", "==", "!="])

// `activeTab === tab` / `email.id !== activeThreadEmailId` / `selectedIds.includes(email.id)` /
// `ids.has(row.id)` - one side is a shared prop, the other the row's own item
function isSharedVsOwnCompare(node, sharedNames, ownNames) {
  if (node.type === "BinaryExpression" && COMPARE_OPERATORS.has(node.operator)) {
    return (
      (referencesAnyName(node.left, sharedNames) && referencesAnyName(node.right, ownNames)) ||
      (referencesAnyName(node.left, ownNames) && referencesAnyName(node.right, sharedNames))
    )
  }
  return (
    node.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    (node.callee.property.name === "includes" || node.callee.property.name === "has") &&
    referencesAnyName(node.callee.object, sharedNames) &&
    node.arguments.some(argument => referencesAnyName(argument, ownNames))
  )
}

function containsSharedVsOwnCompare(node, sharedNames, ownNames) {
  let found = false
  walkWithAncestors(node, item => {
    if (!found && isSharedVsOwnCompare(item, sharedNames, ownNames)) found = true
  })
  return found
}

// the row's own type for one prop - `({ a }: RowProps)` resolved through an interface/type alias in the
// row's file, or an inline `{ a: T }`. null when it does not resolve
function findPropTypeNode(programBody, rowFn, propName) {
  const annotation = rowFn.params[0]?.typeAnnotation?.typeAnnotation
  let members = null
  if (annotation?.type === "TSTypeLiteral") members = annotation.members
  if (annotation?.type === "TSTypeReference" && annotation.typeName.type === "Identifier") {
    for (const statement of programBody) {
      const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement
      if (declaration?.id?.name !== annotation.typeName.name) continue
      if (declaration.type === "TSInterfaceDeclaration") members = declaration.body.body
      if (declaration.type === "TSTypeAliasDeclaration" && declaration.typeAnnotation.type === "TSTypeLiteral")
        members = declaration.typeAnnotation.members
    }
  }
  const member = members?.find(item => item.type === "TSPropertySignature" && item.key.name === propName)
  return member?.typeAnnotation?.typeAnnotation ?? null
}

// a function or a ref object keeps its reference between renders (useCallback, a store action, a
// setter, useRef) - handing it to every row re-renders nothing, so a "used in one row only" report on
// it would be noise
function isStableKindType(typeNode) {
  if (!typeNode) return true
  if (typeNode.type === "TSFunctionType") return true
  if (typeNode.type === "TSTypeReference" && typeNode.typeName.type === "Identifier") return /Ref(Object)?$|^Dispatch$/.test(typeNode.typeName.name)
  return false
}

function isGuardTest(test, sharedNames, ownNames, ownSelectionNames) {
  return containsSharedVsOwnCompare(test, sharedNames, ownNames) || referencesAnyName(test, ownSelectionNames)
}

// "positive" when the test is true for the one matching row (`a === b`, `isEditing`, `ids.includes(id)`,
// `isEditing && x`), "negative" when it is true for every OTHER row (`a !== b`, `!isEditing`)
function guardPolarity(test) {
  if (test.type === "UnaryExpression" && test.operator === "!") return guardPolarity(test.argument) === "positive" ? "negative" : "positive"
  if (test.type === "BinaryExpression" && (test.operator === "!==" || test.operator === "!=")) return "negative"
  if (test.type === "LogicalExpression" && test.operator === "||") return "unknown"
  return "positive"
}

// how the row uses one shared prop: "compare" when every use is a shared-vs-own compare, "guarded" when
// every use sits in a branch only a shared-vs-own compare opens (`tab === activeTab ? count : ...`),
// null when any use is something else - fail-open
function classifySharedPropUse(rowFn, localName, sharedNames, ownNames, ownSelectionNames = new Set()) {
  let compareCount = 0
  let guardedCount = 0
  let otherCount = 0
  // the row's own props the compares read - named in the message
  const ownUsed = new Set()
  const noteOwnNames = node =>
    walkWithAncestors(node, item => {
      if (item.type === "Identifier" && ownNames.has(item.name)) ownUsed.add(item.name)
    })
  walkWithAncestors(rowFn.body, (node, ancestors) => {
    if (node.type !== "Identifier" || node.name !== localName) return
    const parent = ancestors[ancestors.length - 1]
    if (parent?.type === "Property" && parent.key === node && !parent.computed) return
    if (parent?.type === "MemberExpression" && parent.property === node && !parent.computed) return
    const compareAncestor = [...ancestors].reverse().find(item => isSharedVsOwnCompare(item, sharedNames, ownNames))
    if (compareAncestor) {
      compareCount++
      noteOwnNames(compareAncestor)
      return
    }
    const guardTest = ancestors
      .map((ancestor, index) => {
        const child = ancestors[index + 1] ?? node
        const isGuard = test => isGuardTest(test, sharedNames, ownNames, ownSelectionNames)
        // only the branch the guard opens for its ONE row counts - `isEditing ? <Input /> : <Button />`'s
        // Button branch is what every other row renders
        if (ancestor.type === "ConditionalExpression" || ancestor.type === "IfStatement") {
          const polarity = guardPolarity(ancestor.test)
          const openBranch = polarity === "positive" ? ancestor.consequent : polarity === "negative" ? ancestor.alternate : null
          return openBranch && child === openBranch && isGuard(ancestor.test) ? ancestor.test : null
        }
        if (ancestor.type === "LogicalExpression" && ancestor.operator === "&&" && child === ancestor.right)
          return guardPolarity(ancestor.left) === "positive" && isGuard(ancestor.left) ? ancestor.left : null
        return null
      })
      .find(Boolean)
    if (guardTest) {
      guardedCount++
      noteOwnNames(guardTest)
    } else otherCount++
  })
  if (otherCount > 0 || compareCount + guardedCount === 0) return null
  return { kind: compareCount > 0 ? "compare" : "guarded", ownUsed: [...ownUsed] }
}

module.exports = {
  "prefer-use-callback": {
    meta: {
      type: "problem",
      docs: {
        description:
          "require a function a custom hook hands to a memo()'d component to be a useCallback that keeps its reference - no bare function, no `new X()` in its deps",
      },
      schema: [],
      messages: {
        hookFnNotUseCallback:
          '<{{componentName}}> is memo()\'d, but its "{{propName}}" prop gets {{hookName}}().{{propKey}} - {{hookFile}}:{{line}} declares it without useCallback, so it is a new function every render and memo() never skips a re-render. Wrap it in useCallback (a retry button that calls it by name: useCallback(async function {{propKey}}Self(...) {...}, [deps]), same as useHunterVPSConfigHandlers.tsx).',
        hookFnFreshDep:
          '<{{componentName}}> is memo()\'d, but its "{{propName}}" prop gets {{hookName}}().{{propKey}} - its useCallback deps list "{{depName}}", and {{hookFile}}:{{line}} builds {{depName}} = new {{className}}() every render, so the useCallback is rebuilt every render too. Use const {{depName}} = useMemo(() => new {{className}}(), []).',
        hookFnStateDep:
          '<{{componentName}}> is memo()\'d and rendered once per item, but its "{{propName}}" prop gets {{hookName}}().{{propKey}} - its useCallback deps list "{{depName}}", which {{hookFile}}:{{line}} takes from {{sourceText}} - state, so the function changes whenever {{depName}} does and every row re-renders (typing a folder name re-rendered every CustomTabRow). Take {{depName}} as an argument instead, e.g. renameTab(prevTab, newTab) in useEditTab.ts.',
        indexPropOnKeyedRow:
          '<{{componentName}}> is memo()\'d and keyed by {{keyText}}, but its "{{propName}}" prop gets the .map() index "{{indexName}}" - one item added or removed above it changes this prop on every row below, so memo() re-renders all of them. {{componentName}} only passes it on or uses it in a handler: drop the prop and look the position up when it is needed (e.g. list.findIndex(row => row.id === item.id) on click, as useEmailHandlers.ts does).',
        sharedValueComparedPerRow:
          '<{{componentName}}> is memo()\'d, but every row gets the same "{{propName}}" and only compares it with its own "{{ownPropName}}" - when {{propName}} changes, memo() re-renders EVERY row, not just the 2 whose result flips. Pass each row its own result instead, e.g. isActive={activeTab === tab} (EmailTabsUl.tsx CustomTabRow, OpenedEmail.tsx ThreadEmailRow).',
        sharedValueUsedInOneRow:
          '<{{componentName}}> is memo()\'d, but every row gets the same "{{propName}}" and only uses it in the branch its own "{{ownPropName}}" opens - when {{propName}} changes, memo() re-renders EVERY row. Pass it to that row only, e.g. countLabel={activeTab === tab ? label : undefined} (EmailTabsUl.tsx CustomTabRow).',
        freshInstanceInDeps:
          '"{{depName}}" = new {{className}}() runs every render, so this {{depsHook}} deps array changes every render. Use const {{depName}} = useMemo(() => new {{className}}(), []) instead.',
        freshValueOnMemoRow:
          '<{{componentName}}> is memo()\'d, but its "{{propName}}" prop is a new {{kind}} written in this .map() - every render of the list gives every row a new reference, so memo() re-renders all of them. Pass a stable handler and let the row pass its own item (onChange={handleChange}, and the row runs onChange(item.id, value)).',
        freshValueForwardedToMemoRow:
          '<{{componentName}}> forwards "{{propName}}" onto a memo()\'d row inside a .map(), but this "{{propName}}" is a new {{kind}} written here. Every render gives every row a new reference, so memo() re-renders all of them. Pass a useCallback or a store action, and let the row pass its own item.',
      },
    },
    create(context) {
      const filename = context.filename ?? context.getFilename()
      if (!/\.tsx?$/.test(filename)) return {}
      const sourceCode = context.sourceCode ?? context.getSourceCode()
      const appRoot = findAppRoot(filename)
      const memoByName = new Map()

      function isMemoComponent(name) {
        if (memoByName.has(name)) return memoByName.get(name)
        const programBody = sourceCode.ast.body
        let isMemo = declaresMemoComponent(programBody, name)
        const imported = !isMemo && appRoot ? findImport(programBody, name) : null
        if (imported) {
          const declaringFile = resolveDeclaringFile(filename, imported.source, imported.importedName, appRoot)
          const text = declaringFile ? readFileText(declaringFile) : null
          isMemo = text !== null && new RegExp(`\\b${name}\\s*=\\s*memo\\s*\\(`).test(text)
        }
        memoByName.set(name, isMemo)
        return isMemo
      }

      // resolves a component or hook name as seen from one file - declared there, or imported by it
      function makeResolveFn(programBody, fromFile) {
        return name => {
          const localFn = findComponentFunction(programBody, name) ?? findHookFunction(programBody, name)
          if (localFn) return { fn: localFn, programBody, fromFile, resolveFn: makeResolveFn(programBody, fromFile) }
          const imported = appRoot ? findImport(programBody, name) : null
          if (!imported) return null
          const declaringFile = resolveDeclaringFile(fromFile, imported.source, imported.importedName, appRoot)
          const ast = declaringFile ? getFileAst(declaringFile) : null
          if (!ast) return null
          const exportedName = imported.importedName === "default" ? name : imported.importedName
          const fn = findComponentFunction(ast.body, exportedName) ?? findHookFunction(ast.body, exportedName)
          return fn
            ? { fn, programBody: ast.body, fromFile: declaringFile, resolveFn: makeResolveFn(ast.body, declaringFile) }
            : null
        }
      }

      function checkIndexProp(node, componentName) {
        const mapCallback = findEnclosingMapIndexName(node)
        if (!mapCallback) return
        const { indexName, callback } = mapCallback
        const keyAttribute = node.attributes.find(item => item.type === "JSXAttribute" && item.name.name === "key")
        if (!keyAttribute?.value) return
        const indexDerivedNames = findIndexDerivedNames(callback, indexName)
        if ([...indexDerivedNames].some(name => referencesName(keyAttribute.value, name))) return

        const row = makeResolveFn(sourceCode.ast.body, filename)(componentName)
        if (!row) return
        for (const attribute of node.attributes) {
          if (attribute.type !== "JSXAttribute" || attribute === keyAttribute) continue
          if (attribute.value?.type !== "JSXExpressionContainer" || !referencesName(attribute.value.expression, indexName)) continue
          const rowLocal = findParamLocalName(row.fn, { propName: attribute.name.name })
          if (!rowLocal || !isOnlyUsedInHandlers(row.fn, rowLocal, row.resolveFn, 0)) continue
          context.report({
            node: attribute,
            messageId: "indexPropOnKeyedRow",
            data: { componentName, propName: attribute.name.name, indexName, keyText: sourceCode.getText(keyAttribute.value) },
          })
        }
      }

      function freshValueKind(expression) {
        if (expression?.type === "ArrowFunctionExpression" || expression?.type === "FunctionExpression") return "function"
        if (expression?.type === "ObjectExpression") return "object"
        if (expression?.type === "ArrayExpression") return "array"
        return null
      }

      // the .map() callback is an ancestor, so this works on a child file's AST (no parent links)
      function mapCallbackInAncestors(ancestors) {
        return ancestors.some((node, index) => {
          if (node.type !== "ArrowFunctionExpression" && node.type !== "FunctionExpression") return false
          const call = ancestors[index - 1]
          return (
            call?.type === "CallExpression" &&
            call.arguments[0] === node &&
            call.callee.type === "MemberExpression" &&
            !call.callee.computed &&
            (call.callee.property.name === "map" || call.callee.property.name === "flatMap")
          )
        })
      }

      // `localName` is the JSX expression of a prop on a memo()'d component inside a .map(),
      // followed through a child that forwards the same identifier (depth cap 2)
      function forwardsIdentifierToMemoMapRow(fn, localName, resolveFn, fromFile, programBody, depth, seenFns) {
        if (!fn?.body || depth > 2 || seenFns.has(fn)) return false
        seenFns.add(fn)
        let found = false
        walkWithAncestors(fn.body, (node, ancestors) => {
          if (found || node.type !== "Identifier" || node.name !== localName) return
          const parent = ancestors[ancestors.length - 1]
          if (parent?.type !== "JSXExpressionContainer" || parent.expression !== node) return
          const attribute = ancestors[ancestors.length - 2]
          const element = ancestors[ancestors.length - 3]
          if (attribute?.type !== "JSXAttribute" || attribute.name.type !== "JSXIdentifier") return
          if (element?.type !== "JSXOpeningElement" || element.name.type !== "JSXIdentifier") return
          if (!/^[A-Z]/.test(element.name.name)) return
          const childName = element.name.name
          if (isMemoComponentInFile(programBody, fromFile, childName, appRoot) && mapCallbackInAncestors(ancestors)) {
            found = true
            return
          }
          if (depth >= 2) return
          const child = resolveFn(childName)
          const childLocal = child && findParamLocalName(child.fn, { propName: attribute.name.name })
          if (!childLocal) return
          if (
            forwardsIdentifierToMemoMapRow(
              child.fn,
              childLocal,
              child.resolveFn,
              child.fromFile,
              child.programBody,
              depth + 1,
              seenFns,
            )
          )
            found = true
        })
        return found
      }

      // check 5b: a new function/object/array written here, forwarded by a child onto a memo()'d row
      function checkForwardedFreshValue(node, componentName) {
        if (isMemoComponent(componentName) && findEnclosingMapCallback(node)) return
        const resolved = makeResolveFn(sourceCode.ast.body, filename)(componentName)
        if (!resolved?.fromFile) return
        for (const attribute of node.attributes) {
          if (attribute.type !== "JSXAttribute" || attribute.name.type !== "JSXIdentifier" || attribute.name.name === "key") continue
          if (attribute.value?.type !== "JSXExpressionContainer") continue
          const kind = freshValueKind(attribute.value.expression)
          if (!kind) continue
          const localName = findParamLocalName(resolved.fn, { propName: attribute.name.name })
          if (!localName) continue
          if (
            !forwardsIdentifierToMemoMapRow(
              resolved.fn,
              localName,
              resolved.resolveFn,
              resolved.fromFile,
              resolved.programBody,
              0,
              new Set(),
            )
          )
            continue
          context.report({
            node: attribute,
            messageId: "freshValueForwardedToMemoRow",
            data: { componentName, propName: attribute.name.name, kind },
          })
        }
      }

      // check 5: an inline function / object / array prop is a new reference on every list render
      function checkFreshValueProps(node, componentName) {
        if (!findEnclosingMapCallback(node)) return
        for (const attribute of node.attributes) {
          if (attribute.type !== "JSXAttribute" || attribute.name.name === "key") continue
          if (attribute.value?.type !== "JSXExpressionContainer") continue
          const expression = attribute.value.expression
          const kind = freshValueKind(expression)
          if (!kind) continue
          context.report({
            node: attribute,
            messageId: "freshValueOnMemoRow",
            data: { componentName, propName: attribute.name.name, kind },
          })
        }
      }

      // check 4: a value that is the same for every row, which the row only compares with its own item
      // (or only shows in the branch that compare opens)
      function checkSharedValueProps(node, componentName) {
        const callback = findEnclosingMapCallback(node)
        if (!callback) return
        const row = makeResolveFn(sourceCode.ast.body, filename)(componentName)
        if (!row) return
        const callbackNames = collectCallbackLocalNames(callback)
        const ownNames = new Set()
        // own props the parent already built as a per-row compare (`isEditing={editingId === rule.id}`) -
        // a shared value used only behind one of them is still needed by that one row only
        const ownSelectionNames = new Set()
        const sharedByLocal = new Map()
        for (const attribute of node.attributes) {
          if (attribute.type !== "JSXAttribute" || attribute.name.name === "key" || attribute.value?.type !== "JSXExpressionContainer") continue
          const rowLocal = findParamLocalName(row.fn, { propName: attribute.name.name })
          if (!rowLocal) continue
          const expression = attribute.value.expression
          if (!referencesAnyName(expression, callbackNames)) {
            sharedByLocal.set(rowLocal, attribute)
            continue
          }
          ownNames.add(rowLocal)
          if (isSharedVsOwnCompare(expression, new Set([...collectFreeNames(expression)].filter(name => !callbackNames.has(name))), callbackNames))
            ownSelectionNames.add(rowLocal)
        }
        if (ownNames.size === 0 || sharedByLocal.size === 0) return
        const sharedNames = new Set(sharedByLocal.keys())
        for (const [rowLocal, attribute] of sharedByLocal) {
          const use = classifySharedPropUse(row.fn, rowLocal, new Set([rowLocal]), ownNames)
          const guardedUse = use ?? classifySharedPropUse(row.fn, rowLocal, sharedNames, ownNames, ownSelectionNames)
          if (!guardedUse) continue
          if (guardedUse.kind === "guarded") {
            if (isStableKindType(findPropTypeNode(row.programBody, row.fn, attribute.name.name))) continue
            // a value this component only received as a prop (tooltip text from 2 levels up) may never
            // change - only a value built right here (state, a store read, a const) is reported
            const expression = attribute.value.expression
            const variable = expression.type === "Identifier" ? findScopeVariable(expression, sourceCode) : null
            if (variable?.defs[0]?.type === "Parameter") continue
          }
          context.report({
            node: attribute,
            messageId: guardedUse.kind === "compare" ? "sharedValueComparedPerRow" : "sharedValueUsedInOneRow",
            data: { componentName, propName: attribute.name.name, ownPropName: guardedUse.ownUsed.join(" / ") },
          })
        }
      }

      return {
        JSXOpeningElement(node) {
          if (!appRoot || node.name.type !== "JSXIdentifier" || !/^[A-Z]/.test(node.name.name)) return
          const componentName = node.name.name
          checkForwardedFreshValue(node, componentName)
          if (!isMemoComponent(componentName)) return

          checkIndexProp(node, componentName)
          checkSharedValueProps(node, componentName)
          checkFreshValueProps(node, componentName)

          for (const attribute of node.attributes) {
            if (attribute.type !== "JSXAttribute" || attribute.value?.type !== "JSXExpressionContainer") continue
            const expression = attribute.value.expression
            if (expression.type !== "Identifier") continue

            const hookSource = findHookSource(findScopeVariable(expression, sourceCode))
            if (!hookSource) continue
            const imported = findImport(sourceCode.ast.body, hookSource.hookName)
            if (!imported) continue
            const hookFile = resolveDeclaringFile(filename, imported.source, imported.importedName, appRoot)
            const hookAst = hookFile ? getFileAst(hookFile) : null
            const hookFn = hookAst ? findHookFunction(hookAst.body, imported.importedName === "default" ? hookSource.hookName : imported.importedName) : null
            if (!hookFn) continue

            const problem = checkReturnedFunction(hookFn, hookSource.propKey)
            if (!problem) continue
            // a state dep only costs something when the function reaches every row of a list - one
            // button or form re-rendering with its own state is expected
            if (problem.kind === "stateDep" && !findEnclosingMapCallback(node)) continue
            context.report({
              node: attribute,
              messageId: { bare: "hookFnNotUseCallback", freshDep: "hookFnFreshDep", stateDep: "hookFnStateDep" }[problem.kind],
              data: {
                componentName,
                propName: attribute.name.name,
                hookName: hookSource.hookName,
                propKey: hookSource.propKey,
                hookFile: path.relative(path.dirname(appRoot), hookFile).split(path.sep).join("/"),
                line: problem.line,
                depName: problem.depName,
                className: problem.className,
                sourceText: problem.sourceText,
              },
            })
          }
        },

        CallExpression(node) {
          if (node.callee.type !== "Identifier" || !DEPS_HOOKS.has(node.callee.name)) return
          const deps = node.arguments[1]
          if (deps?.type !== "ArrayExpression") return
          for (const element of deps.elements) {
            if (element?.type !== "Identifier") continue
            const variable = findScopeVariable(element, sourceCode)
            const def = variable?.defs[0]
            if (def?.type !== "Variable" || variable.scope.type !== "function") continue
            if (def.node.id.type !== "Identifier" || def.node.init?.type !== "NewExpression") continue
            context.report({
              node: element,
              messageId: "freshInstanceInDeps",
              data: { depName: element.name, className: def.node.init.callee.name ?? "X", depsHook: node.callee.name },
            })
          }
        },
      }
    },
  },
}
