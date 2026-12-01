#!/usr/bin/env node
// Fake OpenAI-compatible streaming server for the dsh-lite end-to-end run.
//
// Per request: if the conversation already carries a tool result for
// `ask_user_question`, echo that result back as text (so the driver can prove
// the Lite answer reached the model); otherwise emit a tool call to
// `ask_user_question` — the legacy blocking shape (no timeout parameter), i.e.
// exactly what the default tool schema sends. Content-based, so several
// sessions can share one server.
//
// Env: PORT (default 8798), SCENARIO (single | multi | skip | chat | scripted,
//      default single), LOG_REQUESTS=1 to print each request's shape.
// `scripted` replies from e2e/fake-scripts.mjs, chosen by a substring of the
// user's prompt; it powers the README screenshots (e2e/screenshots.mjs), so
// the conversations on camera are invented, never a real DSH_HOME's.
import { createServer } from 'node:http'
import { DEFAULT_REPLY, SCRIPTS } from './fake-scripts.mjs'

const PORT = Number(process.env.PORT ?? 8798)
const SCENARIO = process.env.SCENARIO ?? 'single'
const logRequests = process.env.LOG_REQUESTS === '1'
const SHARED = process.env.SHARED_DIR ?? '/tmp/dsh-lite-shared'
let served = 0

// Tool-argument shape (snake_case `multi_select`, as the tool schema declares).
const SCENARIOS = {
  single: [
    { id: 'q1', question: 'Ship it?', header: 'Confirm', options: [
      { label: 'Yes', description: 'go ahead' },
      { label: 'No', description: 'not yet' },
    ] },
  ],
  multi: [
    { id: 'q1', question: 'Which approach?', header: 'Approach', options: [
      { label: 'Option A (Recommended)', description: 'safe' },
      { label: 'Option B', description: 'fast' },
    ] },
    { id: 'q2', question: 'Which parts?', header: 'Scope', multi_select: true, options: [
      { label: 'Alpha' }, { label: 'Bravo' }, { label: 'Charlie' }, { label: 'Delta' },
    ] },
    { id: 'q3', question: 'Anything else?', header: 'Notes' },
  ],
}
// `skip` asks the same three questions; only the driver's answers differ.
SCENARIOS.skip = SCENARIOS.multi
// `chat` never calls a tool: it answers with text, for browser/UI scenarios that
// just need a session with a finished turn in it. `scripted` is below.
const CHAT_ANSWER = 'Hello from the fake model. Nothing to ask.'
const questions = SCENARIO === 'chat' || SCENARIO === 'scripted' ? [] : SCENARIOS[SCENARIO]
if (questions === undefined) {
  console.error(`[fake-llm] unknown SCENARIO ${SCENARIO}; known: ${Object.keys(SCENARIOS).join(', ')}`)
  process.exit(2)
}
const QUESTION_ARGS = JSON.stringify({ questions })

function chunk(id, delta, finish_reason) {
  return {
    id,
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model: 'fake-model',
    choices: [{ index: 0, delta, finish_reason }],
  }
}

function sse(res, frames) {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  })
  for (const frame of frames) res.write(`data: ${JSON.stringify(frame)}\n\n`)
  res.write('data: [DONE]\n\n')
  res.end()
}

const toolMessages = (messages) => (Array.isArray(messages) ? messages : []).filter((message) => message?.role === 'tool')

function toolResultText(messages) {
  const parts = []
  for (const message of toolMessages(messages)) {
    const content = message.content
    if (typeof content === 'string') parts.push(content)
    else if (Array.isArray(content)) {
      for (const item of content) if (typeof item?.text === 'string') parts.push(item.text)
    }
  }
  return parts.join(' | ').replace(/\s+/g, ' ').trim()
}

