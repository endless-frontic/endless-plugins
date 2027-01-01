#!/usr/bin/env node
/**
 * validate-release.mjs — pre-publish gate for the Endless DSH plugin release.
 *
 * Checks the staged packages (release/endless-memory, release/endless-math-physics)
 * and the plugin market index (release/publish/market-index.json) against the rules
 * this release process owns:
 *
 *  - package.json identity, compatibility, files whitelist, and bundle metadata;
 *  - the declared bundle patch exists and references the package;
 *  - shipped runtime files contain no `@local/` leftovers;
 *  - the skill bundle ships at least 34 authored SKILL.md files with name/description front matter,
 *    declares the optional `externalSkillDirs` external-pack bridge, and ships no
 *    `third_party/` or `_archive/` payload (the seven license-sensitive vendor-pack cards
 *    are not redistributed);
 *  - market-index.json is a valid DSH plugin market index **format 1** document (the
 *    structural rules mirror @deepseek-ai/dsh-plugin-market-index at DSH 0.2.2-rc.1);
 *  - the index lists exactly the staged packages, at their current versions, with the
 *    same engines.dsh range and the same icon bytes;
 *  - the declared engines.dsh range accepts/rejects the compatibility-matrix versions
 *    that this release promises.
 *
 * Nothing is installed, published, or written. Node >= 24, no npm dependencies.
 *
 * Usage:
 *   node scripts/validate-release.mjs
 *   node scripts/validate-release.mjs --release-root <dir> --publish-dir <dir>
 *   node scripts/validate-release.mjs --publish-only          (index repo / CI without staging dirs)
 *   node scripts/validate-release.mjs --require-staging       (missing staged package is a failure)
 *   node scripts/validate-release.mjs --strict-placeholders   (ENDLESS_ORG placeholders fail)
 *
 * Exit code: 0 when every check passes; 1 when any check fails; 2 on usage/IO errors.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const DEFAULT_PUBLISH_DIR = resolve(SCRIPT_DIR, '..')
const DEFAULT_RELEASE_ROOT = resolve(SCRIPT_DIR, '..', '..')

/** DSH runtime versions this release promises to support; kept in sync with docs/VERSIONING.md. */
const RECOMMENDED_DSH_RANGE = '>=0.2.1-rc.5 <0.3.0-0 || >=0.3.0-rc.1 <0.4.0-0 || >=0.4.0-rc.2 <0.5.0-0'
const COMPATIBILITY_MATRIX = {
  accepted: ['0.2.1-rc.5', '0.2.1', '0.2.2-rc.1', '0.2.2-rc.5', '0.2.2', '0.2.3-rc.1', '0.3.0-rc.1', '0.3.0-rc.5', '0.3.0', '0.3.1', '0.4.0-rc.2', '0.4.0'],
  rejected: ['0.1.9', '0.2.0', '0.2.1-rc.4', '0.4.0-alpha.1', '0.4.0-rc.1', '0.5.0-alpha.1', '0.5.0'],
}

/** Staged packages this release publishes. `dir` is also the expected npm package name. */
const PACKAGE_SPECS = [
  {
    kind: 'memory',
    dir: 'endless-memory',
    description: 'session long-horizon memory and reversible context pruning',
    requiredFiles: ['index.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'LICENSE', 'CHANGELOG.md'],
    requiredPatterns: ['lib/', 'prompts/', 'locale/'],
    forbiddenFileEntries: ['scripts/', 'tests/', 'test/', 'third_party/', '_archive/', 'node_modules/', '.git', '.scratch/'],
    privacyDisclosure: true,
  },
  {
    kind: 'skills',
    dir: 'endless-math-physics',
    description: 'self-organizing math/physics/Lean skill library',
    requiredFiles: ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'LICENSE', 'NOTICE', 'THIRD_PARTY.md', 'CHANGELOG.md'],
    requiredPatterns: ['lib/', 'plugins/', 'skills/', 'licenses/'],
    forbiddenFileEntries: ['scripts/', 'tests/', 'test/', 'third_party/', '_archive/', 'node_modules/', '.git', '.scratch/'],
    privacyDisclosure: false,
    // Licensing-safe design: 34 authored cards ship; the seven license-sensitive vendor-pack
    // cards are available only through the optional read-only externalSkillDirs bridge.
    minimumSkills: 34,
    externalPackBridge: true,
    licensingSafePayload: true,
  },
]

/** The maximum inline icon size of a format-1 index, in decoded bytes. */
const MAX_INLINE_ICON_BYTES = 32 * 1024
const MAX_PUBLISH_TIMESTAMP = 1e11
const PLACEHOLDER_ORG = 'ENDLESS_ORG'

const LANGUAGE_ID = /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/u
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/u
const PACKAGE_NAME_MAX_LENGTH = 214
const NUMERIC = '(?:0|[1-9]\\d*)'
const PRERELEASE_PART = `(?:${NUMERIC}|\\d*[a-zA-Z-][0-9a-zA-Z-]*)`
const SEMVER_SOURCE = `^${NUMERIC}\\.${NUMERIC}\\.${NUMERIC}(?:-${PRERELEASE_PART}(?:\\.${PRERELEASE_PART})*)?(?:\\+[0-9a-zA-Z-]+(?:\\.[0-9a-zA-Z-]+)*)?$`
const SEMVER = new RegExp(SEMVER_SOURCE, 'u')
const SEMVER_GROUPS = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/u
const COMMIT = /^[0-9a-f]{40}$/u
const PATH_SEGMENT = /^[A-Za-z0-9._@+-]+$/u
const DATA_ICON = /^data:(?:image\/svg\+xml|image\/png|image\/jpeg|image\/webp);base64,([A-Za-z0-9+/]*={0,2})$/u
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u

// ── result table ─────────────────────────────────────────────────────────────

const rows = []
let failed = 0
let passed = 0
let warned = 0
let skipped = 0

function add(area, check, status, detail) {
  rows.push({ area, check, status, detail })
  if (status === 'FAIL') failed += 1
  else if (status === 'PASS') passed += 1
  else if (status === 'WARN') warned += 1
  else if (status === 'SKIP') skipped += 1
}

function pass(area, check, detail = '') { add(area, check, 'PASS', detail) }
function fail(area, check, detail = '') { add(area, check, 'FAIL', detail) }
function warn(area, check, detail = '') { add(area, check, 'WARN', detail) }
function skip(area, check, detail = '') { add(area, check, 'SKIP', detail) }
function info(area, check, detail = '') { add(area, check, 'INFO', detail) }

// ── small helpers ────────────────────────────────────────────────────────────

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readJson(filename, area, label) {
  if (!existsSync(filename)) {
    fail(area, `${label} exists`, `missing file: ${filename}`)
    return undefined
  }
  let text
  try {
    text = readFileSync(filename, 'utf8')
  } catch (error) {
    fail(area, `${label} reads`, String(error))
    return undefined
  }
  try {
    return JSON.parse(text)
  } catch (error) {
    fail(area, `${label} parses as JSON`, `${filename}: ${String(error)}`)
    return undefined
  }
}

/** Read a text file, or return '' when it does not exist. */
function readTextIfExists(filename) {
  return existsSync(filename) ? readFileSync(filename, 'utf8') : ''
}

function trimSlash(path) {
  return path.replace(/[\\/]+$/u, '')
}

function countRowsWithStatus(status) {
  return rows.filter((row) => row.status === status).length
}

// ── SemVer (dependency-free mirror of the checks DSH performs) ──────────────

function parseVersion(text) {
  const match = SEMVER_GROUPS.exec(text)
  if (match === null) return undefined
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] === undefined ? [] : match[4].split('.'),
  }
}

function comparePrerelease(left, right) {
  if (left.length === 0 && right.length === 0) return 0
  if (left.length === 0) return 1
  if (right.length === 0) return -1
  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const a = left[index]
    const b = right[index]
    if (a === undefined) return -1
    if (b === undefined) return 1
    if (a === b) continue
    const aNumeric = /^\d+$/u.test(a)
    const bNumeric = /^\d+$/u.test(b)
    if (aNumeric && bNumeric) return Number(a) - Number(b)
    if (aNumeric) return -1
    if (bNumeric) return 1
    return a < b ? -1 : 1
  }
  return 0
}

