#!/usr/bin/env node
/**
 * Build ../market-index.json (DSH plugin market index format 1) from
 * scripts/market-index.meta.json plus each staged package's package.json and icon file.
 *
 * The versions array is append-only: versions already present in market-index.json are
 * preserved with their recorded publishTimestamp, and the staged package's current
 * version is added when it is new. Publishing is therefore always: publish to npm, then
 * re-run this script with the real publish time:
 *
 *   node scripts/build-market-index.mjs --timestamp 1796700000
 *
 * The output is validated separately by scripts/validate-release.mjs.
 *
 * Usage:
 *   node scripts/build-market-index.mjs [options]
 *   node scripts/build-market-index.mjs --check        (verify the file is up to date)
 *
 * Options:
 *   --release-root <dir>  directory holding endless-memory/ and endless-math-physics/
 *                         (default: two levels above this script)
 *   --publish-dir <dir>   directory holding market-index.json
 *                         (default: one level above this script)
 *   --timestamp <unix>    publishTimestamp for versions being added in this run
 *                         (default: meta.defaultPublishTimestamp)
 *   --allow-missing       do not fail when a staged package directory is absent;
 *                         skips that plugin (development only; validation will report it)
 *   --check               do not write; exit 1 when market-index.json differs
 *   --quiet               print only the path and errors
 *
 * Node >= 24, no npm dependencies.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const MAX_INLINE_ICON_BYTES = 32 * 1024
const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/

function fail(message) {
  process.stderr.write(`build-market-index: ${message}\n`)
  process.exit(1)
}

function readJson(filename, label) {
  let text
  try {
    text = readFileSync(filename, 'utf8')
  } catch (error) {
    fail(`cannot read ${label} at ${filename}: ${String(error)}`)
  }
  try {
    return JSON.parse(text)
  } catch (error) {
    fail(`${label} at ${filename} is not valid JSON: ${String(error)}`)
  }
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Split one exact SemVer version into its ordering fields. */
function splitVersion(text) {
  if (!SEMVER.test(text)) fail(`not an exact SemVer version: ${JSON.stringify(text)}`)
  const withoutBuild = text.split('+')[0]
  const dash = withoutBuild.indexOf('-')
  const core = dash === -1 ? withoutBuild : withoutBuild.slice(0, dash)
  const prerelease = dash === -1 ? [] : withoutBuild.slice(dash + 1).split('.')
  const [major, minor, patch] = core.split('.').map(Number)
  return { major, minor, patch, prerelease }
}

/** Compare two exact SemVer versions; returns a negative number when left precedes right. */
function compareVersions(left, right) {
  const a = splitVersion(left)
  const b = splitVersion(right)
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] - b[key]
  }
  if (a.prerelease.length === 0 || b.prerelease.length === 0) return b.prerelease.length - a.prerelease.length
  for (let index = 0; index < Math.max(a.prerelease.length, b.prerelease.length); index += 1) {
    const x = a.prerelease[index]
    const y = b.prerelease[index]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const xNumeric = /^\d+$/.test(x)
    const yNumeric = /^\d+$/.test(y)
    if (xNumeric && yNumeric) return Number(x) - Number(y)
    if (xNumeric) return -1
    if (yNumeric) return 1
    return x < y ? -1 : 1
  }
  return 0
}

function localized(value, path) {
  if (typeof value === 'string') return value
  if (isPlainObject(value) && typeof value.en === 'string' && value.en.trim() !== '') return value
  fail(`${path} must be a non-empty string or a localized object with en`)
}

function base64Icon(packageDir, iconFile, label) {
  const filename = join(packageDir, iconFile)
  if (!existsSync(filename)) fail(`${label}: icon file not found at ${filename}`)
  const bytes = readFileSync(filename)
  if (bytes.byteLength === 0) fail(`${label}: icon file is empty: ${filename}`)
  if (bytes.byteLength > MAX_INLINE_ICON_BYTES) {
    fail(`${label}: icon ${filename} is ${String(bytes.byteLength)} bytes; format 1 inline icons are limited to ${String(MAX_INLINE_ICON_BYTES)} bytes`)
  }
  const extension = iconFile.split('.').pop()?.toLowerCase()
  const mediaType = { svg: 'image/svg+xml', png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', webp: 'image/webp' }[extension]
  if (mediaType === undefined) fail(`${label}: unsupported icon extension ${JSON.stringify(iconFile)}; use svg, png, jpeg, or webp`)
  return `data:${mediaType};base64,${bytes.toString('base64')}`
}

function timestampOf(meta, name, version, override) {
  const perVersion = isPlainObject(meta.publishTimestamps) ? meta.publishTimestamps[`${name}@${version}`] : undefined
  const value = perVersion ?? override ?? meta.defaultPublishTimestamp
  if (!Number.isInteger(value) || value < 0 || value >= 1e11) {
    fail(`publishTimestamp for ${name}@${version} must be an integer number of Unix seconds in [0, 1e11), got ${JSON.stringify(value)}`)
  }
  return value
}

function deepEqual(left, right) {
  if (left === right) return true
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false
    return left.every((value, index) => deepEqual(value, right[index]))
  }
  if (!isPlainObject(left) || !isPlainObject(right)) return false
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  if (leftKeys.length !== rightKeys.length) return false
  return leftKeys.every((key) => Object.hasOwn(right, key) && deepEqual(left[key], right[key]))
}

