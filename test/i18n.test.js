import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import {
  EN_TRANSLATIONS,
  goalPhaseLabel,
  languageToggleLabel,
  languageToggleText,
  setLanguage,
  t,
} from '../public/i18n.js'

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8')
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')

function placeholders(text) {
  return [...String(text).matchAll(/\{([A-Za-z0-9_]+)\}/g)]
    .map((match) => match[1])
    .sort()
    .join(',')
}

test('every source string has an English translation with matching placeholders', () => {
  const keys = new Set()
  for (const match of app.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) {
    keys.add(match[1].replace(/\\'/g, "'"))
  }
  for (const match of html.matchAll(/data-i18n(?:-placeholder|-aria-label|-title)?="([^"]*)"/g)) {
    keys.add(match[1])
  }
  assert.ok(keys.size > 150, `expected a broad translation surface, got ${keys.size}`)
  const missing = [...keys].filter((key) => !(key in EN_TRANSLATIONS))
  assert.deepEqual(missing, [], `missing English translations: ${missing.join(' | ')}`)

  for (const key of keys) {
    const value = EN_TRANSLATIONS[key]
    assert.equal(typeof value, 'string', `empty translation for ${key}`)
    assert.ok(value.length > 0, `empty translation for ${key}`)
    assert.equal(placeholders(value), placeholders(key), `placeholder mismatch for ${key}`)
  }
})

test('English copy stays free of Chinese and app.js has no untranslated literals', () => {
  assert.ok(Object.keys(EN_TRANSLATIONS).length > 150)
  for (const [key, value] of Object.entries(EN_TRANSLATIONS)) {
    assert.doesNotMatch(value, /[\u4e00-\u9fff]/, `Chinese left in the English value for ${key}`)
  }

  const withoutTranslations = app.replace(/\bt\(\s*'(?:[^'\\]|\\.)*'/g, 't(')
  const untranslated = withoutTranslations
    .split('\n')
    .map((line, index) => [index + 1, line])
    .filter(([, line]) => /[\u4e00-\u9fff]/.test(line))
  assert.deepEqual(untranslated, [], 'app.js contains Chinese outside t() calls')

  const untagged = html
    .split('\n')
    .map((line, index) => [index + 1, line])
    .filter(([, line]) => /[\u4e00-\u9fff]/.test(line) && !line.includes('data-i18n'))
  assert.deepEqual(untagged, [], 'index.html contains Chinese outside data-i18n nodes')
})

test('language switching translates parameters, goal phases, and the toggle label', () => {
  setLanguage('en', { persist: false })
  assert.equal(t('最多发送 {max} 张图片', { max: 4 }), 'You can send up to 4 images')
  assert.equal(t('已显示 {shown} / {total}', { shown: 3, total: 9 }), 'Showing 3 / 9')
  assert.equal(t('不存在的键'), '不存在的键')
  assert.equal(goalPhaseLabel('paused'), 'Paused')
  assert.equal(languageToggleText(), '中文')
  assert.equal(languageToggleLabel(), '切换到中文')

  setLanguage('zh', { persist: false })
  assert.equal(t('最多发送 {max} 张图片', { max: 4 }), '最多发送 4 张图片')
  assert.equal(languageToggleText(), 'EN')
  assert.equal(languageToggleLabel(), 'Switch to English')
})

test('the PWA shell versions and precache list stay aligned', () => {
  const styleVersion = /style\.css\?v=(\d+)/.exec(html)?.[1]
  const appVersion = /app\.js\?v=(\d+)/.exec(html)?.[1]
  const importVersion = /i18n\.js\?v=(\d+)/.exec(app)?.[1]
  const themeImportVersion = /theme\.js\?v=(\d+)/.exec(app)?.[1]
  const themeStyleVersion = /theme\.css\?v=(\d+)/.exec(html)?.[1]
  const cacheVersion = /CACHE = 'dsh-lite-v(\d+)'/.exec(sw)?.[1]

  assert.ok(styleVersion, 'style.css must be versioned')
  assert.equal(appVersion, styleVersion)
  assert.equal(importVersion, styleVersion)
  assert.equal(themeImportVersion, styleVersion)
  assert.equal(themeStyleVersion, styleVersion)
  assert.equal(cacheVersion, styleVersion)
  assert.match(sw, new RegExp(`'/lite/app\\.js\\?v=${styleVersion}'`))
  assert.match(sw, new RegExp(`'/lite/i18n\\.js\\?v=${styleVersion}'`))
  assert.match(sw, new RegExp(`'/lite/style\\.css\\?v=${styleVersion}'`))
  assert.match(sw, new RegExp(`'/lite/theme\\.css\\?v=${styleVersion}'`))
  assert.match(sw, new RegExp(`'/lite/theme\\.js\\?v=${styleVersion}'`))
})