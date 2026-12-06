#!/usr/bin/env node
// Regenerate every README screenshot from a throwaway dsh web whose model is
// the fake one (SCENARIO=scripted), so nothing on camera comes from a real
// DSH_HOME: workspaces, titles, prompts and replies all come from
// e2e/fake-scripts.mjs. Playwright is optional (not a project dependency) and
// is looked up the same way as e2e/browser-nav.mjs.
//
//   node e2e/screenshots.mjs            # all shots → docs/screenshots, docs/themes
//   node e2e/screenshots.mjs --only sheet,theme   # substring filter on shot names
//
// Shot sizes match the README tables: phone 390×844 @2x, foldable 800×900 @2x,
// phone landscape 844×390 @2x, desktop 1440×900 @2x.
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SCRIPTS, WORKSPACES } from './fake-scripts.mjs'
import { BANNER, WORK, ok, bad, prepare, section, startFake, startWeb, stop, waitFor } from './run.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url).toString())
const REPO = resolve(HERE, '..')
const only = (process.argv.find((arg) => arg.startsWith('--only='))?.slice(7) ?? '').split(',').filter(Boolean)
const { chromium } = [null, `${homedir()}/ai/assistants/companion/web/package.json`, `${homedir()}/ai/content/novel-craft/e2e/package.json`]
  .map((root) => { try { return root === null ? require('playwright') : createRequire(root)('playwright') } catch { return null } })
  .find((mod) => mod !== null)
if (chromium === undefined) { console.error('screenshots: playwright not found; install it first'); process.exit(2) }

const PHONE = { width: 390, height: 844 }
const FOLDABLE = { width: 800, height: 900 }
const LANDSCAPE = { width: 844, height: 390 }
const DESKTOP = { width: 1440, height: 900 }
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

// ── host ────────────────────────────────────────────────────────────────────
prepare()
const web = startWeb(join(WORK, 'web.log'))
const fake = startFake('scripted')
// Whatever happens below, never leave a throwaway host or fake model behind.
process.on('exit', () => { for (const child of [fake.child, web.child]) { try { child.kill('SIGKILL') } catch { /* already gone */ } } })
let failures = 0
const check = (condition, message) => { if (condition) ok(message); else { failures += 1; bad(message) } }

const banner = await waitFor(web.read, (log) => BANNER.exec(log)?.[0], 'dsh web banner', 90_000, web.read)
const origin = /http:\/\/[^\s/]+/.exec(banner)[0]
const token = /token=([A-Za-z0-9_-]+)/.exec(web.read())[1]
await waitFor(fake.read, (log) => log.includes('listening') && true, 'fake LLM', 10_000, fake.read)
section(`host up at ${origin}`)