function compareVersions(left, right) {
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] - right[key]
  }
  return comparePrerelease(left.prerelease, right.prerelease)
}

function makeVersion(major, minor, patch, prerelease = []) {
  return { major, minor, patch, prerelease }
}

/** One comparator of a desugared range; an empty comparator list means `*`. */
function comparator(op, version) {
  return { op, version }
}

function parsePartial(text) {
  const match = /^(?:v)?(0|[1-9]\d*|[xX*])(?:\.(0|[1-9]\d*|[xX*]))?(?:\.(0|[1-9]\d*|[xX*]))?(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/u.exec(text)
  if (match === null) return undefined
  const wildcard = (part) => part === undefined || part === 'x' || part === 'X' || part === '*'
  const numeric = (part) => (wildcard(part) ? undefined : Number(part))
  const major = numeric(match[1])
  const minor = numeric(match[2])
  const patch = numeric(match[3])
  const prerelease = match[4] === undefined ? [] : match[4].split('.')
  return {
    major: major === undefined ? undefined : major,
    minor: minor === undefined || wildcard(match[2]) ? undefined : minor,
    patch: patch === undefined || wildcard(match[3]) ? undefined : patch,
    prerelease,
    xMajor: major === undefined,
    xMinor: major === undefined || wildcard(match[2]),
    xPatch: major === undefined || wildcard(match[2]) || wildcard(match[3]),
  }
}

/** Lower the upper boundary to `<next-0` the way semver's includePrerelease X-ranges do. */
function upperExclusive(major, minor, patch) {
  return [comparator('<', makeVersion(major, minor, patch, ['0']))]
}

function nextMinor(major, minor) {
  return [comparator('>=', makeVersion(major, minor, 0)), comparator('<', makeVersion(major, minor + 1, 0, ['0']))]
}

/** Desugar one comparator token for includePrerelease = true, mirroring semver 7 validRange. */
function desugarToken(token) {
  const match = /^(>=|<=|>|<|=|\^|~>|~)?(.*)$/u.exec(token)
  const op = match[1] ?? '='
  const partial = parsePartial(match[2])
  if (partial === undefined) throw new Error(`invalid comparator ${JSON.stringify(token)}`)
  if (partial.xMajor) return []
  const { major } = partial
  const minor = partial.xMinor ? undefined : partial.minor
  const patch = partial.xPatch ? undefined : partial.patch
  if (op === '^') {
    if (minor === undefined) return [comparator('>=', makeVersion(major, 0, 0, major === 0 ? ['0'] : [])), comparator('<', makeVersion(major + 1, 0, 0, ['0']))]
    if (patch === undefined) {
      return major === 0
        ? [comparator('>=', makeVersion(0, minor, 0, ['0'])), comparator('<', makeVersion(0, minor + 1, 0, ['0']))]
        : [comparator('>=', makeVersion(major, minor, 0)), comparator('<', makeVersion(major + 1, 0, 0, ['0']))]
    }
    const lower = major === 0 ? makeVersion(0, minor, patch, [...partial.prerelease, ...(partial.prerelease.length === 0 ? ['0'] : [])]) : makeVersion(major, minor, patch, partial.prerelease)
    const upper = major === 0
      ? minor === 0
        ? makeVersion(0, 0, patch + 1, ['0'])
        : makeVersion(0, minor + 1, 0, ['0'])
      : makeVersion(major + 1, 0, 0, ['0'])
    return [comparator('>=', lower), comparator('<', upper)]
  }
  if (op === '~' || op === '~>') {
    if (minor === undefined) return [comparator('>=', makeVersion(major, 0, 0)), comparator('<', makeVersion(major + 1, 0, 0, ['0']))]
    return [comparator('>=', makeVersion(major, minor, patch ?? 0, partial.prerelease)), comparator('<', makeVersion(major, minor + 1, 0, ['0']))]
  }
  if (op === '>=') {
    if (patch === undefined) return [comparator('>=', makeVersion(major, minor ?? 0, 0, ['0']))]
    return [comparator('>=', makeVersion(major, minor, patch, partial.prerelease))]
  }
  if (op === '>') {
    if (minor === undefined) return [comparator('>=', makeVersion(major + 1, 0, 0, ['0']))]
    if (patch === undefined) return [comparator('>=', makeVersion(major, minor + 1, 0, ['0']))]
    return [comparator('>', makeVersion(major, minor, patch, partial.prerelease))]
  }
  if (op === '<') {
    if (patch === undefined) return [comparator('<', makeVersion(major, minor ?? 0, 0, ['0']))]
    return [comparator('<', makeVersion(major, minor, patch, partial.prerelease))]
  }
  if (op === '<=') {
    if (minor === undefined) return upperExclusive(major + 1, 0, 0)
    if (patch === undefined) return upperExclusive(major, minor + 1, 0)
    return [comparator('<=', makeVersion(major, minor, patch, partial.prerelease))]
  }
  // '=' with full or partial version
  if (patch === undefined) return minor === undefined ? [comparator('>=', makeVersion(major, 0, 0, ['0'])), ...upperExclusive(major + 1, 0, 0)] : nextMinor(major, minor)
  return [comparator('=', makeVersion(major, minor, patch, partial.prerelease))]
}

/** Parse a SemVer range into OR-ed comparator sets, or throw for an invalid range. */
function parseRange(range) {
  const text = range.trim()
  if (text === '' || text === '*') return [[]]
  const sets = []
  for (const setText of text.split('||')) {
    const set = setText.trim()
    if (set === '') { sets.push([]); continue }
    const hyphen = /^(\S+)\s+-\s+(\S+)$/u.exec(set)
    if (hyphen !== null) {
      const lower = parsePartial(hyphen[1])
      const upper = parsePartial(hyphen[2])
      if (lower === undefined || upper === undefined || lower.xMajor || upper.xMajor) throw new Error(`invalid hyphen range ${JSON.stringify(set)}`)
      const comparatorsOut = []
      if (!lower.xPatch) comparatorsOut.push(comparator('>=', makeVersion(lower.major, lower.minor, lower.patch, lower.prerelease.length === 0 ? ['0'] : lower.prerelease)))
      else if (!lower.xMinor) comparatorsOut.push(comparator('>=', makeVersion(lower.major, lower.minor, 0, ['0'])))
      else comparatorsOut.push(comparator('>=', makeVersion(lower.major, 0, 0, ['0'])))
      if (!upper.xPatch) {
        comparatorsOut.push(comparator('<', makeVersion(upper.major, upper.minor, upper.patch + 1, ['0'])))
      } else if (!upper.xMinor) {
        comparatorsOut.push(comparator('<', makeVersion(upper.major, upper.minor + 1, 0, ['0'])))
      } else {
        comparatorsOut.push(comparator('<', makeVersion(upper.major + 1, 0, 0, ['0'])))
      }
      sets.push(comparatorsOut)
      continue
    }
    const tokens = set.split(/\s+/u).filter((token) => token !== '')
    const comparatorsOut = []
    for (let index = 0; index < tokens.length; index += 1) {
      let token = tokens[index]
      if (/^(?:>=|<=|>|<|=|\^|~>|~)$/u.test(token)) token += tokens[(index += 1)] ?? ''
      comparatorsOut.push(...desugarToken(token))
    }
    sets.push(comparatorsOut)
  }
  return sets
}

function isSemverRange(range) {
  try {
    parseRange(range)
    return true
  } catch {
    return false
  }
}

function satisfies(versionText, range) {
  const version = parseVersion(versionText)
  if (version === undefined) return false
  const sets = parseRange(range)
  return sets.some((comparators) => comparators.every(({ op, version: bound }) => {
    const order = compareVersions(version, bound)
    switch (op) {
      case '<': return order < 0
      case '<=': return order <= 0
      case '>': return order > 0
      case '>=': return order >= 0
      case '=': return order === 0
      default: return false
    }
  }))
}

/** Range validity plus the documented includePrerelease compatibility matrix. */
function validateRange(area, check, range) {
  if (typeof range !== 'string' || range.trim() === '') {
    fail(area, check, 'missing or empty SemVer range')
    return false
  }
  if (range.trim().startsWith('workspace:')) {
    fail(area, check, `a workspace: range is not publishable: ${range}`)
    return false
  }
  if (!isSemverRange(range)) {
    fail(area, check, `not a SemVer range: ${JSON.stringify(range)}`)
    return false
  }
  const wrongAccepted = COMPATIBILITY_MATRIX.accepted.filter((version) => !satisfies(version, range))
  const wrongRejected = COMPATIBILITY_MATRIX.rejected.filter((version) => satisfies(version, range))
  if (wrongAccepted.length > 0 || wrongRejected.length > 0) {
    fail(area, check, `range ${range} does not match docs/VERSIONING.md: should accept ${COMPATIBILITY_MATRIX.accepted.join(', ')}`
      + ` and reject ${COMPATIBILITY_MATRIX.rejected.join(', ')}; unexpectedly rejects [${wrongAccepted.join(', ')}] and accepts [${wrongRejected.join(', ')}]`)
    return true
  }
  pass(area, check, `${range} accepts the documented 0.2.x/0.3.x/0.4.x matrix and rejects 0.1.x / 0.5.x (includePrerelease semantics)`)
  return true
}

// ── format-1 value readers (mirror @deepseek-ai/dsh-plugin-market-index) ────

function jsonify(value) {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function fakeAt(value, path, reason) {
  throw new Error(`${path} ${reason}`)
}

function stringAt(value, path) {
  if (typeof value !== 'string' || value.trim() === '') fakeAt(value, path, 'must be a string with a non-whitespace character')
  return value
}

function objectAt(value, path) {
  if (!isPlainObject(value)) fakeAt(value, path, 'must be an object')
  return value
}

function localizedText(value, path) {
  if (typeof value === 'string') return stringAt(value, path)
  const object = objectAt(value, path)
  let hasEnglish = false
  for (const [language, member] of Object.entries(object)) {
    if (!LANGUAGE_ID.test(language)) fakeAt(member, `${path}.${language}`, 'must be keyed by a lowercase language id')
    stringAt(member, `${path}.${language}`)
    if (language === 'en') hasEnglish = true
  }
  if (!hasEnglish) fakeAt(object, path, 'must contain en')
  return object
}

function httpUrlAt(value, path, protocols) {
  const text = stringAt(value, path)
  let url
  try {
    url = new URL(text)
  } catch {
    fakeAt(value, path, 'must be an absolute URL')
  }
  if (!protocols.includes(url.protocol)) fakeAt(value, path, `must use ${protocols.join(' or ')}`)
  if (url.username !== '' || url.password !== '') fakeAt(value, path, 'must not contain credentials')
  if (url.href.includes('?') || url.href.includes('#')) fakeAt(value, path, 'must not contain a query or fragment')
  return url
}

function homepageUrlAt(value, path) {
  const text = stringAt(value, path)
  let url
  try {
    url = new URL(text)
  } catch {
    fakeAt(value, path, 'must be an absolute URL')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') fakeAt(value, path, 'must use https: or http:')
  return text
}

function packageNameAt(value, path) {
  const name = stringAt(value, path)
  if (name.length > PACKAGE_NAME_MAX_LENGTH || !PACKAGE_NAME.test(name)) fakeAt(value, path, 'must be a valid npm package name')
  return name
}

function packagePathAt(value, path) {
  const text = stringAt(value, path)
  if (text.split('/').some((segment) => segment === '.' || segment === '..' || !PATH_SEGMENT.test(segment))) {
    fakeAt(value, path, 'must be a relative directory of letters, digits, and ._@+- segments without . or ..')
  }
  return text
}

function versionSourceAt(value, path) {
  const object = objectAt(value, path)
  if (object.type === 'npm') {
    if (object.registry !== undefined) httpUrlAt(object.registry, `${path}.registry`, ['https:', 'http:'])
    return { type: 'npm' }
  }
  if (object.type === 'git') {
    const commit = stringAt(object.commit, `${path}.commit`)
    if (!COMMIT.test(commit)) fakeAt(commit, `${path}.commit`, 'must be a lowercase 40-hex-digit commit SHA')
    const url = httpUrlAt(object.url, `${path}.url`, ['https:'])
    if (url.href !== object.url) fakeAt(object.url, `${path}.url`, 'must be a canonical URL')
    if (!/^(?:\/[^/]+){2,}$/u.test(url.pathname)) fakeAt(object.url, `${path}.url`, 'must name a repository with at least two path segments')
    if (/\.(?:tgz|tar\.gz)$/iu.test(url.pathname)) fakeAt(object.url, `${path}.url`, 'must name a repository, not a tarball')
    if (object.path !== undefined) packagePathAt(object.path, `${path}.path`)
    return { type: 'git' }
  }
  return fakeAt(object.type, `${path}.type`, 'must be "npm" or "git"')
}

function dataIconBytes(payload) {
  return payload.length / 4 * 3 - (payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0)
}

// ── package checks ───────────────────────────────────────────────────────────

function checkRepository(area, pkg) {
  const repository = pkg.repository
  if (repository === undefined) {
    fail(area, 'package.json repository', 'missing; npm and the market index both display it')
    return
  }
  const url = typeof repository === 'string' ? repository : repository?.url
  if (typeof url !== 'string' || url.trim() === '') {
    fail(area, 'package.json repository', `expected a string or { url }: ${jsonify(repository)}`)
    return
  }
  // npm records HTTPS repository URLs either plainly or with the `git+https:` prefix.
  const normalized = url.startsWith('git+') ? url.slice('git+'.length) : url
  let parsed
  try {
    parsed = new URL(normalized)
  } catch {
    fail(area, 'package.json repository', `not an absolute URL: ${jsonify(url)}`)
    return
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    fail(area, 'package.json repository', `must use https: or http: (got ${parsed.protocol})`)
    return
  }
  pass(area, 'package.json repository', url)
}

/** One warning row for every organization/contact placeholder left in the staged package. */
function checkPlaceholders(area, pkg, packageDir, options) {
  const candidates = new Set([
    'package.json',
    'README.md',
    'SECURITY.md',
    'PROFILE.md',
    'THIRD_PARTY.md',
    'NOTICE',
    'CHANGELOG.md',
    'cordis.patch.yml',
  ])
  for (const file of collectRuntimeFiles(packageDir)) candidates.add(file.slice(packageDir.length + 1).split(sep).join('/'))
  const offenders = []
  for (const relative of candidates) {
    const filename = join(packageDir, relative)
    if (!existsSync(filename)) continue
    try {
      if (readFileSync(filename, 'utf8').includes(PLACEHOLDER_ORG)) offenders.push(relative)
    } catch {
      // Unreadable optional file: other checks own that failure.
    }
  }
  // The author display field is a manifest value, not a file.
  if (typeof pkg.author === 'string' && pkg.author.includes(PLACEHOLDER_ORG) && !offenders.includes('package.json')) offenders.push('package.json')
  if (offenders.length === 0) {
    pass(area, 'no organization placeholders', `no ${PLACEHOLDER_ORG} left in the shipped package`)
  } else if (options.strictPlaceholders) {
    fail(area, 'no organization placeholders', `replace ${PLACEHOLDER_ORG} in: ${offenders.slice(0, 5).join(', ')}${offenders.length > 5 ? ` (+${String(offenders.length - 5)} more)` : ''}`)
  } else {
    warn(area, 'no organization placeholders', `replace ${PLACEHOLDER_ORG} in: ${offenders.slice(0, 5).join(', ')}${offenders.length > 5 ? ` (+${String(offenders.length - 5)} more)` : ''}`)
  }
}

function checkFilesWhitelist(area, spec, pkg, packageDir) {
  const files = pkg.files
  if (!Array.isArray(files) || files.length === 0) {
    fail(area, 'package.json files whitelist', 'missing or empty; npm would ship every non-ignored file')
    return
  }
  for (const forbidden of spec.forbiddenFileEntries) {
    if (files.some((entry) => typeof entry === 'string' && (trimSlash(entry) === trimSlash(forbidden) || entry.startsWith(forbidden)))) {
      fail(area, 'package.json files whitelist', `must not ship ${forbidden} (development-only content)`)
    }
  }
  const covers = (required) => files.some((entry) => typeof entry === 'string' && (
    entry === required
    || entry === `${required}/*`
    || entry === `${trimSlash(required)}/**`
    || entry === `${trimSlash(required)}/`
  ))
  for (const required of spec.requiredFiles) {
    if (covers(required)) pass(area, `files whitelist includes ${required}`)
    else fail(area, `files whitelist includes ${required}`, `add ${JSON.stringify(required)} to package.json files`)
    if (!existsSync(join(packageDir, required))) fail(area, `runtime file exists: ${required}`, `missing ${join(packageDir, required)}`)
  }
  for (const pattern of spec.requiredPatterns) {
    if (files.some((entry) => typeof entry === 'string' && entry.startsWith(pattern))) pass(area, `files whitelist covers ${pattern}`)
    else fail(area, `files whitelist covers ${pattern}`, `add a ${pattern}* entry to package.json files`)
  }
  for (const entry of files) {
    if (typeof entry !== 'string' || entry.trim() === '') {
      fail(area, 'package.json files entries', `non-string entry: ${jsonify(entry)}`)
      continue
    }
    if (entry.startsWith('!')) fail(area, 'package.json files entries', `negated files entries are confusing for a release package: ${entry}`)
  }
}

function collectRuntimeFiles(packageDir) {
  const skipDirs = new Set(['node_modules', '.git', '.scratch', '_archive', 'third_party', 'scripts', 'tests', 'test', '.github'])
  const extensions = new Set(['.js', '.mjs', '.cjs', '.json', '.yml', '.yaml'])
  const found = []
  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name.startsWith('.') && entry.name !== '.') continue
      const path = join(directory, entry.name)
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) walk(path)
      } else if (extensions.has(extname(entry.name).toLowerCase())) {
        found.push(path)
      }
    }
  }
  walk(packageDir)
  return found
}