const server = createServer(async (req, res) => {
  if (!req.url?.includes('/chat/completions')) {
    res.writeHead(404, { 'content-type': 'application/json' }).end('{}')
    return
  }
  let body = ''
  for await (const data of req) body += data
  let parsed = {}
  try {
    parsed = JSON.parse(body)
  } catch {
    // shape logging only; behaviour does not depend on parsing
  }
  const id = `cmpl-${served + 1}`
  served += 1

  if (SCENARIO === 'scripted') {
    // The host appends its own user-role notes to the turn, so match against every
    // user message, not just the last one.
    const prompt = (parsed.messages ?? []).filter((message) => message?.role === 'user')
      .map((message) => typeof message.content === 'string' ? message.content : Array.isArray(message.content) ? message.content.map((part) => part?.text ?? '').join('\n') : '').join('\n')
    const script = Object.values(SCRIPTS).find((candidate) => prompt.includes(candidate.match))
    // Per turn: only tool results that follow the latest user message count.
    const messages = parsed.messages ?? []
    const lastUser = messages.map((message) => message?.role).lastIndexOf('user')
    const hasToolResult = messages.slice(lastUser + 1).some((message) => message?.role === 'tool')
    if (logRequests) console.log(`[fake-llm] #${served} [scripted] ${script ? Object.keys(SCRIPTS).find((key) => SCRIPTS[key] === script) : '(no script)'} toolResult=${hasToolResult} user=${JSON.stringify(prompt.slice(0, 100))} roles=${JSON.stringify((parsed.messages ?? []).map((m) => m?.role))}`)
    if (script?.tool && !hasToolResult) {
      const argumentsText = JSON.stringify(script.tool.arguments).replaceAll('{{SHARED}}', SHARED)
      sse(res, [
        chunk(id, { role: 'assistant', content: script.text ?? '', tool_calls: [
          { index: 0, id: `call_${script.tool.name}_1`, type: 'function', function: { name: script.tool.name, arguments: argumentsText } },
        ] }, null),
        chunk(id, {}, 'tool_calls'),
      ])
      return
    }
    const reply = hasToolResult ? (script?.after ?? `TOOL-RESULT ${toolResultText(parsed.messages)}`) : (script?.text ?? DEFAULT_REPLY)
    sse(res, [chunk(id, { role: 'assistant', content: '' }, null), chunk(id, { content: reply }, null), chunk(id, {}, 'stop')])
    return
  }

  if (questions.length > 0 && toolMessages(parsed.messages).length === 0) {
    if (logRequests) console.log(`[fake-llm] #${served} [${SCENARIO}] tools offered: ${JSON.stringify(parsed.tools?.map((tool) => tool.function?.name) ?? [])}`)
    sse(res, [
      chunk(id, { role: 'assistant', content: null, tool_calls: [
        { index: 0, id: 'call_ask_1', type: 'function', function: { name: 'ask_user_question', arguments: QUESTION_ARGS } },
      ] }, null),
      chunk(id, {}, 'tool_calls'),
    ])
    return
  }

  const echo = questions.length === 0 ? CHAT_ANSWER : toolResultText(parsed.messages)
  if (logRequests) console.log(`[fake-llm] #${served} [${SCENARIO}] tool result: ${echo.slice(0, 300) || '(none)'}`)
  sse(res, [
    chunk(id, { role: 'assistant', content: '' }, null),
    chunk(id, { content: `ANSWER-RECEIVED ${echo ? `[${echo}]` : '[no tool result]'}` }, null),
    chunk(id, {}, 'stop'),
  ])
})

server.on('error', (error) => {
  console.error(`[fake-llm] cannot listen on 127.0.0.1:${PORT}: ${error.code ?? error.message} (a stale fake from an earlier run?)`)
  process.exit(1)
})
// A throwaway server must never outlive the run that started it.
process.on('SIGTERM', () => server.close(() => process.exit(0)))
server.listen(PORT, '127.0.0.1', () => {
  console.log(`[fake-llm] listening on http://127.0.0.1:${PORT}/v1 (scenario ${SCENARIO})`)
})
