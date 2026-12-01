/**
 * dsh-lite theme runtime.
 *
 * Paints `<html>` with two attributes consumed by `theme.css`:
 *
 *   <html data-theme-family="claude|codex|mac" data-theme="light|dark" data-theme-mode="light|dark|auto">
 *
 * - `data-theme-family` selects one of the three visual families.
 * - `data-theme` is always a *resolved* mode (never "auto"), so CSS only ever
 *   sees light or dark and `prefers-color-scheme` fallbacks in style.css stay
 *   dormant.
 * - `data-theme-mode` keeps the user's choice (including "auto") for UI that
 *   wants to show which option is selected.
 *
 * Storage is best-effort: private mode / disabled storage must not break paint.
 * Persistence keys:
 *   - `dsh-lite:theme-family` — family id.
 *   - `dsh-lite:theme`        — explicit light/dark; absent means "auto".
 *     (Same key the legacy app uses, so both stay in sync.)
 *
 * The module self-initializes when imported, so a single
 * `<script type="module" src="theme.js">` after app.js is enough. Calling
 * `initTheme()` again is idempotent.
 *
 * CSP note: nothing here injects <style> or inline style attributes; only
 * data attributes, meta tags and CSS custom properties are touched.
 */

/** @typedef {'claude' | 'codex' | 'mac'} ThemeFamily */
/** @typedef {'light' | 'dark' | 'auto'} ColorMode */
/** @typedef {'light' | 'dark'} ResolvedMode */

/** @typedef {Object} ThemeInfo
 * @property {ThemeFamily} family      Selected visual family.
 * @property {ColorMode} mode          User-facing choice, may be "auto".
 * @property {ResolvedMode} resolvedMode The light/dark actually painted.
 * @property {boolean} prefersDark     Current OS preference (false without matchMedia).
 */

const FAMILY_ATTRIBUTE = 'data-theme-family'
const MODE_ATTRIBUTE = 'data-theme'
const MODE_CHOICE_ATTRIBUTE = 'data-theme-mode'

/** Storage keys. `mode` intentionally mirrors the legacy app key. */
export const THEME_STORAGE_KEYS = Object.freeze({
  family: 'dsh-lite:theme-family',
  mode: 'dsh-lite:theme',
})

/** Event fired on `document` after every applied change. */
export const THEME_CHANGE_EVENT = 'dsh-lite:themechange'

/** @type {ThemeFamily} */
export const DEFAULT_THEME_FAMILY = 'mac'

/** @type {ColorMode} */
export const DEFAULT_COLOR_MODE = 'auto'

/**
 * Family metadata. Labels are deliberately not trademarks of the products the
 * palettes are inspired by; descriptions describe the visual feel.
 * @type {ReadonlyArray<{ id: ThemeFamily, label: { zh: string, en: string }, description: { zh: string, en: string } }>}
 */
export const THEME_FAMILIES = Object.freeze([
  {
    id: 'claude',
    label: { zh: 'Claude', en: 'Claude' },
    description: {
      zh: 'Claude 风格：暖纸与墨色、赤陶强调，编辑式留白与柔和的圆角。',
      en: 'Claude style: warm paper and ink, terracotta accents, editorial spacing and soft rounding.',
    },
  },
  {
    id: 'codex',
    label: { zh: 'Codex', en: 'Codex' },
    description: {
      zh: 'Codex 风格：高对比石墨、紧凑密度、青绿强调，元信息偏等宽。',
      en: 'Codex style: high-contrast graphite, compact density, emerald accents, monospace-leaning metadata.',
    },
  },
  {
    id: 'mac',
    label: { zh: 'macOS', en: 'macOS' },
    description: {
      zh: 'macOS 风格：系统应用的半透明层次、蓝色强调与细腻分隔线。',
      en: 'macOS style: system-app chrome, translucent layers, blue accents, hairline separators.',
    },
  },
])

/**
 * Mode metadata. `auto` follows `prefers-color-scheme`.
 * @type {ReadonlyArray<{ id: ColorMode, label: { zh: string, en: string } }>}
 */
export const COLOR_MODES = Object.freeze([
  { id: 'light', label: { zh: '浅色', en: 'Light' } },
  { id: 'dark', label: { zh: '深色', en: 'Dark' } },
  { id: 'auto', label: { zh: '跟随系统', en: 'Auto' } },
])

/**
 * Browser chrome colors per family/mode, matching each theme's `--ds-bg`.
 * Used for `<meta name="theme-color">` so the address bar matches the app.
 * @type {Readonly<Record<ThemeFamily, Record<ResolvedMode, string>>>}
 */