function checkLocalLeftovers(area, packageDir) {
  const offenders = []
  for (const file of collectRuntimeFiles(packageDir)) {
    let text
    try {
      text = readFileSync(file, 'utf8')
    } catch {
      continue
    }
    if (text.includes('@local/')) offenders.push(file)
  }
  if (offenders.length === 0) {
    pass(area, 'no @local/ references in shipped runtime files')
  } else {
    fail(area, 'no @local/ references in shipped runtime files', `found in: ${offenders.slice(0, 5).join(', ')}${offenders.length > 5 ? ` (+${String(offenders.length - 5)} more)` : ''}`)
  }
}

function checkPatch(area, spec, pkg, packageDir) {
  const declared = pkg.dsh?.bundle?.patch
  if (declared === undefined) {
    fail(area, 'package.json dsh.bundle.patch', 'missing; DSH would install the package as a plain dependency, not a bundle layer')
    return
  }
  const patches = Array.isArray(declared) ? declared : [declared]
  if (patches.length === 0 || patches.some((patch) => typeof patch !== 'string' || patch.trim() === '')) {
    fail(area, 'package.json dsh.bundle.patch', `expected one path or a non-empty path list: ${jsonify(declared)}`)
    return
  }
  for (const patch of patches) {
    const filename = resolve(packageDir, patch)
    if (!existsSync(filename)) {
      fail(area, `declared patch file exists: ${patch}`, `missing ${filename}`)
      continue
    }
    let text
    try {
      text = readFileSync(filename, 'utf8')
    } catch (error) {
      fail(area, `declared patch file reads: ${patch}`, String(error))
      continue
    }
    if (text.trim() === '') {
      fail(area, `declared patch file is non-empty: ${patch}`, 'the patch file is empty')
      continue
    }
    pass(area, `declared patch file is non-empty: ${patch}`)
    if (!text.includes(pkg.name)) {
      fail(area, `patch references ${pkg.name}`, `${patch} never names the package, so the bundle would insert no row for it`)
    } else {
      pass(area, `patch references ${pkg.name}`)
    }
    if (!/(?:^|\n)\s*-\s*(?:insert|override|id:)/u.test(text)) {
      warn(area, `patch looks like a bundle layer: ${patch}`, 'no insert/override/id entry found; check the YAML structure')
    }
  }
}

