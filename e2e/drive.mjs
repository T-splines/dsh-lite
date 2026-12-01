#!/usr/bin/env node
// Drive the end-to-end question round trip against a freshly started dsh web.
//
// Why this exists: the unit tests use a fake gateway, so they cannot prove the
// real host's Remote bridge, the gateway's pending event, and Lite's mirror
// agree with each other. Here a fake model calls `ask_user_question`, the
// question must appear as a Lite card, Lite answers it, and the answer must
// come back to the model — all through the real web host.
//
// Usage: node e2e/drive.mjs --log <dsh web stdout> [--cwd <dir>] [--timeout-ms N] [--scenario single|multi|skip]
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const args = parseArgs(process.argv.slice(2))
const LOG = required('log')
const CWD = args.cwd ?? process.cwd()
const TIMEOUT_MS = Number(args['timeout-ms'] ?? 45_000)
const SCENARIO = args.scenario ?? 'single'
const TOKEN_RE = /dsh web: (http:\/\/[^\s/]+)\/\?token=([A-Za-z0-9_-]+)/g

// What Lite answers per scenario, and what must come back from the model.
// `skip` proves the protocol's explicit skip (`selected: []`) for a middle
// question while its neighbours keep their answers; `multi` covers a
// "(Recommended)" label, a multi-select, and a free-text answer in one call.
const SCENARIOS = {
  single: { count: 1, answers: [{ id: 'q1', selected: ['Yes'] }], expect: ['Yes'] },
  multi: {
    count: 3,
    answers: [
      { id: 'q1', selected: ['Option A (Recommended)'] },
      { id: 'q2', selected: ['Bravo', 'Delta'] },
      { id: 'q3', selected: [], custom: 'ship on Friday' },
    ],
    expect: ['Option A (Recommended)', 'Bravo', 'Delta', 'ship on Friday'],
  },
  skip: {
    count: 3,
    answers: [
      { id: 'q1', selected: ['Option B'] },
      { id: 'q2', selected: [] },
      { id: 'q3', selected: [], custom: 'noted' },
    ],
    expect: ['Option B', '"id":"q2","selected":[]', 'noted'],
  },
}
if (SCENARIOS[SCENARIO] === undefined) {
  console.error(`drive: unknown --scenario ${SCENARIO}; known: ${Object.keys(SCENARIOS).join(', ')}`)
  process.exit(2)
}
const plan = SCENARIOS[SCENARIO]

function parseArgs(list) {
  const out = {}
  for (let i = 0; i < list.length; i++) {
    if (!list[i].startsWith('--')) continue
    out[list[i].slice(2)] = list[i + 1]
    i++
  }
  return out
}
function required(name) {
  if (args[name] === undefined) {
    console.error(`drive: --${name} is required`)
    process.exit(2)
  }
  return args[name]
}
function fail(message) {
  console.error(`drive: ${message}`)
  process.exit(1)
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// 1. token + base URL from the web process banner
let origin, token
for (const match of readFileSync(LOG, 'utf8').matchAll(TOKEN_RE)) {
  origin = match[1]
  token = match[2]
}
if (origin === undefined) fail(`no 'dsh web: http://…/?token=…' line in ${LOG}`)

// 2. token -> auth cookie (303 + set-cookie; redirect must be manual)
const exchange = await fetch(`${origin}/?token=${token}`, { redirect: 'manual' })
const cookie = (exchange.headers.getSetCookie?.() ?? []).find((entry) => entry.startsWith('dsh-auth-'))?.split(';')[0]
if (cookie === undefined) fail(`token exchange returned HTTP ${exchange.status} without a dsh-auth cookie`)

const headers = { cookie, origin, host: new URL(origin).host }

async function rpc(method, args) {
  const response = await fetch(`${origin}/api/${method}`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: { args } }),
  })
  const envelope = await response.json()
  if (envelope?.result?.ok !== true) {
    fail(`${method} failed: ${JSON.stringify(envelope?.result?.error ?? envelope)}`)
  }
  return envelope.result.value
}

async function liteSession(sessionId) {
  const response = await fetch(`${origin}/api/lite/session?id=${encodeURIComponent(sessionId)}`, { headers })
  if (response.status !== 200) fail(`/api/lite/session -> HTTP ${response.status}`)
  return (await response.json()).session
}

async function waitFor(label, probe) {
  const deadline = Date.now() + TIMEOUT_MS
  let last
  while (Date.now() < deadline) {
    last = await probe()
    if (last !== undefined && last !== false) return last
    await sleep(300)
  }
  fail(`timeout waiting for ${label}; last=${JSON.stringify(last)?.slice(0, 300)}`)
}

// 3. new session in an isolated cwd, routed to the fake model by the profile patch
const { sessionId } = await rpc('session/create', { request: { cwd: CWD } })
console.log(`drive: session ${sessionId}`)

const accepted = await rpc('session/prompt', {
  request: {
    requestId: randomUUID(),
    sessionId,
    mode: 'queue',
    content: [{ type: 'text', text: 'Please ask me one question with ask_user_question, then tell me what I answered.' }],
    clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  },
})
if (accepted?.accepted !== true) fail('session/prompt was not accepted')

// 4. the question must surface as a Lite card (the legacy shape: no wait.callId)
const card = await waitFor('Lite question card', async () => {
  const session = await liteSession(sessionId)
  const call = session?.questions?.[0]
  return call?.state === 'live' && typeof call.callId === 'string' && call.callId.length > 0 ? call : undefined
})
const shown = card.questions?.map((question) => question.id) ?? []
if (shown.length !== plan.count) fail(`[ ${SCENARIO} ] card shows ${shown.length} questions, expected ${plan.count}: ${shown.join(',')}`)
console.log(`drive: [${SCENARIO}] Lite card up: callId=${card.callId} questions=${shown.join(',')}`)

// 5. answer from Lite; the full page is not connected at all in this run
const answer = await fetch(`${origin}/api/lite/answer`, {
  method: 'POST',
  headers: { ...headers, 'content-type': 'application/json' },
  body: JSON.stringify({ sessionId, callId: card.callId, answers: plan.answers }),
})
const answerBody = await answer.json()
if (answer.status !== 200 || answerBody?.ok !== true) fail(`/api/lite/answer -> HTTP ${answer.status} ${JSON.stringify(answerBody)}`)
console.log(`drive: [${SCENARIO}] answered from Lite: ${JSON.stringify(answerBody)}`)

// 6. the card clears and the turn finishes
await waitFor('card cleared', async () => ((await liteSession(sessionId))?.questions === undefined ? true : undefined))
const final = await waitFor('turn finished', async () => {
  const session = await liteSession(sessionId)
  if (session?.running !== false) return undefined
  const text = (session.messages ?? []).filter((message) => message.role === 'assistant').map((message) => message.text ?? '').join('\n')
  return text.length > 0 ? text : undefined
})
if (!final.includes('ANSWER-RECEIVED')) fail(`[ ${SCENARIO} ] model never saw the answer; last assistant text: ${final.slice(0, 300)}`)
for (const needle of plan.expect) {
  if (!final.includes(needle)) fail(`[ ${SCENARIO} ] expected ${JSON.stringify(needle)} in the tool result; last assistant text: ${final.slice(0, 400)}`)
}
console.log(`drive: [${SCENARIO}] model received the Lite answer: ${final.slice(0, 240)}`)
console.log(JSON.stringify({ ok: true, scenario: SCENARIO, sessionId, callId: card.callId }))
process.exit(0)