const exchange = await fetch(`${origin}/?token=${token}`, { redirect: 'manual' })
const cookieHeader = (exchange.headers.getSetCookie?.() ?? []).find((c) => c.startsWith('dsh-auth-'))
const [cookieName, cookieValue] = cookieHeader.split(';')[0].split('=')
const headers = { cookie: cookieHeader.split(';')[0], origin, host: new URL(origin).host }
async function rpc(method, args) {
  const response = await fetch(`${origin}/api/${method}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: { args } }) })
  const envelope = await response.json()
  if (envelope?.result?.ok !== true) throw new Error(`${method}: ${JSON.stringify(envelope)}`)
  return envelope.result.value
}
async function lite(method, body) {
  const response = await fetch(`${origin}/api/lite/${method}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const envelope = await response.json()
  if (envelope?.ok !== true) throw new Error(`lite/${method}: ${JSON.stringify(envelope)}`)
  return envelope
}
const liteSession = async (id) => (await (await fetch(`${origin}/api/lite/session?id=${encodeURIComponent(id)}`, { headers })).json()).session

// ── seed fictional data ─────────────────────────────────────────────────────
section('seed: fictional workspaces and conversations')
const sessions = {}
for (const { dir, sessions: keys } of WORKSPACES) {
  const path = join(WORK, 'ws', dir)
  mkdirSync(path, { recursive: true })
  const created = await rpc('workspace/create', { request: { path } })
  const workspaceId = created?.workspace?.workspaceId
  check(typeof workspaceId === 'string', `workspace ${dir}: ${workspaceId ?? JSON.stringify(created).slice(0, 80)}`)
  for (const key of keys) {
    const script = SCRIPTS[key]
    const { sessionId } = await rpc('session/create', { request: { workspaceId } })
    sessions[key] = sessionId
    await rpc('session/rename', { request: { sessionId, title: script.title } })
    if (script.approval) await lite('permissions', { sessionId, preset: 'read-only' })
    // An approval is only held for a phone that is already polling the session, so
    // this one is provoked later, with the page open (see the approval shot).
    if (script.approval) continue
    await rpc('session/prompt', { request: { requestId: randomUUID(), sessionId, mode: 'queue', content: [{ type: 'text', text: script.prompt }], clientTimeZone: 'Asia/Shanghai' } })
  }
}
await lite('pin', { sessionId: sessions.booklist, pinned: true })
// Text-only scripts finish on their own; tool scripts stay pending on purpose.
for (const key of Object.keys(SCRIPTS)) {
  const script = SCRIPTS[key]
  const id = sessions[key]
  const settled = async () => {
    const s = await liteSession(id)
    if (script.tool) return s?.running === true && (s?.waiting === true || (s.approvals?.length ?? 0) > 0 || (s.questions?.length ?? 0) > 0) ? s : undefined
    return s?.running === false && (s.messages ?? []).some((m) => m.role === 'assistant' && String(m.text ?? '').trim().length > 0) ? s : undefined
  }
  if (SCRIPTS[key].approval) continue
  const s = await waitFor(settled, (v) => v, `${key} turn`, 60_000)
  check(true, `${script.title}: ${script.tool ? 'waiting on the card' : 'answered'}`)
}
await lite('archive', { sessionId: sessions.photos })
check((await liteSession(sessions.photos)).archived === true, 'photos: archived')

// ── browser ─────────────────────────────────────────────────────────────────
const browser = await chromium.launch()
const context = async ({ viewport = PHONE, dpr = 2, lang = 'zh', family, mode = 'dark', listView, colorScheme = 'dark' }) => {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, locale: lang === 'zh' ? 'zh-CN' : 'en-US', colorScheme })
  await ctx.addCookies([{ name: cookieName, value: cookieValue, domain: new URL(origin).hostname, path: '/' }])
  await ctx.addInitScript(({ lang, family, mode, listView }) => {
    const store = { 'dsh-lite:lang': lang, 'dsh-lite:theme': mode, 'dsh-lite:theme-mode': mode, 'dsh-lite:list-view': listView ?? 'grouped' }
    if (family) store['dsh-lite:theme-family'] = family
    for (const [key, value] of Object.entries(store)) if (value !== undefined && value !== null) localStorage.setItem(key, value)
  }, { lang, family, mode, listView })
  return ctx
}
const openSession = async (page, id) => {
  await page.goto(`${origin}/lite/?session=${encodeURIComponent(id)}`)
  await page.waitForSelector('#sessionsButton', { timeout: 30_000 })
  await page.waitForLoadState('networkidle')
  await sleep(600)
}
const shot = async (name, file, setup) => {
  if (only.length > 0 && !only.some((part) => name.includes(part))) return
  const ctx = await setup.ctx()
  const page = await ctx.newPage()
  try {
    await setup.run(page)
    await page.screenshot({ path: join(REPO, file) })
    ok(`${file}`)
  } catch (error) {
    failures += 1
    bad(`${file}: ${error.message.split('\n')[0]}`)
    await page.screenshot({ path: join(WORK, `failed-${name}.png`) }).catch(() => {})
  } finally {
    await ctx.close()
  }
}
const openSheet = async (page) => { await page.locator('#sessionsButton').click(); await page.waitForTimeout(500) }
const openSessionActions = async (page, title) => {
  await openSheet(page)
  const buttons = page.locator('.session-more')
  let more = buttons.first()
  for (let i = 0; i < await buttons.count(); i += 1) {
    const rowText = await buttons.nth(i).evaluate((el) => (el.parentElement ?? el).innerText ?? '')
    if (rowText.includes(title)) { more = buttons.nth(i); break }
  }
  await more.click()
  await page.waitForSelector('#dialog:not([hidden])', { timeout: 10_000 })
  await page.waitForTimeout(300)
}
const clickDialogAction = async (page, label) => { await page.locator('#dialogActions button', { hasText: label }).first().click(); await page.waitForTimeout(500) }