function checkEngines(area, pkg) {
  const engines = pkg.engines
  if (!isPlainObject(engines)) {
    fail(area, 'package.json engines.dsh', 'missing; DSH compatibility checks need it')
    return
  }
  const dsh = engines.dsh
  if (dsh === undefined) {
    fail(area, 'package.json engines.dsh', 'missing; without it DSH falls back to @deepseek-ai/dsh* peer ranges')
    return
  }
  const valid = validateRange(area, 'package.json engines.dsh compatibility', dsh)
  if (valid && dsh !== RECOMMENDED_DSH_RANGE) {
    warn(area, 'package.json engines.dsh policy', `is ${JSON.stringify(dsh)} but this release documents ${JSON.stringify(RECOMMENDED_DSH_RANGE)}; update docs/VERSIONING.md if the change is intended`)
  }
  if (engines.node !== undefined && !isSemverRange(String(engines.node))) {
    fail(area, 'package.json engines.node', `not a SemVer range: ${jsonify(engines.node)}`)
  } else if (engines.node === undefined) {
    warn(area, 'package.json engines.node', 'missing; document the supported Node.js version')
  } else {
    pass(area, 'package.json engines.node', String(engines.node))
  }
}

function checkClientManifest(area, spec, pkg, packageDir) {
  const client = pkg.dsh?.client
  if (spec.kind === 'skills') {
    if (client === undefined) {
      fail(area, 'package.json dsh.client', 'missing; the skill panel is a Web client plugin')
      return
    }
    if (client.platform !== 'web') fail(area, 'package.json dsh.client.platform', `expected web, got ${jsonify(client.platform)}`)
    else pass(area, 'package.json dsh.client.platform', 'web')
    if (typeof client.immediately !== 'boolean') warn(area, 'package.json dsh.client.immediately', 'missing boolean; defaults to the shared application batch')
    if (!Array.isArray(client.inject)) warn(area, 'package.json dsh.client.inject', 'missing inject list; check what the client bundle imports')
    if (!existsSync(join(packageDir, 'client.js'))) fail(area, 'client entry exists', 'dsh.client is declared but client.js is absent')
  } else if (client !== undefined) {
    warn(area, 'package.json dsh.client', 'declared for the memory bundle, which ships no client entry')
  } else {
    pass(area, 'package.json dsh.client', 'absent (host-only bundle)')
  }
}

function parseSkillFrontMatter(text) {
  const normalized = text.replace(/^\uFEFF/u, '')
  if (!normalized.startsWith('---')) return undefined
  const end = normalized.indexOf('\n---', 3)
  if (end === -1) return undefined
  const block = normalized.slice(3, end)
  const fields = {}
  let pendingKey
  for (const line of block.split(/\r?\n/u)) {
    const match = /^([A-Za-z_][\w-]*):\s*(.*)$/u.exec(line)
    if (match !== null) {
      pendingKey = match[1]
      fields[pendingKey] = match[2].trim()
    } else if (pendingKey !== undefined && /^\s+/u.test(line)) {
      fields[pendingKey] += ` ${line.trim()}`
    }
  }
  return fields
}

function checkSkills(area, spec, packageDir) {
  if (spec.minimumSkills === undefined) return
  const skillsDir = join(packageDir, 'skills')
  if (!existsSync(skillsDir)) {
    fail(area, 'skills directory', `missing ${skillsDir}`)
    return
  }
  const skillFiles = []
  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name === 'SKILL.md') skillFiles.push(path)
    }
  }
  walk(skillsDir)
  if (skillFiles.length >= spec.minimumSkills) {
    pass(area, 'bundled skill count', `${String(skillFiles.length)} SKILL.md files (minimum ${String(spec.minimumSkills)}, no vendor-pack cards bundled)`)
  } else {
    fail(area, 'bundled skill count', `${String(skillFiles.length)} SKILL.md files; expected at least ${String(spec.minimumSkills)} authored cards`)
  }
  const broken = []
  for (const file of skillFiles) {
    const fields = parseSkillFrontMatter(readFileSync(file, 'utf8'))
    if (fields === undefined || fields.name === undefined || fields.name === '' || fields.description === undefined || fields.description === '') {
      broken.push(file)
    }
  }
  if (broken.length === 0) pass(area, 'skill front matter', `every SKILL.md declares name and description`)
  else fail(area, 'skill front matter', `missing name/description front matter in: ${broken.slice(0, 5).join(', ')}${broken.length > 5 ? ` (+${String(broken.length - 5)} more)` : ''}`)
}

