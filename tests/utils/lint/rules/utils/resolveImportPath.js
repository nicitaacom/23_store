"use strict"

const path = require("path")

const { getRouteGroupAliases } = require("./routeGroupAliases")

function isRelativeImport(source) {
  return source.startsWith("../") || source === ".." || source.startsWith("./") || source === "."
}

let cachedAliasToFeatureKey = null

function getAliasToFeatureKey(appRoot) {
  if (cachedAliasToFeatureKey) return cachedAliasToFeatureKey
  const aliasToFeatureKey = {}
  for (const [featureKey, alias] of Object.entries(getRouteGroupAliases(appRoot))) {
    aliasToFeatureKey[alias] = featureKey
  }
  cachedAliasToFeatureKey = aliasToFeatureKey
  return aliasToFeatureKey
}

// Resolves an import specifier string to an app-relative path (no extension) - a relative import
// resolves against the importing file's own directory, "@/" strips to the app root, any other
// "@alias/" is checked against tsconfig's route-group aliases (getRouteGroupAliases). Returns null
// for anything else (a third-party package, an unrecognized alias) - not this codebase's own file,
// so there's nothing to resolve. Shared by no-solo-importer (its own reverse import graph) and
// no-imported-fn-in-hook (resolving a useCallback's imported callee to its defining file) - same
// question, one answer, instead of two drifting copies.
function resolveImportToAppRelative(source, importerFile, appRoot) {
  if (isRelativeImport(source)) {
    const resolved = path.resolve(path.dirname(importerFile), source)
    return path.relative(appRoot, resolved).split(path.sep).join("/")
  }
  if (source.startsWith("@/")) return source.slice(2)

  const aliasMatch = /^(@[a-zA-Z-]+)\/(.*)$/.exec(source)
  if (!aliasMatch) return null
  const [, alias, rest] = aliasMatch
  const aliasToFeatureKey = getAliasToFeatureKey(appRoot)
  const featureKey = aliasToFeatureKey[alias]
  if (!featureKey) return null
  return `${featureKey}/${rest}`
}

module.exports = { isRelativeImport, resolveImportToAppRelative }
