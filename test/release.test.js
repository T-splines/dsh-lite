import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// Release hygiene: CHANGELOG and package.json must agree, and the changelog
// must stay in Keep a Changelog shape (Unreleased on top, newest release first).
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
// Normalise line endings: a Windows checkout with autocrlf hands us CRLF, and
// the heading regex anchors at the end of line (seen in CI on 2026-12-02).
const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n')

const HEADING = /^## (\S+) — (\d{4}-\d{2}-\d{2})$/

function releaseHeadings() {
  const rows = []
  for (const line of changelog.split('\n')) {
    const match = HEADING.exec(line)
    if (match) rows.push({ version: match[1], date: match[2] })
  }
  return rows
}

function semverKey(version) {
  return version.split('.').map(Number)
}

function compare(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i]
  }
  return 0
}

function isIsoDate(text) {
  const parsed = new Date(text)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text
}

test('CHANGELOG opens with an Unreleased block', () => {
  const first = changelog.split('\n').find((line) => line.startsWith('## '))
  assert.equal(first, '## Unreleased')
})

test('the newest CHANGELOG release equals the package.json version', () => {
  const newest = releaseHeadings()[0]
  assert.ok(newest, 'CHANGELOG has no "## X.Y.Z — YYYY-MM-DD" heading')
  assert.equal(newest.version, pkg.version)
})

test('CHANGELOG releases are strict semver with ISO dates, newest first', () => {
  const rows = releaseHeadings()
  assert.ok(rows.length > 0)
  for (let i = 0; i < rows.length; i++) {
    const label = `CHANGELOG row ${i} ("${rows[i].version} — ${rows[i].date}")`
    assert.match(rows[i].version, /^\d+\.\d+\.\d+$/, `${label}: not strict semver`)
    assert.ok(isIsoDate(rows[i].date), `${label}: not an ISO calendar date`)
    if (i > 0) {
      assert.ok(
        compare(semverKey(rows[i - 1].version), semverKey(rows[i].version)) > 0,
        `${rows[i - 1].version} must be newer than ${rows[i].version}`,
      )
    }
  }
})

test('package.json version is strict semver', () => {
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
})