/** The optional read-only bridge to a pack the package must not redistribute. */
function checkExternalPackBridge(area, packageDir) {
  const readme = readTextIfExists(join(packageDir, 'README.md'))
  if (readme.includes('externalSkillDirs')) pass(area, 'README externalSkillDirs bridge', 'documents the optional external pack config')
  else fail(area, 'README externalSkillDirs bridge', 'README must document the externalSkillDirs config for the non-bundled pack')
  if (/external[^\n]{0,60}pack/iu.test(readme) && /(?:not bundled|not redistributed|externally installed|separately installed)/iu.test(readme)) {
    pass(area, 'README external pack licensing note', 'states the pack is not bundled and is externally supplied')
  } else {
    warn(area, 'README external pack licensing note', 'expected the README to state that the external pack is not bundled and is supplied by its owner')
  }
  const implementation = collectRuntimeFiles(packageDir)
    .filter((file) => file.endsWith('.js'))
    .some((file) => readTextIfExists(file).includes('externalSkillDirs'))
  if (implementation) pass(area, 'externalSkillDirs implementation', 'skill plugin reads the config key')
  else fail(area, 'externalSkillDirs implementation', 'no shipped JavaScript file reads externalSkillDirs')
  const thirdParty = readTextIfExists(join(packageDir, 'THIRD_PARTY.md'))
  if (/(?:not bundled|not redistributed|not distributed)/iu.test(thirdParty) && /licen[cs]e/iu.test(thirdParty)) {
    pass(area, 'THIRD_PARTY licensing rationale', 'records provenance and the non-redistributed pack')
  } else {
    warn(area, 'THIRD_PARTY licensing rationale', 'expected THIRD_PARTY.md to name the non-redistributed pack and its license position')
  }
}

/** The licensing-safe payload: no vendor snapshot and no archived material ships; required license texts do. */
function checkLicensingSafePayload(area, packageDir) {
  for (const dirName of ['third_party', '_archive']) {
    if (existsSync(join(packageDir, dirName))) {
      fail(area, `no ${dirName}/ payload`, `the staged package must not contain ${dirName}/; keep audit-only material outside the publishable tree (release/_private/)`)
    } else {
      pass(area, `no ${dirName}/ payload`, 'absent from the staged package')
    }
  }
  const licensesDir = join(packageDir, 'licenses')
  if (!existsSync(licensesDir)) {
    fail(area, 'license texts shipped', 'missing licenses/ directory with the upstream license texts required for redistributed skill content')
    return
  }
  const texts = readdirSync(licensesDir).filter((name) => /\.(?:txt|md)$/iu.test(name))
  if (texts.length > 0) pass(area, 'license texts shipped', `${String(texts.length)} upstream license text(s) under licenses/`)
  else fail(area, 'license texts shipped', 'licenses/ contains no license text')
}

function checkPackage(spec, releaseRoot, options) {
  const area = `package:${spec.dir}`
  const packageDir = join(releaseRoot, spec.dir)
  const packageFile = join(packageDir, 'package.json')
  if (!existsSync(packageFile)) {
    skip(area, 'staged package directory', `not built yet: ${packageDir} (pending)`)
    return undefined
  }
  pass(area, 'staged package directory', packageDir)
  const pkg = readJson(packageFile, area, 'package.json')
  if (pkg === undefined) return undefined

  if (pkg.name === spec.dir) pass(area, 'package name', spec.dir)
  else fail(area, 'package name', `expected ${JSON.stringify(spec.dir)}, got ${jsonify(pkg.name)}`)
  if (typeof pkg.version === 'string' && SEMVER.test(pkg.version)) pass(area, 'package version', pkg.version)
  else fail(area, 'package version', `not an exact SemVer version: ${jsonify(pkg.version)}`)
  if (typeof pkg.description === 'string' && pkg.description.trim() !== '') pass(area, 'package description', `${pkg.description.length} characters`)
  else fail(area, 'package description', 'missing; the market index and npm both display it')
  if (typeof pkg.license === 'string' && pkg.license.trim() !== '') pass(area, 'package license', pkg.license)
  else fail(area, 'package license', 'missing SPDX license identifier')
  if (pkg.private === true) fail(area, 'package is not private', 'private: true blocks npm publish')
  else pass(area, 'package is not private', 'publishable')
  if (pkg.publishConfig?.access === 'public') pass(area, 'publishConfig.access', 'public')
  else fail(area, 'publishConfig.access', 'must be "public" for a scoped or first-time public package')
  if (Array.isArray(pkg.keywords) && pkg.keywords.length > 0) pass(area, 'package keywords', `${String(pkg.keywords.length)} keywords`)
  else warn(area, 'package keywords', 'missing; discovery in the market index depends on them')
  if (pkg.type !== 'module') warn(area, 'package type', `expected "module", got ${jsonify(pkg.type)}`)
  if (pkg.dependencies !== undefined && Object.keys(pkg.dependencies).length > 0) {
    warn(area, 'runtime dependencies', `expected none, found ${jsonify(Object.keys(pkg.dependencies))}`)
  } else {
    pass(area, 'runtime dependencies', 'none')
  }
  checkRepository(area, pkg)
  checkEngines(area, pkg)
  checkFilesWhitelist(area, spec, pkg, packageDir)
  checkPatch(area, spec, pkg, packageDir)
  checkLocalLeftovers(area, packageDir)
  checkClientManifest(area, spec, pkg, packageDir)
  checkSkills(area, spec, packageDir)
  if (spec.externalPackBridge) checkExternalPackBridge(area, packageDir)
  if (spec.licensingSafePayload) checkLicensingSafePayload(area, packageDir)
  checkPlaceholders(area, pkg, packageDir, options)

  const homepage = pkg.homepage
  if (typeof homepage === 'string' && /^https?:\/\//u.test(homepage)) {
    pass(area, 'package.json homepage', homepage)
  } else {
    warn(area, 'package.json homepage', 'missing; the market index entry borrows it for its plugin page link')
  }
  if (pkg.bugs === undefined) warn(area, 'package.json bugs', 'missing issue tracker URL')

  if (spec.privacyDisclosure) {
    const readmeFile = join(packageDir, 'README.md')
    const readme = existsSync(readmeFile) ? readFileSync(readmeFile, 'utf8') : ''
    if (/privacy|Privacy/u.test(readme) && /model provider|模型/u.test(readme)) pass(area, 'README privacy disclosure', 'names the model-provider data flow')
    else warn(area, 'README privacy disclosure', 'expected a privacy section that names the model-provider data flow')
  }
  if (spec.kind === 'skills') {
    const readmeFile = join(packageDir, 'README.md')
    const readme = existsSync(readmeFile) ? readFileSync(readmeFile, 'utf8') : ''
    if (/\b34\b/u.test(readme)) pass(area, 'README skill count', 'mentions the 34 authored bundled skills')
    else warn(area, 'README skill count', 'expected the README to state the 34-skill bundled inventory')
    if (/human|review|approval|人工|确认/iu.test(readme)) pass(area, 'README evolution approval', 'documents the human approval step')
    else warn(area, 'README evolution approval', 'expected the README to document human approval of evolution proposals')
  }

  return {
    name: pkg.name,
    version: pkg.version,
    enginesDsh: pkg.engines?.dsh,
    iconFile: join(packageDir, 'icon.svg'),
  }
}

// ── market index checks (mirror @deepseek-ai/dsh-plugin-market-index) ───────