export const THEME_META_COLORS = Object.freeze({
  claude: { light: '#faf9f5', dark: '#1b1916' },
  codex: { light: '#f6f6f7', dark: '#0b0c0e' },
  mac: { light: '#f2f2f7', dark: '#1c1c1e' },
})

const FAMILY_IDS = THEME_FAMILIES.map((entry) => entry.id)
const MODE_IDS = COLOR_MODES.map((entry) => entry.id)
const DARK_QUERY = '(prefers-color-scheme: dark)'

/** @type {{ family: ThemeFamily, mode: ColorMode } | null} */
let current = null
/** @type {MediaQueryList | null} */
let darkQuery = null
/** @type {boolean} */
let listenersAttached = false
/** @type {boolean} */
let autoInitScheduled = false

/**
 * @param {unknown} value
 * @returns {value is ThemeFamily}
 */
export function isThemeFamily(value) {
  return typeof value === 'string' && FAMILY_IDS.includes(/** @type {ThemeFamily} */ (value))
}

/**
 * @param {unknown} value
 * @returns {value is ColorMode}
 */
export function isColorMode(value) {
  return typeof value === 'string' && MODE_IDS.includes(/** @type {ColorMode} */ (value))
}

/**
 * @param {unknown} value
 * @returns {value is ResolvedMode}
 */
function isResolvedMode(value) {
  return value === 'light' || value === 'dark'
}

/** @param {string} key @returns {string | null} */
function readStore(key) {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(key)
  } catch {
    return null
  }
}

/** @param {string} key @param {string | null} value */
function writeStore(key, value) {
  try {
    if (typeof window === 'undefined') return
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    // Storage can be unavailable (private mode, quota, policy). Non-fatal.
  }
}

/** @returns {ColorMode} */
function storedMode() {
  const value = readStore(THEME_STORAGE_KEYS.mode)
  return isResolvedMode(value) ? value : DEFAULT_COLOR_MODE
}

/** @returns {ThemeFamily} */
function storedFamily() {
  const value = readStore(THEME_STORAGE_KEYS.family)
  return isThemeFamily(value) ? value : DEFAULT_THEME_FAMILY
}

/** @returns {boolean} */
function prefersDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  if (darkQuery === null) darkQuery = window.matchMedia(DARK_QUERY)
  return darkQuery.matches
}

/**
 * @param {ColorMode} mode
 * @returns {ResolvedMode}
 */
function resolveMode(mode) {
  if (mode === 'light' || mode === 'dark') return mode
  return prefersDark() ? 'dark' : 'light'
}

/** @returns {HTMLElement | null} */
function rootElement() {
  return typeof document === 'undefined' ? null : document.documentElement
}

/**
 * Push the current selection into the DOM, storage and (optionally) meta tags.
 * @param {{ persistFamily?: boolean, persistMode?: boolean, notify?: boolean }} options
 * @returns {ThemeInfo}
 */
function apply({ persistFamily = false, persistMode = false, notify = true } = {}) {
  if (current === null) current = { family: storedFamily(), mode: storedMode() }
  if (persistFamily) writeStore(THEME_STORAGE_KEYS.family, current.family)
  if (persistMode) writeStore(THEME_STORAGE_KEYS.mode, current.mode === 'auto' ? null : current.mode)

  const root = rootElement()
  const resolved = resolveMode(current.mode)
  if (root !== null) {
    root.setAttribute(FAMILY_ATTRIBUTE, current.family)
    root.setAttribute(MODE_ATTRIBUTE, resolved)
    root.setAttribute(MODE_CHOICE_ATTRIBUTE, current.mode)
  }
  paintChrome(current.family, resolved)

  const info = { family: current.family, mode: current.mode, resolvedMode: resolved, prefersDark: prefersDark() }
  if (notify && typeof document !== 'undefined' && typeof CustomEvent === 'function') {
    document.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: info }))
  }
  return info
}

/**
 * Keep browser chrome in sync: every `<meta name="theme-color">` gets the
 * family background color, and the `media` attribute is dropped so the value
 * does not depend on the OS setting (the app paints an explicit mode).
 * @param {ThemeFamily} family
 * @param {ResolvedMode} mode
 */
function paintChrome(family, mode) {
  if (typeof document === 'undefined') return
  const color = THEME_META_COLORS[family][mode]
  for (const node of document.querySelectorAll('meta[name="theme-color"]')) {
    node.removeAttribute('media')
    node.setAttribute('content', color)
  }
  const scheme = document.querySelector('meta[name="color-scheme"]')
  if (scheme !== null) scheme.setAttribute('content', mode === 'dark' ? 'dark light' : 'light dark')
}

