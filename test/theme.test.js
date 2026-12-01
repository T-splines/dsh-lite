import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import {
  COLOR_MODES,
  DEFAULT_COLOR_MODE,
  DEFAULT_THEME_FAMILY,
  THEME_CHANGE_EVENT,
  THEME_FAMILIES,
  THEME_META_COLORS,
  getTheme,
  isColorMode,
  isThemeFamily,
  setColorMode,
  setThemeFamily,
  toggleColorMode,
} from '../public/theme.js'

test('theme metadata covers three families and three modes', () => {
  assert.deepEqual(THEME_FAMILIES.map((entry) => entry.id), ['claude', 'codex', 'mac'])
  assert.deepEqual(COLOR_MODES.map((entry) => entry.id), ['light', 'dark', 'auto'])
  for (const family of THEME_FAMILIES) {
    assert.ok(family.label.zh.length > 0)
    assert.ok(family.label.en.length > 0)
    assert.ok(family.description.zh.length > 0)
    assert.ok(family.description.en.length > 0)
    assert.match(THEME_META_COLORS[family.id].light, /^#[0-9a-f]{6}$/)
    assert.match(THEME_META_COLORS[family.id].dark, /^#[0-9a-f]{6}$/)
  }
  assert.equal(THEME_CHANGE_EVENT, 'dsh-lite:themechange')
})

test('family and mode guards reject unknown values', () => {
  assert.equal(isThemeFamily('claude'), true)
  assert.equal(isThemeFamily('Claude'), false)
  assert.equal(isColorMode('auto'), true)
  assert.equal(isColorMode('system'), false)
  assert.throws(() => setThemeFamily('unknown', { persist: false }), TypeError)
  assert.throws(() => setColorMode('unknown', { persist: false }), TypeError)
})

test('headless defaults and setters do not touch a DOM', () => {
  const initial = getTheme()
  assert.equal(initial.family, DEFAULT_THEME_FAMILY)
  assert.equal(initial.mode, DEFAULT_COLOR_MODE)
  assert.equal(initial.resolvedMode, 'light')

  const claude = setThemeFamily('claude', { persist: false })
  assert.equal(claude.family, 'claude')
  const dark = setColorMode('dark', { persist: false })
  assert.deepEqual({ family: dark.family, mode: dark.mode, resolvedMode: dark.resolvedMode }, {
    family: 'claude',
    mode: 'dark',
    resolvedMode: 'dark',
  })
  const toggled = toggleColorMode()
  assert.equal(toggled.mode, 'light')
  assert.equal(getTheme().family, 'claude')
})

test('theme.css defines six complete palettes and maps the legacy contract', () => {
  const css = readFileSync(new URL('../public/theme.css', import.meta.url), 'utf8')
  const required = ['bg', 'bg-elevated', 'surface', 'surface-2', 'surface-3', 'border', 'text', 'text-soft', 'text-muted', 'accent', 'accent-soft', 'user-text']
  for (const family of THEME_FAMILIES) {
    for (const mode of ['light', 'dark']) {
      const start = css.indexOf(`:root[data-theme-family="${family.id}"][data-theme="${mode}"]`)
      assert.ok(start >= 0, `missing ${family.id}/${mode} palette`)
      const end = css.indexOf('\n}', start)
      const block = css.slice(start, end)
      for (const token of required) assert.match(block, new RegExp(`--ds-${token}:`), `missing --ds-${token} in ${family.id}/${mode}`)
    }
  }
  for (const token of ['bg', 'panel', 'border', 'text', 'accent', 'user', 'shadow-1', 'topbar-bg']) {
    assert.match(css, new RegExp(`--${token}: var\\(--ds-`), `legacy --${token} is not mapped`)
  }
  for (const primitive of ['.ds-card', '.ds-btn', '.ds-input', '.ds-row', '.ds-dialog', '.ds-menu', '.ds-avatar']) {
    assert.ok(css.includes(primitive), `missing primitive ${primitive}`)
  }
})

test('index loads the theme layer after the base stylesheet', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
  const base = html.indexOf('style.css')
  const theme = html.indexOf('theme.css')
  assert.ok(base >= 0 && theme > base, 'theme.css must load after style.css')
})