const INDEX_KEYS = new Set(['format', 'title', 'description', 'metadata', 'plugins'])
const PLUGIN_KEYS = new Set(['name', 'title', 'description', 'icon', 'author', 'homepage', 'repository', 'metadata', 'versions'])
const VERSION_KEYS = new Set(['version', 'publishTimestamp', 'source', 'engines'])

function checkDeclarations(area, check, value) {
  if (value === undefined) {
    pass(area, check, 'absent (defaults to {})')
    return {}
  }
  let declarations
  try {
    declarations = {}
    for (const [id, member] of Object.entries(objectAt(value, `$.metadata.${check.slice('market index metadata.'.length)}`))) {
      if (id === '') throw new Error('must not declare an empty id')
      objectAt(member, 'declaration')
      localizedText(member.title, 'title')
      declarations[id] = member
    }
    pass(area, check, `${String(Object.keys(declarations).length)} declared`)
    return declarations
  } catch (error) {
    fail(area, check, String(error))
    return {}
  }
}

function validateMarketIndex(publishDir, expectedPackages, options, meta) {
  const area = 'market-index'
  const filename = join(publishDir, 'market-index.json')
  const document = readJson(filename, area, 'market-index.json')
  if (document === undefined) return undefined

  if (document.format === 1) pass(area, 'format', '1')
  else fail(area, 'format', `must be the number 1, got ${jsonify(document.format)}`)

  for (const key of Object.keys(document)) {
    if (!INDEX_KEYS.has(key)) warn(area, 'unknown top-level members', `format 1 ignores ${JSON.stringify(key)}; remove it or move it into a documented member`)
  }
  try {
    localizedText(document.title, '$.title')
    pass(area, 'title', 'localized text with en')
  } catch (error) {
    fail(area, 'title', String(error))
  }
  if (document.description !== undefined) {
    try {
      localizedText(document.description, '$.description')
      pass(area, 'description', 'localized text with en')
    } catch (error) {
      fail(area, 'description', String(error))
    }
  }
  const categories = checkDeclarations(area, 'market index metadata.categories', document.metadata?.categories)
  const labels = checkDeclarations(area, 'market index metadata.labels', document.metadata?.labels)
  let sortKeys = {}
  try {
    if (document.metadata?.sortKeys === undefined) pass(area, 'market index metadata.sortKeys', 'absent (defaults to {})')
    else {
      for (const [id, member] of Object.entries(objectAt(document.metadata.sortKeys, '$.metadata.sortKeys'))) {
        if (id === '') throw new Error('must not declare an empty id')
        localizedText(objectAt(member, 'sort key declaration').title, `$.metadata.sortKeys.${id}.title`)
        if (member.order !== 'asc' && member.order !== 'desc') throw new Error(`$.metadata.sortKeys.${id}.order must be "asc" or "desc"`)
        sortKeys[id] = member
      }
      pass(area, 'market index metadata.sortKeys', `${String(Object.keys(sortKeys).length)} declared`)
    }
  } catch (error) {
    fail(area, 'market index metadata.sortKeys', String(error))
    sortKeys = {}
  }

  const plugins = Array.isArray(document.plugins) ? document.plugins : undefined
  if (plugins === undefined) {
    fail(area, 'plugins array', 'missing')
    return undefined
  }
  pass(area, 'plugins array', `${String(plugins.length)} entries`)

  const seenNames = new Set()
  const parsedPlugins = []
  for (const [index, plugin] of plugins.entries()) {
    const at = `$.plugins[${String(index)}]`
    const pluginArea = `market-index:${isPlainObject(plugin) && typeof plugin.name === 'string' ? plugin.name : `#${String(index)}`}`
    if (!isPlainObject(plugin)) {
      fail(area, `${at} plugin object`, 'must be an object')
      continue
    }
    let name
    try {
      name = packageNameAt(plugin.name, `${at}.name`)
      if (seenNames.has(name)) throw new Error(`${at}.name duplicates ${name}`)
      seenNames.add(name)
      pass(pluginArea, 'name', name)
    } catch (error) {
      fail(area, `${at}.name`, String(error))
      continue
    }
    for (const key of Object.keys(plugin)) {
      if (!PLUGIN_KEYS.has(key)) warn(pluginArea, 'unknown plugin members', `format 1 ignores ${JSON.stringify(key)}`)
    }
    for (const field of ['title', 'description']) {
      if (plugin[field] === undefined) continue
      try {
        localizedText(plugin[field], `${at}.${field}`)
        pass(pluginArea, field, 'localized text with en')
      } catch (error) {
        fail(pluginArea, field, String(error))
      }
    }
    if (plugin.icon !== undefined) {
      try {
        const icon = stringAt(plugin.icon, `${at}.icon`)
        if (icon.startsWith('data:')) {
          const match = DATA_ICON.exec(icon)
          if (match === null || match[1] === '' || !BASE64.test(match[1])) throw new Error('must be a base64 SVG, PNG, JPEG, or WebP data URL')
          const bytes = dataIconBytes(match[1])
          if (bytes > MAX_INLINE_ICON_BYTES) throw new Error(`must not exceed ${String(MAX_INLINE_ICON_BYTES / 1024)} KiB of decoded bytes (got ${String(bytes)})`)
          pass(pluginArea, 'icon', `inline ${match[0].startsWith('data:image/svg+xml') ? 'SVG' : 'image'} data URL, ${String(bytes)} decoded bytes`)
        } else {
          const url = new URL(icon, 'https://placeholder.invalid/index.json')
          if (url.protocol !== 'https:') throw new Error('an absolute icon must use https:')
          pass(pluginArea, 'icon', url.href)
        }
      } catch (error) {
        fail(pluginArea, 'icon', String(error))
      }
    } else {
      warn(pluginArea, 'icon', 'missing; the market card renders a generic placeholder')
    }
    if (plugin.author !== undefined) {
      try {
        stringAt(plugin.author, `${at}.author`)
        pass(pluginArea, 'author', String(plugin.author))
      } catch (error) {
        fail(pluginArea, 'author', String(error))
      }
    }
    if (plugin.homepage !== undefined) {
      try {
        homepageUrlAt(plugin.homepage, `${at}.homepage`)
        if (String(plugin.homepage).includes(PLACEHOLDER_ORG)) {
          if (options.strictPlaceholders) fail(pluginArea, 'homepage', `placeholder organization ${PLACEHOLDER_ORG} still present; replace it before publishing`)
          else warn(pluginArea, 'homepage', `placeholder organization ${PLACEHOLDER_ORG} still present`)
        } else pass(pluginArea, 'homepage', String(plugin.homepage))
      } catch (error) {
        fail(pluginArea, 'homepage', String(error))
      }
    }
    if (plugin.repository !== undefined) {
      try {
        const repository = objectAt(plugin.repository, `${at}.repository`)
        httpUrlAt(repository.url, `${at}.repository.url`, ['https:', 'http:'])
        if (repository.directory !== undefined) packagePathAt(repository.directory, `${at}.repository.directory`)
        if (String(repository.url).includes(PLACEHOLDER_ORG)) {
          if (options.strictPlaceholders) fail(pluginArea, 'repository', `placeholder organization ${PLACEHOLDER_ORG} still present; replace it before publishing`)
          else warn(pluginArea, 'repository', `placeholder organization ${PLACEHOLDER_ORG} still present`)
        } else pass(pluginArea, 'repository', String(repository.url))
      } catch (error) {
        fail(pluginArea, 'repository', String(error))
      }
    }
    // metadata
    const metadata = plugin.metadata
    if (metadata !== undefined) {
      try {
        const object = objectAt(metadata, `${at}.metadata`)
        if (object.category !== undefined) {
          const category = stringAt(object.category, `${at}.metadata.category`)
          if (!Object.hasOwn(categories, category)) throw new Error(`references undeclared category ${jsonify(category)}`)
          pass(pluginArea, 'metadata.category', category)
        }
        if (object.keywords !== undefined) {
          if (!Array.isArray(object.keywords) || object.keywords.some((keyword) => typeof keyword !== 'string')) {
            throw new Error(`${at}.metadata.keywords must be an array of strings`)
          }
          pass(pluginArea, 'metadata.keywords', `${String(object.keywords.length)} strings`)
        }
        if (object.labels !== undefined) {
          if (!Array.isArray(object.labels)) throw new Error(`${at}.metadata.labels must be an array`)
          const ids = object.labels.map((label) => {
            const id = stringAt(label, `${at}.metadata.labels`)
            if (!Object.hasOwn(labels, id)) throw new Error(`references undeclared label ${jsonify(id)}`)
            return id
          })
          if (new Set(ids).size !== ids.length) throw new Error(`${at}.metadata.labels must not repeat a label`)
          pass(pluginArea, 'metadata.labels', ids.join(', ') || 'none')
        }
        if (object.sortKeys !== undefined) {
          for (const [id, sortValue] of Object.entries(objectAt(object.sortKeys, `${at}.metadata.sortKeys`))) {
            if (!Object.hasOwn(sortKeys, id)) throw new Error(`references undeclared sort key ${jsonify(id)}`)
            if (typeof sortValue !== 'number' || !Number.isFinite(sortValue)) throw new Error(`${at}.metadata.sortKeys.${id} must be a finite number`)
          }
          pass(pluginArea, 'metadata.sortKeys', 'finite numeric values')
        }
      } catch (error) {
        fail(pluginArea, 'metadata', String(error))
      }
    }

    // The licensing-safe skill payload is advertised as 34 authored cards; catch a stale index.
    if (name === 'endless-math-physics') {
      const description = isPlainObject(plugin.description) && typeof plugin.description.en === 'string' ? plugin.description.en : ''
      if (/\b41\b/u.test(description)) {
        fail(pluginArea, 'description skill count', 'still advertises 41 skills; regenerate the index after the licensing-safe 34-card change')
      } else if (!/\b34\b/u.test(description)) {
        warn(pluginArea, 'description skill count', 'expected the market description to state the 34 authored bundled skills')
      } else {
        pass(pluginArea, 'description skill count', 'states the 34 authored bundled skills')
      }
    }

    // versions
    if (!Array.isArray(plugin.versions) || plugin.versions.length === 0) {
      fail(pluginArea, 'versions', 'must be a non-empty array')
      continue
    }
    const seenVersions = new Set()
    const parsedVersions = []
    let descending = true
    for (const [versionIndex, version] of plugin.versions.entries()) {
      const versionAt = `${at}.versions[${String(versionIndex)}]`
      try {
        const object = objectAt(version, versionAt)
        const versionText = stringAt(object.version, `${versionAt}.version`)
        if (!SEMVER.test(versionText)) throw new Error(`${versionAt}.version must be an exact SemVer version, got ${jsonify(versionText)}`)
        if (seenVersions.has(versionText)) throw new Error(`${versionAt}.version duplicates ${versionText}`)
        seenVersions.add(versionText)
        const previous = parsedVersions.at(-1)
        if (previous !== undefined && compareVersions(parseVersion(previous.version), parseVersion(versionText)) < 0) descending = false
        const publishTimestamp = object.publishTimestamp
        if (typeof publishTimestamp !== 'number' || !Number.isInteger(publishTimestamp) || publishTimestamp < 0 || publishTimestamp >= MAX_PUBLISH_TIMESTAMP) {
          throw new Error(`${versionAt}.publishTimestamp must be an integer number of Unix seconds in [0, 10^11), got ${jsonify(publishTimestamp)}`)
        }
        versionSourceAt(object.source, `${versionAt}.source`)
        if (object.engines !== undefined) {
          const engines = objectAt(object.engines, `${versionAt}.engines`)
          if (engines.dsh !== undefined) {
            const dsh = stringAt(engines.dsh, `${versionAt}.engines.dsh`)
            if (dsh.startsWith('workspace:')) throw new Error(`${versionAt}.engines.dsh must not be a workspace: range`)
            if (!isSemverRange(dsh)) throw new Error(`${versionAt}.engines.dsh must be a SemVer range, got ${jsonify(dsh)}`)
          }
        }
        parsedVersions.push({ version: versionText, publishTimestamp, engines: object.engines })
        pass(pluginArea, `version ${versionText}`, `source ${object.source.type}, publishTimestamp ${String(publishTimestamp)}`)
      } catch (error) {
        fail(pluginArea, `${versionAt}`, String(error))
      }
    }
    if (parsedVersions.length === plugin.versions.length && !descending) {
      warn(pluginArea, 'version ordering', 'versions are not in descending SemVer order; the DSH validator sorts them, but keep the file sorted for diffs')
    } else if (parsedVersions.length === plugin.versions.length) {
      pass(pluginArea, 'version ordering', 'descending SemVer precedence')
    }
    parsedPlugins.push({
      name,
      versions: parsedVersions,
      raw: plugin,
    })
  }

  // cross checks against the staged packages
  for (const parsed of parsedPlugins) {
    const pluginArea = `market-index:${parsed.name}`
    const staged = expectedPackages.find((entry) => entry?.name === parsed.name)
    if (staged === undefined) {
      if (options.publishOnly) {
        const latestRange = isPlainObject(parsed.versions[0]?.engines) ? parsed.versions[0].engines.dsh : undefined
        if (typeof latestRange === 'string') validateRange(pluginArea, 'compatibility matrix', latestRange)
        else warn(pluginArea, 'engines.dsh present', 'the index entry omits engines.dsh; DSH then treats it as compatible with any runtime')
      } else {
        warn(pluginArea, 'staged package match', 'the index lists a plugin with no staged package in this release workspace')
      }
      continue
    }
    const entry = parsed.versions.find((version) => version.version === staged.version)
    if (entry === undefined) {
      fail(pluginArea, 'lists the staged version', `index lists [${parsed.versions.map((version) => version.version).join(', ')}], staged package is ${staged.version}`)
    } else {
      pass(pluginArea, 'lists the staged version', staged.version)
    }
    const latest = parsed.versions[0]
    if (latest !== undefined && isPlainObject(latest.engines) && typeof latest.engines.dsh === 'string') {
      if (staged.enginesDsh === undefined) {
        fail(pluginArea, 'engines.dsh matches package.json', 'the staged package declares no engines.dsh')
      } else if (latest.engines.dsh !== staged.enginesDsh) {
        fail(pluginArea, 'engines.dsh matches package.json', `index has ${jsonify(latest.engines.dsh)}, package has ${jsonify(staged.enginesDsh)}; re-run scripts/build-market-index.mjs`)
      } else {
        pass(pluginArea, 'engines.dsh matches package.json', latest.engines.dsh)
      }
      validateRange(pluginArea, 'compatibility matrix', staged.enginesDsh)
    } else {
      warn(pluginArea, 'engines.dsh present', 'the index entry omits engines.dsh; DSH then treats it as compatible with any runtime')
    }
    // icon bytes must match the package's icon.svg
    if (staged.iconFile !== undefined && existsSync(staged.iconFile) && typeof parsed.raw.icon === 'string' && parsed.raw.icon.startsWith('data:')) {
      const expected = readFileSync(staged.iconFile)
      const match = DATA_ICON.exec(parsed.raw.icon)
      const actual = match === null ? Buffer.alloc(0) : Buffer.from(match[1], 'base64')
      if (Buffer.compare(actual, expected) === 0) pass(pluginArea, 'icon matches package icon.svg', `${String(expected.byteLength)} bytes`)
      else fail(pluginArea, 'icon matches package icon.svg', 're-run scripts/build-market-index.mjs to refresh the inline icon')
    }
    // placeholder timestamps
    if (parsed.versions.every((version) => version.publishTimestamp === 1796600000)) {
      if (options.strictPlaceholders) fail(pluginArea, 'publishTimestamp', 'placeholder publishTimestamp 1796600000; set the real npm publish time')
      else warn(pluginArea, 'publishTimestamp', 'placeholder 1796600000; replace it with the real npm publish time before publishing')
    }
    if (isPlainObject(meta?.publishTimestamps)) {
      for (const entry of parsed.versions) {
        const recorded = meta.publishTimestamps[`${parsed.name}@${entry.version}`]
        if (recorded !== undefined && recorded !== entry.publishTimestamp) {
          fail(pluginArea, `${entry.version} publishTimestamp`, `index has ${String(entry.publishTimestamp)}, meta.publishTimestamps records ${String(recorded)}; re-run scripts/build-market-index.mjs`)
        }
      }
    }
    const unlisted = Array.isArray(meta?.unlistedVersions?.[parsed.name]) ? meta.unlistedVersions[parsed.name] : []
    for (const entry of parsed.versions) {
      if (unlisted.includes(entry.version)) fail(pluginArea, `${entry.version} is listed`, 'meta.unlistedVersions withholds this version; re-run scripts/build-market-index.mjs')
    }
  }
  const expectedNames = new Set(PACKAGE_SPECS.map((spec) => spec.dir))
  for (const parsed of parsedPlugins) {
    if (!expectedNames.has(parsed.name)) warn(area, 'extra plugin in index', `${parsed.name} is not part of this release; confirm it is intentional`)
  }
  const indexNames = new Set(parsedPlugins.map((parsed) => parsed.name))
  for (const spec of PACKAGE_SPECS) {
    if (!indexNames.has(spec.dir)) fail(area, `lists ${spec.dir}`, 'the market index omits a package this release publishes')
  }

  return { plugins: parsedPlugins, document }
}