/**
 * Attach the OS-preference and cross-tab listeners once.
 * `storage` events only fire in *other* tabs, which is exactly what we want.
 */
function attachListeners() {
  if (listenersAttached || typeof window === 'undefined') return
  listenersAttached = true
  if (typeof window.matchMedia === 'function') {
    darkQuery = window.matchMedia(DARK_QUERY)
    const onChange = () => {
      if (current !== null && current.mode === 'auto') apply({ notify: true })
    }
    if (typeof darkQuery.addEventListener === 'function') darkQuery.addEventListener('change', onChange)
    else if (typeof darkQuery.addListener === 'function') darkQuery.addListener(onChange)
  }
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_STORAGE_KEYS.family && event.key !== THEME_STORAGE_KEYS.mode) return
    current = { family: storedFamily(), mode: storedMode() }
    apply({ notify: true })
  })
}

/**
 * Resolve initial state and paint it.
 *
 * Precedence: explicit option > previously stored value > attribute already
 * present in the document > defaults.
 *
 * @param {{ family?: ThemeFamily, mode?: ColorMode, persist?: boolean, listen?: boolean }} [options]
 * @returns {ThemeInfo}
 */
export function initTheme(options = {}) {
  const { family, mode, persist = false, listen = true } = options
  const root = rootElement()

  /** @type {ThemeFamily} */
  let nextFamily = storedFamily()
  if (isThemeFamily(family)) nextFamily = family
  else if (root !== null && isThemeFamily(root.getAttribute(FAMILY_ATTRIBUTE))) {
    nextFamily = /** @type {ThemeFamily} */ (root.getAttribute(FAMILY_ATTRIBUTE))
  }

  /** @type {ColorMode} */
  let nextMode = storedMode()
  if (isColorMode(mode)) nextMode = mode
  else if (root !== null && isColorMode(root.getAttribute(MODE_CHOICE_ATTRIBUTE))) {
    nextMode = /** @type {ColorMode} */ (root.getAttribute(MODE_CHOICE_ATTRIBUTE))
  }

  current = { family: nextFamily, mode: nextMode }
  if (listen) attachListeners()
  return apply({ persistFamily: persist, persistMode: persist, notify: true })
}

/**
 * Switch the visual family.
 * @param {ThemeFamily} family
 * @param {{ persist?: boolean }} [options]
 * @returns {ThemeInfo}
 */
export function setThemeFamily(family, { persist = true } = {}) {
  if (!isThemeFamily(family)) throw new TypeError(`Unknown theme family: ${String(family)}`)
  if (current === null) current = { family: storedFamily(), mode: storedMode() }
  current = { family, mode: current.mode }
  return apply({ persistFamily: persist, notify: true })
}

/**
 * Choose light, dark, or auto (follow the OS).
 * @param {ColorMode} mode
 * @param {{ persist?: boolean }} [options]
 * @returns {ThemeInfo}
 */
export function setColorMode(mode, { persist = true } = {}) {
  if (!isColorMode(mode)) throw new TypeError(`Unknown color mode: ${String(mode)}`)
  if (current === null) current = { family: storedFamily(), mode: storedMode() }
  current = { family: current.family, mode }
  return apply({ persistMode: persist, notify: true })
}

/**
 * Flip between light and dark. The result is an explicit choice (mode becomes
 * light/dark, not auto), which matches how the legacy ◐ button behaved.
 * @returns {ThemeInfo}
 */
export function toggleColorMode() {
  if (current === null) current = { family: storedFamily(), mode: storedMode() }
  const next = resolveMode(current.mode) === 'dark' ? 'light' : 'dark'
  current = { family: current.family, mode: next }
  return apply({ persistMode: true, notify: true })
}

/**
 * @returns {ThemeInfo}
 */
export function getTheme() {
  if (current === null) current = { family: storedFamily(), mode: storedMode() }
  return {
    family: current.family,
    mode: current.mode,
    resolvedMode: resolveMode(current.mode),
    prefersDark: prefersDark(),
  }
}

/**
 * Family/mode metadata lookup for UI builders.
 * @param {ThemeFamily} family
 */
export function getThemeFamily(family) {
  return THEME_FAMILIES.find((entry) => entry.id === family) ?? null
}

/** @param {ColorMode} mode */
export function getColorMode(mode) {
  return COLOR_MODES.find((entry) => entry.id === mode) ?? null
}

/* Self-initialize: the module is inert until imported, then paints immediately. */
if (typeof document !== 'undefined' && !autoInitScheduled) {
  autoInitScheduled = true
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initTheme(), { once: true })
  } else {
    initTheme()
  }
}