const { values } = parseArgs({
  options: {
    'release-root': { type: 'string' },
    'publish-dir': { type: 'string' },
    timestamp: { type: 'string' },
    'allow-missing': { type: 'boolean', default: false },
    check: { type: 'boolean', default: false },
    quiet: { type: 'boolean', default: false },
  },
  strict: true,
})

const publishDir = resolve(values['publish-dir'] ?? resolve(SCRIPT_DIR, '..'))
const releaseRoot = resolve(values['release-root'] ?? resolve(SCRIPT_DIR, '..', '..'))
const metaFile = join(publishDir, 'scripts', 'market-index.meta.json')
const outputFile = join(publishDir, 'market-index.json')
const meta = readJson(metaFile, 'market index meta')
if (!isPlainObject(meta.index)) fail('meta.index must be an object')
if (!Array.isArray(meta.plugins) || meta.plugins.length === 0) fail('meta.plugins must be a non-empty array')

const previous = existsSync(outputFile) ? readJson(outputFile, 'existing market index') : undefined
const previousPlugins = new Map()
if (previous !== undefined) {
  if (previous.format !== 1) fail(`${outputFile}: existing file has format ${JSON.stringify(previous.format)}, expected 1`)
  if (!Array.isArray(previous.plugins)) fail(`${outputFile}: existing file has no plugins array`)
  for (const plugin of previous.plugins) {
    if (typeof plugin?.name !== 'string') fail(`${outputFile}: existing plugin entry has no name`)
    previousPlugins.set(plugin.name, plugin)
  }
}

for (const name of previousPlugins.keys()) {
  if (!meta.plugins.some((plugin) => plugin.dir === name)) {
    fail(`existing market-index.json lists ${JSON.stringify(name)} which scripts/market-index.meta.json does not describe; `
      + 'plugins are append-only, so restore its meta entry instead of dropping a published plugin')
  }
}

let timestampOverride
if (values.timestamp !== undefined) {
  timestampOverride = Number(values.timestamp)
  if (!Number.isInteger(timestampOverride) || timestampOverride < 0 || timestampOverride >= 1e11) {
    fail(`--timestamp must be an integer number of Unix seconds in [0, 1e11), got ${JSON.stringify(values.timestamp)}`)
  }
}

