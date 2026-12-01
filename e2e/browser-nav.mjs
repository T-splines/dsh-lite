#!/usr/bin/env node
// Browser check of the two-way navigation between the full page and Lite:
//   full page "⋯" menu → "打开 Lite 页面" → /lite/?session=<id> → Lite shows the
//   same conversation → Lite's "完整页面" button → full page reopens that session.
//
// Not part of `npm run verify`: Playwright is not a project dependency. Run it
// against a throwaway dsh web started from `node e2e/run.mjs --prepare-only`
// (plus the fake model in `SCENARIO=chat` on FAKE_PORT), e.g.
//   node e2e/run.mjs --prepare-only
//   SCENARIO=chat PORT=8798 node e2e/fake-llm-server.mjs &
//   DSH_HOME=/tmp/dsh-lite-e2e/home dsh --profile web --no-open --port 0 > /tmp/web.log 2>&1 &
//   node e2e/browser-nav.mjs --log /tmp/web.log
// A fresh DSH_HOME shows a preview notice and an API-key onboarding gate; the
// script dismisses the notice and expects `$DSH_HOME/.credentials.yaml` to hold
// any placeholder (the fake model never uses it).
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'

const args = Object.fromEntries(process.argv.slice(2).map((arg, index, all) => arg.startsWith('--') ? [arg.slice(2), all[index + 1]] : null).filter(Boolean))
const LOG = args.log
if (LOG === undefined) { console.error('usage: node e2e/browser-nav.mjs --log <dsh web stdout> [--cwd <dir>]'); process.exit(2) }
const CWD = args.cwd ?? '/tmp/dsh-lite-e2e/cwd'

// Playwright is optional: look where it is installed on this machine.
const { chromium } = [null, `${homedir()}/ai/assistants/companion/web/package.json`, `${homedir()}/ai/content/novel-craft/e2e/package.json`]
  .map((root) => { try { return root === null ? require('playwright') : createRequire(root)('playwright') } catch { return null } })
  .find((mod) => mod !== null)
if (chromium === undefined) { console.error('browser-nav: playwright not found; install it or skip this check'); process.exit(2) }

let origin, token
for (const match of readFileSync(LOG, 'utf8').matchAll(/dsh web: (http:\/\/[^\s/]+)\/\?token=([A-Za-z0-9_-]+)/g)) { origin = match[1]; token = match[2] }
if (origin === undefined) { console.error(`browser-nav: no banner in ${LOG}`); process.exit(1) }
const exchange = await fetch(`${origin}/?token=${token}`, { redirect: 'manual' })
const cookie = (exchange.headers.getSetCookie?.() ?? []).find((c) => c.startsWith('dsh-auth-'))?.split(';')[0]
const headers = { cookie, origin, host: new URL(origin).host }
async function rpc(method, body) {
  const response = await fetch(`${origin}/api/${method}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: { args: body } }) })
  const envelope = await response.json()
  if (envelope?.result?.ok !== true) throw new Error(`${method}: ${JSON.stringify(envelope)}`)
  return envelope.result.value
}
const liteSession = async (id) => (await (await fetch(`${origin}/api/lite/session?id=${encodeURIComponent(id)}`, { headers })).json()).session

// 1. a session with one finished turn, so the full page shows the conversation
const MARK = `nav-${Date.now().toString(36)}`
const { sessionId } = await rpc('session/create', { request: { cwd: CWD } })
await rpc('session/prompt', { request: { requestId: randomUUID(), sessionId, mode: 'queue', content: [{ type: 'text', text: `please echo ${MARK}` }], clientTimeZone: 'UTC' } })
const deadline = Date.now() + 60_000
let done = false
while (Date.now() < deadline && !done) {
  const session = await liteSession(sessionId)
  done = session?.running === false && (session.messages ?? []).some((m) => m.role === 'assistant')
  if (!done) await new Promise((r) => setTimeout(r, 500))
}
if (!done) { console.error('browser-nav: the fake model never finished the turn (is SCENARIO=chat running on FAKE_PORT?)'); process.exit(1) }
console.log(`browser-nav: session ${sessionId} has a finished turn (${MARK})`)

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 200)}`) })
try {
  await page.goto(`${origin}/?token=${token}`)
  await page.waitForLoadState('networkidle')
  const notice = page.getByRole('button', { name: 'Continue', exact: true })
  if (await notice.count()) await notice.first().click()

  // 2. the handover Lite performs: write the selection store, reload, full page opens it
  await page.evaluate((id) => localStorage.setItem('dsh.sessions.current', JSON.stringify({ sessionId: id })), sessionId)
  await page.reload()
  await page.waitForLoadState('networkidle')
  await page.getByText(MARK, { exact: false }).first().waitFor({ timeout: 20_000 })
  console.log('browser-nav: full page reopened the session from dsh.sessions.current')

  // 3. full → Lite through the session header "More actions" menu (locale-dependent label)
  const item = page.getByText(/打开 Lite 页面|Open in Lite/).first()
  await page.getByRole('button', { name: 'More actions', exact: true }).click()
  await item.waitFor({ timeout: 10_000 })
  await item.click()
  await page.waitForURL((u) => u.pathname === '/lite/', { timeout: 15_000 })
  // Lite consumes ?session= and strips it from the address bar (history.replaceState),
  // so read the URL the document was actually loaded with.
  const loadedWith = await page.evaluate(() => performance.getEntriesByType('navigation')[0]?.name ?? page.url())
  if (new URL(loadedWith).searchParams.get('session') !== sessionId) throw new Error(`expected ?session=${sessionId}, got ${loadedWith}`)
  console.log(`browser-nav: full → lite: ${page.url()}`)

  // 4. Lite shows the same conversation, then hands back to the full page
  await page.getByText(MARK, { exact: false }).first().waitFor({ timeout: 20_000 })
  console.log('browser-nav: lite shows the carried-over conversation')
  // The button lives in the session drawer's footer; on wide viewports the drawer starts closed.
  const fullPage = page.locator('#fullPageButton')
  if (!(await fullPage.isVisible())) await page.locator('#sessionsButton').click()
  await fullPage.click()
  await page.waitForURL((u) => u.pathname === '/', { timeout: 15_000 })
  await page.waitForLoadState('networkidle')
  await page.getByText(MARK, { exact: false }).first().waitFor({ timeout: 20_000 })
  console.log('browser-nav: lite → full page: same conversation reopened')
  console.log(JSON.stringify({ ok: true, sessionId, errors: errors.length }))
  if (errors.length) console.log(`browser-nav: browser console errors:\n  ${errors.join('\n  ')}`)
} finally {
  await browser.close()
}