function checkMeta(publishDir) {
  const area = 'publish-meta'
  const filename = join(publishDir, 'scripts', 'market-index.meta.json')
  const meta = readJson(filename, area, 'scripts/market-index.meta.json')
  if (meta === undefined) return undefined
  if (isPlainObject(meta.index)) pass(area, 'index display block', 'present')
  else fail(area, 'index display block', 'missing meta.index')
  if (!Array.isArray(meta.plugins)) {
    fail(area, 'plugin list', 'missing meta.plugins')
    return meta
  }
  const dirs = meta.plugins.map((plugin) => plugin?.dir)
  for (const spec of PACKAGE_SPECS) {
    if (dirs.includes(spec.dir)) pass(area, `describes ${spec.dir}`, '')
    else fail(area, `describes ${spec.dir}`, 'add it to scripts/market-index.meta.json')
  }
  for (const dir of dirs) {
    if (!PACKAGE_SPECS.some((spec) => spec.dir === dir)) fail(area, 'unexpected plugin', `meta describes ${jsonify(dir)} which is not part of this release`)
  }
  if (Number.isInteger(meta.defaultPublishTimestamp) && meta.defaultPublishTimestamp > 0) pass(area, 'defaultPublishTimestamp', `${String(meta.defaultPublishTimestamp)} (placeholder until publish)`)
  else fail(area, 'defaultPublishTimestamp', 'must be an integer Unix-seconds placeholder')
  if (meta.publishTimestamps !== undefined) {
    if (!isPlainObject(meta.publishTimestamps)) {
      fail(area, 'publishTimestamps', 'must be an object mapping name@version to Unix seconds')
    } else {
      let valid = true
      for (const [key, value] of Object.entries(meta.publishTimestamps)) {
        if (!/^[a-z0-9][a-z0-9._~-]*@\d+\.\d+\.\d+/u.test(key) || !Number.isInteger(value) || value < 0 || value >= MAX_PUBLISH_TIMESTAMP) {
          fail(area, 'publishTimestamps', `invalid entry ${JSON.stringify(key)}: ${jsonify(value)}`)
          valid = false
        }
      }
      if (valid) pass(area, 'publishTimestamps', `${String(Object.keys(meta.publishTimestamps).length)} recorded release time(s)`)
    }
  }
  if (meta.unlistedVersions !== undefined) {
    if (!isPlainObject(meta.unlistedVersions)) {
      fail(area, 'unlistedVersions', 'must be an object mapping package name to versions')
    } else {
      let valid = true
      for (const [name, versions] of Object.entries(meta.unlistedVersions)) {
        if (!PACKAGE_SPECS.some((spec) => spec.dir === name) || !Array.isArray(versions) || versions.some((version) => !SEMVER.test(version))) {
          fail(area, 'unlistedVersions', `invalid entry ${JSON.stringify(name)}: ${jsonify(versions)}`)
          valid = false
        }
      }
      if (valid) pass(area, 'unlistedVersions', `${String(Object.keys(meta.unlistedVersions).length)} withheld version(s)`)
    }
  }
  return meta
}