const generatedPlugins = []
const skipped = []
for (const pluginMeta of meta.plugins) {
  if (!isPlainObject(pluginMeta) || typeof pluginMeta.dir !== 'string') fail('each meta.plugins entry needs a string dir')
  const packageDir = join(releaseRoot, pluginMeta.dir)
  const packageFile = join(packageDir, 'package.json')
  if (!existsSync(packageFile)) {
    // A convention keeps the meta dir equal to the npm package name, so a published plugin
    // entry survives a partial local build instead of silently disappearing from the index.
    const preserved = previousPlugins.get(pluginMeta.dir)
    if (preserved !== undefined) {
      generatedPlugins.push({ plugin: preserved, version: String(preserved.versions?.[0]?.version ?? '?'), versions: preserved.versions?.length ?? 0, iconBytes: 0, preserved: true })
      continue
    }
    if (values['allow-missing']) {
      skipped.push(pluginMeta.dir)
      continue
    }
    fail(`staged package not found: ${packageFile} (build it first, or pass --allow-missing for a partial index)`)
  }
  const pkg = readJson(packageFile, `${pluginMeta.dir}/package.json`)
  if (pkg.name !== pluginMeta.dir) {
    fail(`${packageFile}: package name ${JSON.stringify(pkg.name)} must equal its meta.plugins dir ${JSON.stringify(pluginMeta.dir)}; the index directory and npm package name are kept identical`)
  }
  if (typeof pkg.name !== 'string' || pkg.name.trim() === '') fail(`${packageFile}: missing name`)
  if (typeof pkg.version !== 'string' || !SEMVER.test(pkg.version)) fail(`${packageFile}: version ${JSON.stringify(pkg.version)} is not an exact SemVer version`)
  const enginesDsh = pkg.engines?.dsh
  if (typeof enginesDsh !== 'string' || enginesDsh.trim() === '') fail(`${packageFile}: missing engines.dsh; the market index needs the same compatibility declaration`)
  if (enginesDsh.startsWith('workspace:')) fail(`${packageFile}: engines.dsh must not be a workspace: range`)

  const existing = previousPlugins.get(pkg.name)
  const existingVersions = Array.isArray(existing?.versions) ? existing.versions : []
  const versions = existingVersions.map((version) => {
    if (!isPlainObject(version) || typeof version.version !== 'string' || !SEMVER.test(version.version)) {
      fail(`${outputFile}: ${pkg.name} has a malformed existing version entry: ${JSON.stringify(version)}`)
    }
    return version
  })
  const current = versions.find((version) => version.version === pkg.version)
  if (current === undefined) {
    versions.push({
      version: pkg.version,
      publishTimestamp: timestampOf(meta, pkg.name, pkg.version, timestampOverride),
      source: { type: 'npm' },
      engines: { dsh: enginesDsh },
    })
  } else {
    // A published version keeps its original timestamp; its compatibility declaration follows the package.
    current.engines = { dsh: enginesDsh }
    current.source = { type: 'npm' }
  }
  versions.sort((left, right) => compareVersions(right.version, left.version))

  // Emergency rollback: withhold a published version from the recommendation without unpublishing it.
  const unlisted = Array.isArray(meta.unlistedVersions?.[pkg.name]) ? meta.unlistedVersions[pkg.name] : []
  for (const version of unlisted) {
    if (typeof version !== 'string' || !SEMVER.test(version)) {
      fail(`meta.unlistedVersions.${pkg.name} must list exact SemVer versions, got ${JSON.stringify(version)}`)
    }
    if (version === pkg.version) {
      fail(`meta.unlistedVersions.${pkg.name} withholds the staged package version ${pkg.version}; `
        + 'a package cannot be released while its own version is unlisted from the index')
    }
  }
  const listed = versions.filter((version) => !unlisted.includes(version.version))

  const packageKeywords = Array.isArray(pkg.keywords) ? pkg.keywords.filter((keyword) => typeof keyword === 'string') : []
  const marketKeywords = Array.isArray(pluginMeta.metadata?.keywords) ? pluginMeta.metadata.keywords.filter((keyword) => typeof keyword === 'string') : []
  const keywords = [...new Set([...packageKeywords, ...marketKeywords])]
  const plugin = {
    name: pkg.name,
    title: localized(pluginMeta.title, `meta.plugins[${pluginMeta.dir}].title`),
    description: localized(pluginMeta.description, `meta.plugins[${pluginMeta.dir}].description`),
    icon: base64Icon(packageDir, pluginMeta.iconFile ?? 'icon.svg', pkg.name),
    ...pluginMeta.author === undefined ? {} : { author: String(pluginMeta.author) },
    ...pluginMeta.homepage === undefined ? {} : { homepage: String(pluginMeta.homepage) },
    ...pluginMeta.repository === undefined ? {} : { repository: pluginMeta.repository },
    metadata: {
      category: pluginMeta.metadata?.category,
      keywords,
      labels: Array.isArray(pluginMeta.metadata?.labels) ? pluginMeta.metadata.labels : [],
    },
    versions: listed,
  }
  if (plugin.metadata.category === undefined) delete plugin.metadata.category
  generatedPlugins.push({ plugin, version: pkg.version, versions: listed.length, iconBytes: Buffer.byteLength(plugin.icon, 'utf8') })
}

const generated = {
  format: 1,
  ...meta.index,
  plugins: generatedPlugins.map(({ plugin }) => plugin),
}

const rendered = JSON.stringify(generated, undefined, 2) + '\n'

if (values.check) {
  if (!existsSync(outputFile)) fail(`${outputFile} does not exist; run scripts/build-market-index.mjs`)
  const currentDocument = readJson(outputFile, 'market-index.json')
  if (!deepEqual(currentDocument, generated)) {
    fail(`${outputFile} is stale; run: node scripts/build-market-index.mjs`)
  }
  if (!values.quiet) process.stdout.write(`market index up to date: ${outputFile}\n`)
} else {
  writeFileSync(outputFile, rendered, 'utf8')
  if (!values.quiet) {
    process.stdout.write(`wrote ${outputFile}\n`)
    for (const entry of generatedPlugins) {
      process.stdout.write(`  ${entry.plugin.name}@${entry.version}: ${String(entry.versions)} version(s), icon ${String(entry.iconBytes)} B\n`)
    }
    for (const dir of skipped) process.stdout.write(`  skipped (missing staging dir): ${dir}\n`)
    process.stdout.write('  reminder: versions are append-only; set the real publishTimestamp after npm publish\n')
  }
}