section('shots')
const main = sessions.warm
if (process.argv.includes('--probe')) {
  const id = sessions.navfix
  const t0 = Date.now()
  for (let i = 0; i < 30; i++) {
    const s = await liteSession(id)
    if (i === 0) { console.log('keys:', Object.keys(s).join(',')); console.log('last:', JSON.stringify((s.messages ?? []).slice(-2)).slice(0, 700)) }
    if (!s.running && i > 0) break
    await sleep(500)
  }
  await browser.close(); await stop(fake.child); await stop(web.child); process.exit(0)
}
await shot('main-dark', 'docs/screenshots/main-dark.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => openSession(page, main) })
await shot('main-light', 'docs/screenshots/main-light.png', { ctx: () => context({ mode: 'light', colorScheme: 'light' }), run: async (page) => openSession(page, main) })
await shot('sheet-dark', 'docs/screenshots/sheet-dark.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => { await openSession(page, main); await openSheet(page) } })
await shot('sheet-light', 'docs/screenshots/sheet-light.png', { ctx: () => context({ mode: 'light', colorScheme: 'light' }), run: async (page) => { await openSession(page, main); await openSheet(page) } })
await shot('sheet-flat-dark', 'docs/screenshots/sheet-flat-dark.png', { ctx: () => context({ mode: 'dark', listView: 'flat' }), run: async (page) => { await openSession(page, main); await openSheet(page) } })
await shot('foldable-dark', 'docs/screenshots/foldable-dark.png', { ctx: () => context({ mode: 'dark', viewport: FOLDABLE }), run: async (page) => openSession(page, main) })
await shot('landscape-dark', 'docs/screenshots/landscape-dark.png', { ctx: () => context({ mode: 'dark', viewport: LANDSCAPE }), run: async (page) => openSession(page, main) })
await shot('desktop-dark', 'docs/screenshots/desktop-dark.png', { ctx: () => context({ mode: 'dark', viewport: DESKTOP }), run: async (page) => openSession(page, main) })
const armCard = async (key) => {
  const script = SCRIPTS[key]
  await rpc('session/prompt', { request: { requestId: randomUUID(), sessionId: sessions[key], mode: 'queue', content: [{ type: 'text', text: script.prompt }], clientTimeZone: 'Asia/Shanghai' } })
  await waitFor(async () => { const s = await liteSession(sessions[key]); return s?.running === true && ((s.approvals?.length ?? 0) > 0 || (s.questions?.length ?? 0) > 0) ? s : undefined }, (v) => v, `${key} card`, 30_000)
}
// Lite holds an approval for the phone only while the phone is polling that session
// (lib/index.js relayApproval); with no Lite client the host answers by itself.
// So open the page first, then provoke the approval.
await shot('approval-dark', 'docs/screenshots/approval-dark.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => {
  await openSession(page, sessions.navfix)
  await armCard('navfix')
  await page.waitForSelector('.approval-title', { timeout: 30_000 })
  await page.waitForTimeout(400)
} })
await shot('question-dark', 'docs/screenshots/question-dark.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => openSession(page, sessions.weekly) })
await shot('images-dark', 'docs/screenshots/images-dark.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => {
  await openSession(page, sessions.dune)
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 900
    const g = canvas.getContext('2d')
    const sky = g.createLinearGradient(0, 0, 0, 900); sky.addColorStop(0, '#f6c177'); sky.addColorStop(1, '#f4a261')
    g.fillStyle = sky; g.fillRect(0, 0, 1200, 900)
    g.fillStyle = '#e76f51'; g.beginPath(); g.arc(850, 300, 110, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#2a9d8f'; g.beginPath(); g.moveTo(0, 900); g.lineTo(0, 620); g.lineTo(420, 380); g.lineTo(760, 640); g.lineTo(1200, 520); g.lineTo(1200, 900); g.fill()
    g.fillStyle = '#264653'; g.beginPath(); g.moveTo(0, 900); g.lineTo(300, 700); g.lineTo(620, 900); g.fill()
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
  })
  await page.locator('#imageInput').setInputFiles({ name: '周末爬山.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') })
  await page.waitForSelector('#imageTray img', { timeout: 10_000 })
} })
await shot('dialog-dark', 'docs/screenshots/dialog-dark.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => { await openSession(page, main); await openSessionActions(page, SCRIPTS.warm.title) } })
await shot('insights-dark', 'docs/screenshots/insights-dark.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => { await openSession(page, main); await openSessionActions(page, SCRIPTS.warm.title); await clickDialogAction(page, '运行信息') } })
await shot('permissions-dark', 'docs/screenshots/permissions-dark.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => { await openSession(page, main); await openSessionActions(page, SCRIPTS.warm.title); await clickDialogAction(page, '权限模式') } })
await shot('workspace-dark', 'docs/screenshots/workspace-dark.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => {
  await openSession(page, main); await openSheet(page)
  if (await page.locator('#newOptionsToggle').isVisible()) {
    await page.locator('#newOptionsToggle').click(); await page.waitForTimeout(200)
  }
  await page.locator('#workspaceSelect').selectOption({ label: WORKSPACES[0].dir })
} })
await shot('archive-dark', 'docs/screenshots/archive-dark.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => {
  await openSession(page, main); await openSheet(page)
  await page.locator('#viewMenuButton').click(); await page.waitForTimeout(300)
  await page.locator('#viewMenu').getByText('仅归档').click(); await page.waitForTimeout(500)
} })
await shot('i18n-en-dark', 'docs/screenshots/i18n-en-dark.png', { ctx: () => context({ mode: 'dark', lang: 'en' }), run: async (page) => openSession(page, sessions.dune) })
for (const family of ['claude', 'codex', 'mac']) {
  for (const mode of ['light', 'dark']) {
    await shot(`theme-${family}-${mode}`, `docs/themes/${family}-${mode}.png`, { ctx: () => context({ mode, family, colorScheme: mode }), run: async (page) => openSession(page, sessions.shopping) })
  }
}
await shot('appearance-panel', 'docs/themes/appearance-panel.png', { ctx: () => context({ mode: 'dark' }), run: async (page) => {
  await openSession(page, main); await openSheet(page); await page.locator('#appearanceButton').click(); await page.waitForTimeout(500)
} })

await browser.close()
await stop(fake.child)
await stop(web.child)
section('summary')
if (failures > 0 || process.argv.includes('--debug')) console.log('  fake log:\n' + fake.read().split('\n').filter((l) => l.includes('[scripted]')).slice(-12).join('\n'))
console.log(`  failures=${failures}`)
process.exit(failures === 0 ? 0 : 1)