// ── main ─────────────────────────────────────────────────────────────────────

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'release-root': { type: 'string' },
    'publish-dir': { type: 'string' },
    'publish-only': { type: 'boolean', default: false },
    'require-staging': { type: 'boolean', default: false },
    'strict-placeholders': { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
  strict: true,
})

if (values.help) {
  process.stdout.write(`usage: node scripts/validate-release.mjs [releaseRoot] [publishDir] [options]

Validates the staged Endless DSH bundles and release/publish/market-index.json.
Exit code 0 when every check passes, 1 when any check fails, 2 on usage/IO errors.

Options:
  --release-root <dir>      release workspace holding endless-memory/ and endless-math-physics/
                            (default: ${DEFAULT_RELEASE_ROOT})
  --publish-dir <dir>       directory holding market-index.json
                            (default: ${DEFAULT_PUBLISH_DIR})
  --publish-only            only validate the market index and its metadata (no staged packages)
  --require-staging         a missing staged package directory is a failure instead of a pending SKIP
  --strict-placeholders     ENDLESS_ORG placeholders and placeholder publish timestamps are failures
  --help                   print this help
`)
  process.exit(0)
}

const publishDir = resolve(values['publish-dir'] ?? positionals[1] ?? DEFAULT_PUBLISH_DIR)
const releaseRoot = resolve(values['release-root'] ?? positionals[0] ?? DEFAULT_RELEASE_ROOT)
const options = {
  publishOnly: values['publish-only'],
  requireStaging: values['require-staging'],
  strictPlaceholders: values['strict-placeholders'],
}

const nodeMajor = Number(process.versions.node.split('.')[0])
if (nodeMajor >= 24) pass('environment', 'Node.js version', `v${process.versions.node}`)
else fail('environment', 'Node.js version', `v${process.versions.node}; these release packages target Node.js >= 24`)

const stagedPackages = []
if (!options.publishOnly) {
  for (const spec of PACKAGE_SPECS) {
    const staged = checkPackage(spec, releaseRoot, options)
    if (staged !== undefined) stagedPackages.push(staged)
    else if (options.requireStaging) fail(`package:${spec.dir}`, 'staged package directory', `required but missing: ${join(releaseRoot, spec.dir)}`)
  }
} else {
  for (const spec of PACKAGE_SPECS) info(`package:${spec.dir}`, 'staged package directory', 'skipped by --publish-only')
}

const meta = checkMeta(publishDir)
validateMarketIndex(publishDir, stagedPackages, options, meta)

// ── report ───────────────────────────────────────────────────────────────────

const statusWidth = 5
const areaWidth = Math.min(Math.max(...rows.map((row) => row.area.length), 9), 34)
const checkWidth = Math.min(Math.max(...rows.map((row) => row.check.length), 5), 46)
const lines = []
for (const row of rows) {
  const status = row.status.padEnd(statusWidth)
  const area = row.area.padEnd(areaWidth)
  const check = row.check.length > checkWidth ? `${row.check.slice(0, checkWidth - 3)}...` : row.check.padEnd(checkWidth)
  lines.push(`${status}  ${area}  ${check}  ${row.detail}`)
}
process.stdout.write('STATUS  AREA                                CHECK                                           DETAIL\n')
process.stdout.write(lines.join('\n') + '\n')
process.stdout.write(`${''.padEnd(78, '-')}\n`)
const pending = countRowsWithStatus('SKIP')
const summary = `${String(passed)} passed, ${String(failed)} failed, ${String(warned)} warnings, ${String(skipped)} skipped`
process.stdout.write(`SUMMARY: ${summary}\n`)
process.stdout.write(`  release root: ${releaseRoot}\n`)
process.stdout.write(`  publish dir:  ${publishDir}\n`)
if (pending > 0) {
  process.stdout.write('  PENDING: some checks were skipped because a staged package is not built yet; '
    + 'a release gate must run again with --require-staging and report zero skipped checks.\n')
}
process.exit(failed === 0 ? 0 : 1)
