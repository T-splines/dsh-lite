import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { apply, compactActivity, compactActivityTrail, compactApproval, compactBreakdown, compactPlan, compactQuestions, compactUsage } from '../lib/index.js'

function fakeContext(services) {
  const listeners = new Map()
  const ctx = {
    logger: { info() {}, warn() {} },
    effect(fn) {
      return fn()
    },
    get(name) {
      return services[name]
    },
    ...services,
    on(name, listener, options) {
      const list = listeners.get(name) ?? []
      if (options?.prepend === true) list.unshift(listener)
      else list.push(listener)
      listeners.set(name, list)
      return () => {
        const index = list.indexOf(listener)
        if (index >= 0) list.splice(index, 1)
      }
    },
    inject(deps, callback) {
      for (const dep of deps) assert.ok(services[dep] !== undefined, `missing service ${dep}`)
      callback(ctx)
    },
    // Run the collected waterfall listeners, outermost first.
    async dispatch(name, request, inner = () => {
      throw Object.assign(new Error('no user-questions answerer accepted the request'), { code: 'NO_PROVIDER' })
    }) {
      const list = [...(listeners.get(name) ?? [])]
      const run = (index) => {
        if (index >= list.length) return Promise.resolve().then(inner)
        return Promise.resolve().then(() => list[index].call(ctx, request, () => run(index + 1)))
      }
      return run(0)
    },
  }
  return ctx
}

function harness(overrides = {}, options = {}) {
  const staticRoutes = []
  const apiRoutes = []
  const calls = {
    prompt: null,
    model: null,
    cancel: null,
    create: null,
    createWorkspace: null,
    fork: null,
    permissions: null,
    queue: null,
    command: null,
    rename: null,
    archive: null,
    unarchive: null,
    pin: null,
    resolved: null,
    commandsList: 0,
    listAgent: null,
    listService: null,
    catalog: 0,
    presets: 0,
  }
  const headers = new Map([
    ['s1', { id: 's1', cwd: '/work/alpha', origin: 'user', createdAt: 100 }],
    ['s2', { id: 's2', cwd: '/work/beta', origin: 'subagent', createdAt: 200 }],
    ['s3', { id: 's3', cwd: '/work/gamma', origin: 'user', createdAt: 300 }],
  ])
  const hints = new Map([
    ['s1', { title: 'Alpha work', sessionListMetadata: { blank: false, lastPromptAt: 100 } }],
    ['s3', { title: '', sessionListMetadata: { blank: false, lastPromptAt: 900 } }],
  ])
  for (const [id, values] of options.hints ?? []) hints.set(id, values)
  for (const [id, header] of options.headers ?? []) headers.set(id, header)
  const events = options.events ?? [
    {
      type: 'user/message',
      seq: 10,
      time: 10,
      data: { role: 'user', source: { kind: 'user', rpcId: 'rpc-1' }, content: [{ type: 'text', text: 'latest ask' }] },
    },
    {
      type: 'user/message',
      seq: 11,
      time: 10,
      data: { role: 'user', source: { kind: 'runtime-context' }, content: [{ type: 'text', text: 'injected note' }] },
    },
    {
      type: 'assistant/message',
      seq: 12,
      time: 11,
      data: { message: { role: 'assistant', content: [{ type: 'text', text: 'latest answer' }] } },
    },
  ]
  const cursor = options.cursor ?? events.at(-1)?.seq ?? -1
  const archivedSessionIds = [...(options.archivedSessionIds ?? [])]
  const pinnedSessionIds = [...(options.pinnedSessionIds ?? [])]
  const presetCommands = {
    list(agent) {
      calls.listService = 'preset'
      calls.listAgent = agent
      return [
        { name: 'compact', description: '压缩上下文', input: { hint: '[instructions]' } },
        { name: 'goal', description: 'Set or view the goal', input: { hint: '[<objective>|clear|edit <objective>|pause|resume]' } },
      ]
    },
    async execute(agent, line, attachments) {
      calls.command = { agent, line, attachments }
      return { commandId: 'cmd-preset', result: { kind: 'success', text: 'preset command ran' } }
    },
  }
  const hostCommands = {
    list(agent) {
      calls.commandsList += 1
      calls.listAgent = agent
      calls.listService = 'host'
      return [
        { name: 'compact', description: '压缩上下文', input: { hint: '[instructions]' } },
        { name: 'goal', description: 'Set or view the goal', input: { hint: '[<objective>|clear|edit <objective>|pause|resume]' } },
        { name: 'nodesc' },
      ]
    },
    async execute(agent, line, attachments) {
      calls.command = { agent, line, attachments }
      if (line === '/nope') return undefined
      if (line === '/broken') throw Object.assign(new Error('command exploded'), { code: 'COMMAND_BROKEN' })
      return {
        commandId: 'cmd-1',
        result: line.startsWith('/goal')
          ? { kind: 'success', text: 'goal updated' }
          : { kind: 'success', text: 'compacted' },
      }
    },
  }
  const services = {
    permissionPresets: {
      catalog() {
        return {
          options: [
            { value: 'read-only', name: '只读', description: '只读沙箱，越界时询问' },
            { value: 'workspace-write', name: '工作区写入', description: '可写工作区，越界时询问' },
            { value: 'danger-full-access', name: '完全访问', description: '不询问' },
          ],
        }
      },
      current() {
        return options.currentPreset ?? 'danger-full-access'
      },
      set(_session, preset) {
        calls.permissions = { preset }
        if (preset === 'invalid') throw Object.assign(new Error('unknown permission preset'), { code: 'permission/unknown-preset' })
        options.currentPreset = preset
      },
    },
    webServer: {
      register(route) {
        staticRoutes.push(route)
        return () => {}
      },
    },
    connection: {
      fetch: {
        register(route) {
          apiRoutes.push(route)
          return () => {}
        },
      },
    },
    sessionProjectionCache: {
      cachedSnapshot(header) {
        const values = hints.get(header?.id)
        return values === undefined ? undefined : { values }
      },
    },
    sessionProjections: {
      cachedSnapshot() {
        return undefined
      },
    },
    sessionQuery: {
      async listSessions() {
        if (options.records !== undefined) return options.records
        return [
          { header: headers.get('s1'), live: false },
          { header: headers.get('s2'), live: false },
          { header: headers.get('s3'), live: true },
        ]
      },
      async observeSession(id) {
        return {
          source: 'prepared',
          header: headers.get(id),
          events,
          cursor,
          [Symbol.dispose]() {},
        }
      },
    },
    sessionController: {
      async modelCatalog() {
        calls.catalog += 1
        if (options.catalog !== undefined) return options.catalog(calls.catalog)
        return {
          default: { provider: 'deepseek', model: 'v4' },
          groups: [{ id: 'deepseek', name: 'DeepSeek', models: [{ id: 'v4', name: 'V4' }] }],
        }
      },
      async prompt(request) {
        calls.prompt = request
        return { accepted: true }
      },
      async selectModel(request) {
        calls.model = request
        return { selected: { provider: request.provider, model: request.model } }
      },
      cancel(request) {
        calls.cancel = request
        return { accepted: true }
      },
      async create(request) {
        calls.create = request
        return { sessionId: 'new-session' }
      },
      async fork(request) {
        calls.fork = request
        if (request.sessionId === 'missing') throw Object.assign(new Error('session not found'), { code: 'SESSION_NOT_FOUND' })
        return { sessionId: 'forked-session' }
      },
      async resolveAgent(id) {
        calls.resolved = id
        if (id === 'missing') {
          return { error: { code: 'session/not-found', message: `session "${id}" not found` } }
        }
        return {
          agent: {
            id: `agent-${id}`,
            session: { id },
            ...options.scopedCommands === true
              ? { ctx: { get: (name) => (name === 'commands' ? presetCommands : undefined) } }
              : {},
          },
        }
      },
      async updateQueue(request) {
        calls.queue = request
        return { accepted: true }
      },
      async rename(request) {
        calls.rename = request
        return { title: request.title.trim(), seq: 101 }
      },
    },
    workspaceRegistry: {
      list() {
        return options.workspaces ?? [
          { id: 'w-alpha', path: '/work/alpha', title: 'Alpha', sessionIds: ['s1'] },
          { id: 'w-beta', path: '/work/beta', title: 'Beta', sessionIds: ['s2'] },
        ]
      },
      get archivedSessionIds() {
        return archivedSessionIds
      },
      get pinnedSessionIds() {
        return pinnedSessionIds
      },
    },
    workspaceController: {
      async archiveSession(request) {
        calls.archive = request
        if (!archivedSessionIds.includes(request.sessionId)) archivedSessionIds.push(request.sessionId)
        return { archivedSessionIds: [...archivedSessionIds] }
      },
      async unarchiveSession(request) {
        calls.unarchive = request
        const index = archivedSessionIds.indexOf(request.sessionId)
        if (index >= 0) archivedSessionIds.splice(index, 1)
        return { archivedSessionIds: [...archivedSessionIds] }
      },
      async pinSession(request) {
        calls.pin = { action: 'pin', ...request }
        if (!pinnedSessionIds.includes(request.sessionId)) pinnedSessionIds.unshift(request.sessionId)
        return { pinnedSessionIds: [...pinnedSessionIds] }
      },
      async unpinSession(request) {
        calls.pin = { action: 'unpin', ...request }
        const index = pinnedSessionIds.indexOf(request.sessionId)
        if (index >= 0) pinnedSessionIds.splice(index, 1)
        return { pinnedSessionIds: [...pinnedSessionIds] }
      },
      async create(request) {
        calls.createWorkspace = request
        return {
          workspace: { id: 'w-created', path: request.path, title: 'Created' },
          created: true,
        }
      },
    },
    commands: hostCommands,
    agentPresets: {
      async remoteExportList() {
        calls.presets += 1
        return {
          presets: [
            { id: 'web', name: 'Web', isDefault: true },
            { id: 'llama', name: 'Llama', description: '本地模型' },
            { id: 'broken', name: 'Broken', broken: 'activation failed' },
          ],
        }
      },
    },
    agents: undefined,
    ...overrides,
  }
  const ctx = fakeContext(services)
  apply(ctx)
  return { staticRoutes, apiRoutes, calls, headers, hints, events, dispatch: ctx.dispatch }
}

function api(h, path) {
  const route = h.apiRoutes.find((candidate) => candidate.path === path)
  assert.ok(route !== undefined, `missing route ${path}`)
  return route
}

function post(h, path, body) {
  return api(h, path).fetch(new Request(`http://local${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))
}

function get(h, path) {
  return api(h, path.split('?')[0]).fetch(new Request(`http://local${path}`))
}

test('apply mounts redirect, assets, compact API, and command routes', () => {
  const h = harness()
  assert.ok(h.staticRoutes.some((route) => route.path === '/lite' && route.kind === 'exact'))
  assert.ok(h.staticRoutes.some((route) => route.path === '/lite/'))
  assert.ok(h.staticRoutes.some((route) => route.path === '/lite/i18n.js'))
  assert.ok(h.staticRoutes.some((route) => route.path === '/lite/theme.css'))
  assert.ok(h.staticRoutes.some((route) => route.path === '/lite/theme.js'))
  assert.ok(h.staticRoutes.some((route) => route.path === '/lite/question-answers.js'))
  assert.deepEqual(
    h.apiRoutes.map((route) => `${route.methods.join(',')} ${route.path}`),
    [
      'GET /api/lite/bootstrap',
      'GET /api/lite/session',
      'GET /api/lite/insights',
      'GET /api/lite/activity',
      'GET /api/lite/history',
      'POST /api/lite/queue',
      'POST /api/lite/prompt',
      'POST /api/lite/model',
      'POST /api/lite/cancel',
      'POST /api/lite/new',
      'POST /api/lite/fork',
      'GET,POST /api/lite/permissions',
      'POST /api/lite/rename',
      'POST /api/lite/archive',
      'POST /api/lite/unarchive',
      'POST /api/lite/pin',
      'GET /api/lite/archived',
      'GET /api/lite/sessions',
      'POST /api/lite/answer',
      'POST /api/lite/approval',
      'POST /api/lite/workspace',
      'GET /api/lite/commands',
      'POST /api/lite/command',
    ],
  )
})

test('/lite redirects to /lite/', () => {
  const h = harness()
  const route = h.staticRoutes.find((candidate) => candidate.path === '/lite')
  let head = null
  route.handler({ method: 'GET' }, {
    writeHead(status, headers) {
      head = { status, headers }
    },
    end() {},
  })
  assert.deepEqual(head, { status: 302, headers: { location: '/lite/' } })
})

test('the static shell is served with a strict CSP', () => {
  const h = harness()
  const route = h.staticRoutes.find((candidate) => candidate.path === '/lite/index.html')
  let response = null
  route.handler({ method: 'GET' }, {
    writeHead(status, headers) {
      response = { status, headers }
    },
    end(body) {
      response.body = body
    },
  })
  assert.equal(response.status, 200)
  assert.match(response.headers['content-security-policy'], /script-src 'self'/)
  assert.match(String(response.body), /DSH Lite/)
  assert.match(String(response.body), /app\.js\?v=\d+/)
})

test('the i18n module is served as part of the shell', () => {
  const h = harness()
  const route = h.staticRoutes.find((candidate) => candidate.path === '/lite/i18n.js')
  assert.ok(route !== undefined, 'missing /lite/i18n.js')
  let response = null
  route.handler({ method: 'GET' }, {
    writeHead(status, headers) {
      response = { status, headers }
    },
    end(body) {
      response.body = body
    },
  })
  assert.equal(response.status, 200)
  assert.match(response.headers['content-type'], /text\/javascript/)
  assert.match(String(response.body), /EN_TRANSLATIONS/)
})

test('the PWA shell version stays in sync across index and sw', () => {
  const index = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
  const version = sw.match(/CACHE = 'dsh-lite-v(\d+)'/)?.[1]
  assert.ok(version !== undefined, 'sw.js must declare a dsh-lite-vN cache')
  assert.match(index, new RegExp(`style\\.css\\?v=${version}`))
  assert.match(index, new RegExp(`theme\\.css\\?v=${version}`))
  assert.match(index, new RegExp(`app\\.js\\?v=${version}`))
  assert.match(sw, new RegExp(`/lite/app\\.js\\?v=${version}`))
  assert.match(sw, new RegExp(`/lite/style\\.css\\?v=${version}`))
  assert.match(sw, new RegExp(`/lite/theme\\.css\\?v=${version}`))
  assert.match(sw, new RegExp(`/lite/theme\\.js\\?v=${version}`))
})

test('bootstrap returns newest non-subagent rows with titles from hints', async () => {
  const h = harness()
  const response = await api(h, '/api/lite/bootstrap').fetch(new Request('http://local/api/lite/bootstrap?refresh=1'))
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.ok, true)
  assert.deepEqual(body.sessions.map((row) => row.id), ['s3', 's1'])
  assert.deepEqual(body.sessions.map((row) => row.title), ['gamma', 'Alpha work'])
  assert.deepEqual(body.sessions.map((row) => row.workspaceId), [null, 'w-alpha'])
  assert.deepEqual(body.sessions.map((row) => row.workspaceTitle), [undefined, 'Alpha'])
  assert.deepEqual(body.sessions.map((row) => row.createdAt), [300, 100])
  assert.deepEqual(body.models.groups[0].models, [{ id: 'v4', name: 'V4' }])
  assert.deepEqual(body.presets, [
    { id: 'web', name: 'Web', isDefault: true },
    { id: 'llama', name: 'Llama', description: '本地模型' },
    { id: 'broken', name: 'Broken', broken: 'activation failed' },
  ])
  assert.deepEqual(body.workspaces, [
    { id: 'w-alpha', title: 'Alpha', path: '/work/alpha' },
    { id: 'w-beta', title: 'Beta', path: '/work/beta' },
  ])
})

test('session returns the newest segment, goal, model, waiting state, and queue', async () => {
  const h = harness({}, {
    hints: [[
      's1',
      {
        title: 'Alpha work',
        modelSelection: { next: { provider: 'deepseek', model: 'v4' } },
        userQuestions: { active: [{ id: 'q1' }], settled: [] },
        goal: {
          goal: { id: 'g1', objective: 'ship the lite page', phase: 'active', maxGoalRounds: 20 },
          roundsStarted: 3,
        },
        inbox: {
          'next-turn': [
            { id: 'u1', content: [{ type: 'text', text: 'queued text' }], source: { kind: 'user' } },
          ],
        },
        contextPressure: { pressureTokens: 9000, projectedTokens: 10000, contextWindow: 50000 },
        sessionListMetadata: { blank: false, lastPromptAt: 42 },
      },
    ]],
  })
  const response = await api(h, '/api/lite/session').fetch(new Request('http://local/api/lite/session?id=s1'))
  const body = await response.json()
  assert.equal(body.ok, true)
  assert.equal(body.session.title, 'Alpha work')
  assert.equal(body.session.waiting, true)
  assert.equal(body.session.cursor, 12)
  assert.equal(body.session.running, false)
  assert.deepEqual(body.session.model, { provider: 'deepseek', model: 'v4' })
  assert.deepEqual(body.session.context, { used: 10000, window: 50000, percent: 20 })
  assert.deepEqual(body.session.goal, {
    id: 'g1',
    objective: 'ship the lite page',
    phase: 'active',
    roundsStarted: 3,
    maxGoalRounds: 20,
  })
  assert.deepEqual(body.session.messages, [
    { role: 'user', text: 'latest ask', time: 10, seq: 10 },
    { role: 'assistant', text: 'latest answer', time: 11, seq: 12 },
  ])
  assert.equal(body.session.reset, false)
  assert.equal(body.session.historyCursor, 10)
  assert.equal(body.session.historyHasMore, true)
  assert.equal(body.session.gap, false)
  assert.deepEqual(body.session.queued, [
    { id: 'u1', text: 'queued text', target: 'next-turn', steerable: false, editable: true },
  ])
})

test('session surfaces command runs, command errors, and model failures', async () => {
  const events = [
    { type: 'user/message', seq: 1, time: 1, data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'run it' }] } },
    { type: 'command/run', seq: 2, time: 2, data: { name: 'compact', args: '', source: { kind: 'user' } } },
    { type: 'command/done', seq: 3, time: 3, data: { kind: 'success', text: 'compacted' } },
    { type: 'turn/end', seq: 4, time: 4, data: { turn: 1, reason: { kind: 'error', error: { message: 'rate limited', code: 'RATE_LIMIT' } } } },
  ]
  const h = harness({}, { events })
  const response = await api(h, '/api/lite/session').fetch(new Request('http://local/api/lite/session?id=s1'))
  const body = await response.json()
  assert.deepEqual(body.session.messages.map((message) => message.role), ['user', 'command', 'system', 'error'])
  assert.equal(body.session.messages[2].text, 'compacted')
  assert.equal(body.session.messages[3].text, '模型调用失败 (RATE_LIMIT)：rate limited')
  assert.equal(body.session.historyCursor, 1)
})

test('session returns only the state payload when the cursor is unchanged', async () => {
  const h = harness()
  const response = await api(h, '/api/lite/session').fetch(new Request('http://local/api/lite/session?id=s1&after=12'))
  const body = await response.json()
  assert.equal(body.ok, true)
  assert.deepEqual(body.session.messages, [])
  assert.equal(body.session.reset, false)
  assert.equal(body.session.cursor, 12)
  assert.equal(body.session.historyCursor, undefined)
  assert.equal(body.session.historyHasMore, undefined)
  assert.equal(body.session.title, 'Alpha work')
})

test('session streams only messages newer than the client cursor', async () => {
  const events = [
    { type: 'user/message', seq: 1, time: 1, data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'old ask' }] } },
    { type: 'assistant/message', seq: 2, time: 2, data: { message: { content: [{ type: 'text', text: 'old answer' }] } } },
    { type: 'user/message', seq: 3, time: 3, data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'new ask' }] } },
    { type: 'tool/call', seq: 4, time: 4, data: { name: 'read' } },
    { type: 'assistant/message', seq: 5, time: 5, data: { message: { content: [{ type: 'text', text: 'new answer' }] } } },
  ]
  const h = harness({}, { events })
  const response = await api(h, '/api/lite/session').fetch(new Request('http://local/api/lite/session?id=s1&after=2'))
  const body = await response.json()
  assert.equal(body.session.reset, false)
  assert.deepEqual(body.session.messages.map((message) => message.seq), [3, 5])
  assert.equal(body.session.cursor, 5)
  assert.equal(body.session.historyCursor, undefined)
})

test('session resets to a fresh segment when the client cursor is ahead or too old', async () => {
  const ahead = harness()
  const aheadBody = await (await api(ahead, '/api/lite/session').fetch(new Request('http://local/api/lite/session?id=s1&after=99'))).json()
  assert.equal(aheadBody.session.reset, true)
  assert.deepEqual(aheadBody.session.messages.map((message) => message.seq), [10, 12])
  assert.equal(aheadBody.session.historyCursor, 10)

  const events = [{ type: 'user/message', seq: 0, time: 0, data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'ask' }] } }]
  for (let seq = 1; seq <= 70; seq += 1) {
    events.push({ type: 'assistant/message', seq, time: seq, data: { message: { content: [{ type: 'text', text: `a${seq}` }] } } })
  }
  const old = harness({}, { events })
  const oldBody = await (await api(old, '/api/lite/session').fetch(new Request('http://local/api/lite/session?id=s1&after=0'))).json()
  assert.equal(oldBody.session.reset, true)
  assert.equal(oldBody.session.messages[0].text, 'ask')
  assert.equal(oldBody.session.messages.length, 13)
  assert.equal(oldBody.session.historyCursor, 59)
})

test('session rejects a malformed client cursor', async () => {
  const h = harness()
  const response = await api(h, '/api/lite/session').fetch(new Request('http://local/api/lite/session?id=s1&after=abc'))
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error.code, 'lite/bad-request')
})

test('session reports an empty log without paging', async () => {
  const h = harness({}, { events: [], cursor: -1 })
  const response = await api(h, '/api/lite/session').fetch(new Request('http://local/api/lite/session?id=s1'))
  const body = await response.json()
  assert.deepEqual(body.session.messages, [])
  assert.equal(body.session.historyCursor, null)
  assert.equal(body.session.historyHasMore, false)
  assert.equal(body.session.gap, false)
  assert.deepEqual(body.session.queued, [])
})

test('history pages backwards through human prompts, replies, and commands', async () => {
  const h = harness()
  const response = await api(h, '/api/lite/history').fetch(new Request('http://local/api/lite/history?id=s1&beforeSeq=12'))
  const body = await response.json()
  assert.equal(body.ok, true)
  assert.deepEqual(body.messages.map((message) => message.seq), [10])
  assert.equal(body.nextBeforeSeq, 10)
  assert.equal(body.hasMore, false)

  const second = await api(h, '/api/lite/history').fetch(new Request('http://local/api/lite/history?id=s1&beforeSeq=13'))
  assert.deepEqual((await second.json()).messages.map((message) => message.seq), [10, 12])

  const empty = await api(h, '/api/lite/history').fetch(new Request('http://local/api/lite/history?id=s1&beforeSeq=10'))
  assert.deepEqual((await empty.json()).messages, [])
})

test('history rejects a malformed beforeSeq', async () => {
  const h = harness()
  const response = await api(h, '/api/lite/history').fetch(new Request('http://local/api/lite/history?id=s1&beforeSeq=abc'))
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error.code, 'lite/bad-request')
})

test('session rejects a missing id', async () => {
  const h = harness()
  const response = await api(h, '/api/lite/session').fetch(new Request('http://local/api/lite/session'))
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error.code, 'lite/bad-request')
})

test('queue forwards edit, remove, and steer actions', async () => {
  const h = harness()
  const edit = await post(h, '/api/lite/queue', { sessionId: 's1', itemId: 'u1', action: 'edit', text: 'new text' })
  assert.equal((await edit.json()).accepted, true)
  assert.deepEqual(h.calls.queue, {
    sessionId: 's1',
    itemId: 'u1',
    action: { kind: 'edit', content: [{ type: 'text', text: 'new text' }] },
  })

  await post(h, '/api/lite/queue', { sessionId: 's1', itemId: 'u1', action: 'remove' })
  assert.deepEqual(h.calls.queue, { sessionId: 's1', itemId: 'u1', action: { kind: 'remove' } })

  await post(h, '/api/lite/queue', { sessionId: 's1', itemId: 'u1', action: 'steer' })
  assert.deepEqual(h.calls.queue, { sessionId: 's1', itemId: 'u1', action: { kind: 'steer' } })
})

test('queue rejects invalid actions and blank or oversized edits', async () => {
  const h = harness()
  const badAction = await post(h, '/api/lite/queue', { sessionId: 's1', itemId: 'u1', action: 'promote' })
  assert.equal(badAction.status, 400)
  const blank = await post(h, '/api/lite/queue', { sessionId: 's1', itemId: 'u1', action: 'edit', text: '   ' })
  assert.equal(blank.status, 400)
  const huge = await post(h, '/api/lite/queue', { sessionId: 's1', itemId: 'u1', action: 'edit', text: 'x'.repeat(4001) })
  assert.equal(huge.status, 413)
  const missing = await post(h, '/api/lite/queue', { sessionId: 's1', action: 'remove' })
  assert.equal(missing.status, 400)
})

test('commands lists compact descriptors and caches them per session', async () => {
  const h = harness()
  const first = await api(h, '/api/lite/commands').fetch(new Request('http://local/api/lite/commands?id=cmd-a'))
  const body = await first.json()
  assert.equal(body.ok, true)
  assert.deepEqual(body.commands, [
    { name: 'compact', description: '压缩上下文', hint: '[instructions]' },
    { name: 'goal', description: 'Set or view the goal', hint: '[<objective>|clear|edit <objective>|pause|resume]' },
    { name: 'nodesc', hint: '' },
  ])
  assert.equal(h.calls.resolved, 'cmd-a')
  assert.equal(h.calls.commandsList, 1)
  assert.equal(h.calls.listService, 'host')
  // The registry must receive the agent itself, never the {agent}/{error} wrapper.
  assert.deepEqual(h.calls.listAgent, { id: 'agent-cmd-a', session: { id: 'cmd-a' } })

  await api(h, '/api/lite/commands').fetch(new Request('http://local/api/lite/commands?id=cmd-a'))
  assert.equal(h.calls.commandsList, 1)

  await api(h, '/api/lite/commands').fetch(new Request('http://local/api/lite/commands?id=cmd-a&refresh=1'))
  assert.equal(h.calls.commandsList, 2)
})

test('commands resolve the registry nearest to the agent (preset realm)', async () => {
  const h = harness({}, { scopedCommands: true })
  const response = await api(h, '/api/lite/commands').fetch(new Request('http://local/api/lite/commands?id=cmd-preset'))
  const body = await response.json()
  assert.deepEqual(body.commands.map((command) => command.name), ['compact', 'goal'])
  assert.equal(h.calls.listService, 'preset')
  assert.equal(h.calls.listAgent.id, 'agent-cmd-preset')
  assert.equal(typeof h.calls.listAgent.ctx.get('commands').list, 'function')

  const executed = await post(h, '/api/lite/command', { sessionId: 'cmd-preset', line: '/compact' })
  assert.equal((await executed.json()).result.text, 'preset command ran')
  assert.equal(h.calls.command.agent.id, 'agent-cmd-preset')
})

test('commands report an unresolved session instead of a missing agent', async () => {
  const h = harness()
  const list = await api(h, '/api/lite/commands').fetch(new Request('http://local/api/lite/commands?id=missing'))
  const listBody = await list.json()
  assert.equal(listBody.ok, false)
  assert.equal(listBody.error.code, 'session/not-found')

  const run = await post(h, '/api/lite/command', { sessionId: 'missing', line: '/compact' })
  const runBody = await run.json()
  assert.equal(runBody.ok, false)
  assert.equal(runBody.error.code, 'session/not-found')
})

test('bootstrap refresh bypasses the model catalog cache', async () => {
  const h = harness({}, {
    catalog: (round) => ({
      default: { provider: 'p', model: `m${round}` },
      groups: [{ id: 'p', name: 'P', models: [{ id: `m${round}`, name: `M${round}` }] }],
    }),
  })
  const first = await (await api(h, '/api/lite/bootstrap').fetch(new Request('http://local/api/lite/bootstrap?refresh=1'))).json()
  const second = await (await api(h, '/api/lite/bootstrap').fetch(new Request('http://local/api/lite/bootstrap?refresh=1'))).json()
  assert.equal(first.models.groups[0].models[0].id, 'm1')
  assert.equal(second.models.groups[0].models[0].id, 'm2')
  assert.equal(h.calls.catalog, 2)
})

test('command executes slash commands and reports unknown ones', async () => {
  const h = harness()
  const compact = await post(h, '/api/lite/command', { sessionId: 'cmd-b', line: '/compact' })
  const compactBody = await compact.json()
  assert.equal(compactBody.ok, true)
  assert.equal(compactBody.executed, true)
  assert.deepEqual(compactBody.result, { kind: 'success', text: 'compacted' })
  assert.deepEqual(h.calls.command, { agent: { id: 'agent-cmd-b', session: { id: 'cmd-b' } }, line: '/compact', attachments: [] })

  const unknown = await post(h, '/api/lite/command', { sessionId: 'cmd-b', line: '/nope' })
  assert.deepEqual(await unknown.json(), { ok: true, executed: false })

  const goal = await post(h, '/api/lite/command', { sessionId: 'cmd-b', line: '/goal pause' })
  assert.equal((await goal.json()).result.text, 'goal updated')
  assert.equal(h.calls.command.line, '/goal pause')
})

test('command rejects non-slash lines and reports execution failures', async () => {
  const h = harness()
  const invalid = await post(h, '/api/lite/command', { sessionId: 'cmd-c', line: 'hello' })
  assert.equal(invalid.status, 400)
  const missing = await post(h, '/api/lite/command', { line: '/compact' })
  assert.equal(missing.status, 400)

  const broken = await post(h, '/api/lite/command', { sessionId: 'cmd-c', line: '/broken' })
  const body = await broken.json()
  assert.equal(body.ok, false)
  assert.equal(body.error.code, 'COMMAND_BROKEN')
})

test('prompt forwards a queue-mode text part and rejects blank text', async () => {
  const h = harness()
  const ok = await post(h, '/api/lite/prompt', { sessionId: 's1', text: 'hi' })
  assert.equal((await ok.json()).accepted, true)
  assert.equal(h.calls.prompt.sessionId, 's1')
  assert.equal(h.calls.prompt.mode, 'queue')
  assert.deepEqual(h.calls.prompt.content, [{ type: 'text', text: 'hi' }])
  assert.equal(typeof h.calls.prompt.requestId, 'string')

  const blank = await post(h, '/api/lite/prompt', { sessionId: 's1', text: '  ' })
  assert.equal(blank.status, 400)
})

test('prompt forwards image content parts after the text part', async () => {
  const h = harness()
  const response = await post(h, '/api/lite/prompt', {
    sessionId: 's1',
    text: 'what is this?',
    images: [{ mediaType: 'image/png', data: TINY_PNG, name: 'shot.png' }],
  })
  assert.equal((await response.json()).accepted, true)
  assert.deepEqual(h.calls.prompt.content, [
    { type: 'text', text: 'what is this?' },
    { type: 'image', mediaType: 'image/png', data: TINY_PNG, name: 'shot.png' },
  ])
  assert.equal(typeof h.calls.prompt.requestId, 'string')
})

test('prompt accepts an image-only message', async () => {
  const h = harness()
  const response = await post(h, '/api/lite/prompt', {
    sessionId: 's1',
    images: [{ mediaType: 'image/png', data: TINY_PNG }],
  })
  assert.equal((await response.json()).accepted, true)
  assert.deepEqual(h.calls.prompt.content, [{ type: 'image', mediaType: 'image/png', data: TINY_PNG }])
})

test('prompt rejects malformed, mismatched, or oversized images', async () => {
  const h = harness()
  const badType = await post(h, '/api/lite/prompt', {
    sessionId: 's1',
    text: 'x',
    images: [{ mediaType: 'image/svg+xml', data: TINY_PNG }],
  })
  assert.equal(badType.status, 400)

  const mismatched = await post(h, '/api/lite/prompt', {
    sessionId: 's1',
    text: 'x',
    images: [{ mediaType: 'image/jpeg', data: TINY_PNG }],
  })
  assert.equal(mismatched.status, 400)

  const badBase64 = await post(h, '/api/lite/prompt', {
    sessionId: 's1',
    text: 'x',
    images: [{ mediaType: 'image/png', data: 'not base64' }],
  })
  assert.equal(badBase64.status, 400)

  const tooMany = await post(h, '/api/lite/prompt', {
    sessionId: 's1',
    text: 'x',
    images: Array.from({ length: 5 }, () => ({ mediaType: 'image/png', data: TINY_PNG })),
  })
  assert.equal(tooMany.status, 413)

  const oversized = Buffer.alloc(2 * 1024 * 1024 + 1)
  oversized.set([0x89, 0x50, 0x4e, 0x47])
  const tooLarge = await post(h, '/api/lite/prompt', {
    sessionId: 's1',
    text: 'x',
    images: [{ mediaType: 'image/png', data: oversized.toString('base64') }],
  })
  assert.equal(tooLarge.status, 413)
  assert.equal((await tooLarge.json()).error.code, 'lite/too-large')

  const chunk = Buffer.alloc(1_600_000)
  chunk.set([0x89, 0x50, 0x4e, 0x47])
  const tooMuchTotal = await post(h, '/api/lite/prompt', {
    sessionId: 's1',
    text: 'x',
    images: Array.from({ length: 4 }, () => ({ mediaType: 'image/png', data: chunk.toString('base64') })),
  })
  assert.equal(tooMuchTotal.status, 413)
})

test('model, cancel, and new forward compact requests', async () => {
  const h = harness()
  const model = await post(h, '/api/lite/model', { sessionId: 's1', provider: 'deepseek', model: 'v4' })
  assert.equal((await model.json()).selected.model, 'v4')
  assert.deepEqual(h.calls.model, { sessionId: 's1', provider: 'deepseek', model: 'v4' })

  const cancel = await post(h, '/api/lite/cancel', { sessionId: 's1' })
  assert.equal((await cancel.json()).accepted, true)
  assert.deepEqual(h.calls.cancel, { sessionId: 's1' })

  const created = await post(h, '/api/lite/new', {})
  assert.equal((await created.json()).sessionId, 'new-session')
  assert.deepEqual(h.calls.create, {})

  const withPreset = await post(h, '/api/lite/new', { agentPreset: 'llama' })
  assert.equal((await withPreset.json()).sessionId, 'new-session')
  assert.deepEqual(h.calls.create, { agentPreset: 'llama' })

  const withWorkspace = await post(h, '/api/lite/new', { workspaceId: 'w-alpha', agentPreset: 'llama' })
  assert.equal((await withWorkspace.json()).sessionId, 'new-session')
  assert.deepEqual(h.calls.create, { workspaceId: 'w-alpha', agentPreset: 'llama' })
})

test('fork creates a new session and rejects a missing source', async () => {
  const h = harness()
  const forked = await post(h, '/api/lite/fork', { sessionId: 's1' })
  assert.equal(forked.status, 200)
  assert.equal((await forked.json()).sessionId, 'forked-session')
  assert.deepEqual(h.calls.fork, { sessionId: 's1' })

  const missing = await post(h, '/api/lite/fork', { sessionId: 'missing' })
  assert.equal(missing.status, 200)
  assert.equal((await missing.json()).error.code, 'SESSION_NOT_FOUND')

  const blank = await post(h, '/api/lite/fork', {})
  assert.equal(blank.status, 400)
})

test('permission presets read and switch for a live session', async () => {
  const h = harness({}, { currentPreset: 'workspace-write' })
  const before = await get(h, '/api/lite/permissions?id=s1')
  assert.equal(before.status, 200)
  const first = await before.json()
  assert.equal(first.current, 'workspace-write')
  assert.deepEqual(first.options.map((option) => option.value), ['read-only', 'workspace-write', 'danger-full-access'])

  const switched = await post(h, '/api/lite/permissions', { sessionId: 's1', preset: 'read-only' })
  assert.equal(switched.status, 200)
  assert.equal((await switched.json()).current, 'read-only')
  assert.deepEqual(h.calls.permissions, { preset: 'read-only' })

  const invalid = await post(h, '/api/lite/permissions', { sessionId: 's1', preset: 'invalid' })
  assert.equal((await invalid.json()).error.code, 'permission/unknown-preset')

  const missing = await get(h, '/api/lite/permissions')
  assert.equal(missing.status, 400)

  const unsupported = harness({ permissionPresets: undefined })
  assert.equal((await get(unsupported, '/api/lite/permissions?id=s1')).status, 501)
})

test('rename trims the title and rejects blank or oversized titles', async () => {
  const h = harness()
  const response = await post(h, '/api/lite/rename', { sessionId: 's1', title: '  New title  ' })
  const body = await response.json()
  assert.equal(body.ok, true)
  assert.equal(body.title, 'New title')
  assert.deepEqual(h.calls.rename, { sessionId: 's1', title: 'New title' })

  const blank = await post(h, '/api/lite/rename', { sessionId: 's1', title: '   ' })
  assert.equal(blank.status, 400)
  const huge = await post(h, '/api/lite/rename', { sessionId: 's1', title: 'x'.repeat(201) })
  assert.equal(huge.status, 413)
  const missing = await post(h, '/api/lite/rename', { title: 'name' })
  assert.equal(missing.status, 400)
})

test('archive hides a session from bootstrap and exposes it through the archive list', async () => {
  const h = harness()
  const before = await (await api(h, '/api/lite/bootstrap').fetch(new Request('http://local/api/lite/bootstrap?refresh=1'))).json()
  assert.deepEqual(before.sessions.map((row) => row.id), ['s3', 's1'])
  assert.equal(before.archivedCount, 0)

  const archived = await post(h, '/api/lite/archive', { sessionId: 's1', stopActivity: true })
  const archivedBody = await archived.json()
  assert.equal(archivedBody.archivedCount, 1)
  assert.equal('archivedSessionIds' in archivedBody, false)
  assert.deepEqual(h.calls.archive, { sessionId: 's1', stopActivity: true })

  const after = await (await api(h, '/api/lite/bootstrap').fetch(new Request('http://local/api/lite/bootstrap?refresh=1'))).json()
  assert.deepEqual(after.sessions.map((row) => row.id), ['s3'])
  assert.equal(after.archivedCount, 1)

  const archivedList = await (await api(h, '/api/lite/archived').fetch(new Request('http://local/api/lite/archived'))).json()
  assert.deepEqual(archivedList.sessions.map((row) => row.id), ['s1'])
  assert.equal(archivedList.sessions[0].archived, true)
  assert.equal(archivedList.archivedCount, 1)

  const restored = await post(h, '/api/lite/unarchive', { sessionId: 's1' })
  const restoredBody = await restored.json()
  assert.equal(restoredBody.archivedCount, 0)
  assert.equal('archivedSessionIds' in restoredBody, false)
  assert.deepEqual(h.calls.unarchive, { sessionId: 's1' })
  const final = await (await api(h, '/api/lite/bootstrap').fetch(new Request('http://local/api/lite/bootstrap?refresh=1'))).json()
  assert.deepEqual(final.sessions.map((row) => row.id), ['s3', 's1'])
})

test('archived blank sessions stay reachable through the archive list', async () => {
  const h = harness({}, {
    archivedSessionIds: ['s1'],
    hints: [['s1', { title: 'Blank archived', sessionListMetadata: { blank: true, lastPromptAt: 100 } }]],
  })
  const active = await (await api(h, '/api/lite/bootstrap').fetch(new Request('http://local/api/lite/bootstrap?refresh=1'))).json()
  assert.deepEqual(active.sessions.map((row) => row.id), ['s3'])
  const archived = await (await api(h, '/api/lite/archived').fetch(new Request('http://local/api/lite/archived'))).json()
  assert.deepEqual(archived.sessions.map((row) => row.id), ['s1'])

  const session = await (await api(h, '/api/lite/session').fetch(new Request('http://local/api/lite/session?id=s1'))).json()
  assert.equal(session.session.archived, true)
})

test('archive reports an unsupported deployment without a workspace controller', async () => {
  const h = harness({ workspaceController: undefined })
  const response = await post(h, '/api/lite/archive', { sessionId: 's1' })
  assert.equal(response.status, 501)
  assert.equal((await response.json()).error.code, 'lite/unsupported')
})

test('pin marks a session and sorts it ahead of newer unpinned sessions', async () => {
  const h = harness()
  const before = await (await api(h, '/api/lite/bootstrap').fetch(new Request('http://local/api/lite/bootstrap?refresh=1'))).json()
  assert.deepEqual(before.sessions.map((row) => row.id), ['s3', 's1'])

  const pinned = await post(h, '/api/lite/pin', { sessionId: 's1', pinned: true })
  const pinnedBody = await pinned.json()
  assert.equal(pinnedBody.pinned, true)
  assert.equal('pinnedSessionIds' in pinnedBody, false)
  assert.deepEqual(h.calls.pin, { action: 'pin', sessionId: 's1' })

  const after = await (await api(h, '/api/lite/bootstrap').fetch(new Request('http://local/api/lite/bootstrap?refresh=1'))).json()
  assert.deepEqual(after.sessions.map((row) => row.id), ['s1', 's3'])
  assert.equal(after.sessions[0].pinned, true)
  assert.equal(after.sessions[1].pinned, undefined)

  const unpinned = await post(h, '/api/lite/pin', { sessionId: 's1', pinned: false })
  assert.equal((await unpinned.json()).pinned, false)
  assert.deepEqual(h.calls.pin, { action: 'unpin', sessionId: 's1' })
  const final = await (await api(h, '/api/lite/bootstrap').fetch(new Request('http://local/api/lite/bootstrap?refresh=1'))).json()
  assert.deepEqual(final.sessions.map((row) => row.id), ['s3', 's1'])

  const invalid = await post(h, '/api/lite/pin', { sessionId: 's1' })
  assert.equal(invalid.status, 400)
})

test('session state reports pinned and archived flags', async () => {
  const h = harness({}, { pinnedSessionIds: ['s1'], archivedSessionIds: ['s1'] })
  const body = await (await api(h, '/api/lite/session').fetch(new Request('http://local/api/lite/session?id=s1'))).json()
  assert.equal(body.session.pinned, true)
  assert.equal(body.session.archived, true)
})

test('compactQuestions keeps answerable structure and drops malformed calls', () => {
  const calls = compactQuestions({
    active: [
      {
        callId: 'call-1',
        state: 'continued',
        questions: [{
          id: 'q1',
          question: 'Pick one',
          header: 'Choice',
          detail: 'Long detail',
          options: [
            { label: 'A', description: 'first' },
            { label: 'B' },
            { label: '' },
          ],
          multiSelect: true,
        }],
      },
      { state: 'open', questions: [{ id: 'q2', question: 'x' }] },
      { callId: 'call-2', state: 'open', questions: [{ id: 'q3', question: '  ' }] },
    ],
  })
  assert.deepEqual(calls, [{
    callId: 'call-1',
    state: 'continued',
    questions: [{
      id: 'q1',
      question: 'Pick one',
      header: 'Choice',
      detail: 'Long detail',
      options: [{ label: 'A', description: 'first' }, { label: 'B' }],
      multiSelect: true,
    }],
  }])
  assert.deepEqual(compactQuestions(undefined), [])
  assert.deepEqual(compactQuestions({
    active: [{
      callId: 'too-many',
      state: 'continued',
      questions: Array.from({ length: 13 }, (_, index) => ({ id: `q${index}`, question: 'x' })),
    }],
  }), [])
})

test('session exposes continued questions for the mobile answer card', async () => {
  const h = harness({}, {
    hints: [['s1', {
      title: 'Alpha work',
      userQuestions: {
        active: [{
          callId: 'call-1',
          state: 'continued',
          questions: [{
            id: 'q1',
            question: 'Ship it?',
            options: [{ label: 'Yes' }, { label: 'No', description: 'not yet' }],
          }],
        }],
        settled: [],
      },
      sessionListMetadata: { blank: false, lastPromptAt: 42 },
    }]],
  })
  const body = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(body.session.waiting, true)
  assert.deepEqual(body.session.questions, [{
    callId: 'call-1',
    state: 'continued',
    questions: [{
      id: 'q1',
      question: 'Ship it?',
      options: [{ label: 'Yes' }, { label: 'No', description: 'not yet' }],
    }],
  }])
})

test('workspace views using workspaceId are accepted', async () => {
  const h = harness({}, {
    workspaces: [
      { workspaceId: 'w-view', path: '/work/gamma', title: 'Gamma view', sessionIds: ['s3'] },
    ],
  })
  const body = await (await get(h, '/api/lite/bootstrap?refresh=1')).json()
  const row = body.sessions.find((session) => session.id === 's3')
  assert.equal(row.workspaceId, 'w-view')
  assert.equal(row.workspaceTitle, 'Gamma view')
  assert.deepEqual(body.workspaces, [{ id: 'w-view', title: 'Gamma view', path: '/work/gamma' }])
})

test('active and archived session pages paginate, search, and report totals', async () => {
  const records = Array.from({ length: 35 }, (_, index) => ({
    header: {
      id: `s${String(index).padStart(2, '0')}`,
      cwd: `/work/project-${index}`,
      origin: 'user',
      createdAt: 1000 - index,
    },
    live: false,
  }))
  const active = harness({}, { records })
  const first = await (await get(active, '/api/lite/sessions?scope=active')).json()
  assert.equal(first.sessions.length, 30)
  assert.equal(first.total, 35)
  assert.equal(first.hasMore, true)
  assert.equal(first.sessions[0].id, 's00')

  const second = await (await get(active, '/api/lite/sessions?scope=active&offset=30')).json()
  assert.deepEqual(second.sessions.map((row) => row.id), ['s30', 's31', 's32', 's33', 's34'])
  assert.equal(second.hasMore, false)

  const searched = await (await get(active, '/api/lite/sessions?scope=active&q=project-34')).json()
  assert.deepEqual(searched.sessions.map((row) => row.id), ['s34'])
  assert.equal(searched.total, 1)

  const bootstrap = await (await get(active, '/api/lite/bootstrap?refresh=1')).json()
  assert.equal(bootstrap.activeTotal, 35)
  assert.equal(bootstrap.activeHasMore, true)

  const archived = harness({}, { records, archivedSessionIds: records.map((record) => record.header.id) })
  const archivedFirst = await (await get(archived, '/api/lite/archived')).json()
  assert.equal(archivedFirst.sessions.length, 30)
  assert.equal(archivedFirst.total, 35)
  assert.equal(archivedFirst.hasMore, true)
  const archivedSecond = await (await get(archived, '/api/lite/archived?offset=30')).json()
  assert.equal(archivedSecond.sessions.length, 5)
  assert.equal(archivedSecond.hasMore, false)
  const archivedSearch = await (await get(archived, '/api/lite/archived?q=project-34')).json()
  assert.deepEqual(archivedSearch.sessions.map((row) => row.id), ['s34'])

  assert.equal((await get(active, '/api/lite/sessions?scope=active&offset=-1')).status, 400)
  assert.equal((await get(active, '/api/lite/sessions?scope=other')).status, 400)
  assert.equal((await get(active, '/api/lite/sessions?scope=active&offset=1e3')).status, 400)
})

test('session search matches workspace titles and carries folder membership', async () => {
  const records = [
    { header: { id: 's1', cwd: '/work/alpha', origin: 'user', createdAt: 100 }, live: false },
    { header: { id: 's2', cwd: '/work/beta', origin: 'user', createdAt: 200 }, live: false },
    { header: { id: 's3', cwd: '/work/gamma', origin: 'user', createdAt: 300 }, live: false },
  ]
  const h = harness({}, {
    records,
    hints: [
      ['s1', { title: 'one', sessionListMetadata: { blank: false, lastPromptAt: 100 } }],
      ['s2', { title: 'two', sessionListMetadata: { blank: false, lastPromptAt: 200 } }],
      ['s3', { title: 'three', sessionListMetadata: { blank: false, lastPromptAt: 300 } }],
    ],
    workspaces: [
      { id: 'w-zeta', path: '/work/elsewhere', title: 'Zeta 发布计划', sessionIds: ['s2'] },
    ],
  })
  const searched = await (await get(h, '/api/lite/sessions?scope=active&q=zeta')).json()
  assert.deepEqual(searched.sessions.map((row) => row.id), ['s2'])
  assert.equal(searched.sessions[0].workspaceId, 'w-zeta')
  assert.equal(searched.sessions[0].workspaceTitle, 'Zeta 发布计划')
  const bootstrap = await (await get(h, '/api/lite/bootstrap?refresh=1')).json()
  assert.deepEqual(bootstrap.sessions.map((row) => [row.id, row.workspaceId]), [
    ['s3', null],
    ['s2', 'w-zeta'],
    ['s1', null],
  ])
})

test('answer submits a complete batch to the live user-questions service', async () => {
  const agent = { id: 'agent-s1' }
  let received = null
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    userQuestions: {
      answer(target, callId, answer) {
        received = { target, callId, answer }
        return true
      },
    },
  })
  const response = await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-1',
    answers: [
      { id: 'q1', selected: ['Yes'] },
      { id: 'q2', selected: [], custom: 'maybe later' },
      { id: 'q3', selected: [] },
    ],
  })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).accepted, true)
  assert.equal(received.target, agent)
  assert.equal(received.callId, 'call-1')
  assert.deepEqual(received.answer, {
    answers: [
      { id: 'q1', selected: ['Yes'] },
      { id: 'q2', selected: [], custom: 'maybe later' },
      { id: 'q3', selected: [] },
    ],
  })
})

function blockingQuestion(agent, overrides = {}) {
  return {
    agent,
    questions: [{
      id: 'q1',
      question: 'Ship it?',
      header: 'Confirm',
      options: [{ label: 'Yes' }, { label: 'No', description: 'not yet' }],
    }],
    wait: { callId: 'call-live' },
    ...overrides,
  }
}

function tick() {
  return new Promise((resolve) => setImmediate(resolve))
}

function liveAgent() {
  return { id: 'agent-s1', session: { id: 's1', snapshotEvents: () => [] } }
}

// 1x1 transparent PNG; canonical base64, so it also exercises the signature check.
const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII='

test('the Lite card settles the same pending event as a full-page tab', async () => {
  const agent = liveAgent()
  const pending = {
    frame: {
      event: 'user-questions/request',
      agentId: agent.id,
      request: { wait: { callId: 'call-live' } },
    },
  }
  const settled = []
  let resolveNext
  const nextAnswer = new Promise((resolve) => {
    resolveNext = resolve
  })
  const gateway = {
    pendingRemoteEvents: new Map([['event-1', pending]]),
    settleRemoteEvent(entry, outcome) {
      settled.push({ entry, outcome })
      gateway.pendingRemoteEvents.clear()
      resolveNext(outcome.value)
    },
  }
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: gateway,
  })
  const relay = h.dispatch('user-questions/request', blockingQuestion(agent), () => nextAnswer)
  await tick()

  const before = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(before.session.questions?.[0]?.state, 'live')

  const response = await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-live',
    answers: [{ id: 'q1', selected: ['Yes'] }],
  })
  assert.equal(response.status, 200)
  assert.equal(settled.length, 1)
  assert.equal(settled[0].entry, pending)
  assert.deepEqual(settled[0].outcome, {
    kind: 'result',
    value: { answers: [{ id: 'q1', selected: ['Yes'] }] },
  })
  assert.deepEqual(await relay, { answers: [{ id: 'q1', selected: ['Yes'] }] })

  const after = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(after.session.questions, undefined)
})

test('a full-page answer clears the mirrored Lite card', async () => {
  const agent = liveAgent()
  let resolveNext
  const nextAnswer = new Promise((resolve) => {
    resolveNext = resolve
  })
  const gateway = {
    pendingRemoteEvents: new Map(),
    settleRemoteEvent() {
      throw new Error('Lite must not settle after the full page answered')
    },
  }
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: gateway,
  })
  const relay = h.dispatch('user-questions/request', blockingQuestion(agent), () => nextAnswer)
  await tick()
  assert.equal((await (await get(h, '/api/lite/session?id=s1')).json()).session.questions?.[0]?.state, 'live')

  resolveNext({ answers: [{ id: 'q1', selected: ['No'] }] })
  assert.deepEqual(await relay, { answers: [{ id: 'q1', selected: ['No'] }] })
  await tick()
  const after = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(after.session.questions, undefined)
})

test('the Lite answer waits for the pending event to open', async () => {
  const agent = liveAgent()
  let resolveNext
  const nextAnswer = new Promise((resolve) => {
    resolveNext = resolve
  })
  const gateway = {
    pendingRemoteEvents: new Map(),
    settleRemoteEvent(_entry, outcome) {
      gateway.pendingRemoteEvents.clear()
      resolveNext(outcome.value)
    },
  }
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: gateway,
  })
  const relay = h.dispatch('user-questions/request', blockingQuestion(agent), () => nextAnswer)
  await tick()

  const responsePromise = post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-live',
    answers: [{ id: 'q1', selected: ['Yes'] }],
  })
  setTimeout(() => {
    gateway.pendingRemoteEvents.set('event-1', {
      frame: {
        event: 'user-questions/request',
        agentId: agent.id,
        request: { wait: { callId: 'call-live' } },
      },
    })
  }, 60)
  const response = await responsePromise
  assert.equal(response.status, 200)
  assert.deepEqual(await relay, { answers: [{ id: 'q1', selected: ['Yes'] }] })
})

test('a question no Remote bridge claims becomes a local Lite card', async () => {
  const agent = liveAgent()
  const gateway = {
    pendingRemoteEvents: new Map(),
    settleRemoteEvent() {
      throw new Error('there is no pending event to settle')
    },
  }
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: gateway,
  })
  const relay = h.dispatch('user-questions/request', blockingQuestion(agent), () => {
    throw Object.assign(new Error('no bridge'), { code: 'NO_PROVIDER' })
  })
  await tick()
  assert.equal((await (await get(h, '/api/lite/session?id=s1')).json()).session.questions?.[0]?.state, 'live')

  const response = await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-live',
    answers: [{ id: 'q1', selected: [] }],
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await relay, { answers: [{ id: 'q1', selected: [] }] })
})

function legacyQuestion(agent) {
  // The blocking `ask_user_question` tool (mode `legacy`, the default) never
  // sets `wait`; this is the shape every ordinary question takes.
  return { agent, questions: blockingQuestion(agent).questions }
}

function legacyFrame(agent, questions = blockingQuestion(agent).questions) {
  return { frame: { event: 'user-questions/request', agentId: agent.id, request: { questions } } }
}

test('a legacy request without a call id mirrors on both surfaces and Lite settles it by question identity', async () => {
  const agent = liveAgent()
  const pending = legacyFrame(agent)
  const settled = []
  let resolveNext
  const nextAnswer = new Promise((resolve) => {
    resolveNext = resolve
  })
  const gateway = {
    pendingRemoteEvents: new Map([['event-legacy', pending]]),
    settleRemoteEvent(entry, outcome) {
      settled.push({ entry, outcome })
      gateway.pendingRemoteEvents.clear()
      resolveNext(outcome.value)
    },
  }
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: gateway,
  })
  const relay = h.dispatch('user-questions/request', legacyQuestion(agent), () => nextAnswer)
  await tick()

  const card = (await (await get(h, '/api/lite/session?id=s1')).json()).session.questions?.[0]
  assert.equal(card?.state, 'live')
  assert.equal(typeof card?.callId, 'string')
  assert.ok(card.callId.length > 0, 'Lite keys a legacy question by a synthetic id')

  const response = await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: card.callId,
    answers: [{ id: 'q1', selected: ['Yes'] }],
  })
  assert.equal(response.status, 200)
  assert.equal(settled.length, 1)
  assert.equal(settled[0].entry, pending)
  assert.deepEqual(settled[0].outcome, {
    kind: 'result',
    value: { answers: [{ id: 'q1', selected: ['Yes'] }] },
  })
  assert.deepEqual(await relay, { answers: [{ id: 'q1', selected: ['Yes'] }] })

  const after = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(after.session.questions, undefined)
})

test('a legacy card never settles a pending frame whose questions differ', async () => {
  const agent = liveAgent()
  const other = legacyFrame(agent, [{ id: 'q9', question: 'Other?' }])
  const mine = legacyFrame(agent)
  const settled = []
  let resolveNext
  const nextAnswer = new Promise((resolve) => {
    resolveNext = resolve
  })
  const gateway = {
    pendingRemoteEvents: new Map([['other', other], ['mine', mine]]),
    settleRemoteEvent(entry, outcome) {
      settled.push(entry)
      gateway.pendingRemoteEvents.clear()
      resolveNext(outcome.value)
    },
  }
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: gateway,
  })
  const relay = h.dispatch('user-questions/request', legacyQuestion(agent), () => nextAnswer)
  await tick()
  const card = (await (await get(h, '/api/lite/session?id=s1')).json()).session.questions?.[0]

  const response = await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: card.callId,
    answers: [{ id: 'q1', selected: ['No'] }],
  })
  assert.equal(response.status, 200)
  assert.deepEqual(settled, [mine])
  assert.deepEqual(await relay, { answers: [{ id: 'q1', selected: ['No'] }] })
})

test('a legacy request without a Remote bridge becomes a local Lite card while Lite is polling', async () => {
  const agent = liveAgent()
  const h = harness({ agents: { get: (id) => (id === 's1' ? agent : undefined) } })
  await get(h, '/api/lite/session?id=s1')
  const relay = h.dispatch('user-questions/request', legacyQuestion(agent), async () => {
    throw Object.assign(new Error('no answerer'), { code: 'NO_PROVIDER' })
  })
  await tick()
  const card = (await (await get(h, '/api/lite/session?id=s1')).json()).session.questions?.[0]
  assert.equal(card?.state, 'live')

  const response = await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: card.callId,
    answers: [{ id: 'q1', selected: ['Yes'] }],
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await relay, { answers: [{ id: 'q1', selected: ['Yes'] }] })
})

test('a legacy request Lite cannot key is forwarded untouched instead of starved', async () => {
  // No live agent means no session to hold the card under. The request must
  // still reach the full page rather than die with NO_PROVIDER inside Lite.
  const h = harness({
    agents: { get: () => undefined },
    typertGateway: {
      pendingRemoteEvents: new Map(),
      settleRemoteEvent() {
        throw new Error('Lite must not settle a request it does not hold')
      },
      hasLiveClient: () => true,
    },
  })
  let delegated = false
  const answer = await h.dispatch('user-questions/request', { questions: blockingQuestion(null).questions }, async () => {
    delegated = true
    return { answers: [{ id: 'q1', selected: ['Yes'] }] }
  })
  assert.equal(delegated, true)
  assert.deepEqual(answer, { answers: [{ id: 'q1', selected: ['Yes'] }] })
})

test('a call-id-keyed request still mirrors on both surfaces', async () => {
  const agent = liveAgent()
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: {
      pendingRemoteEvents: new Map(),
      settleRemoteEvent() {},
      hasLiveClient: () => true,
    },
  })
  let delegated = false
  const pending = h.dispatch('user-questions/request', blockingQuestion(agent), async () => {
    delegated = true
    throw Object.assign(new Error('no answerer'), { code: 'NO_PROVIDER' })
  })
  await tick()
  assert.equal(delegated, true)
  const held = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(held.session.questions?.[0]?.callId, 'call-live')

  await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-live',
    answers: [{ id: 'q1', selected: ['Yes'] }],
  })
  assert.deepEqual(await pending, { answers: [{ id: 'q1', selected: ['Yes'] }] })
})

test('fallback: legacy questions fall back to Lite when no full page is connected', async () => {
  const agent = liveAgent()
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: { hasLiveClient: () => false },
  })
  let delegated = false
  const pending = h.dispatch('user-questions/request', blockingQuestion(agent), () => {
    delegated = true
    throw new Error('the fallback must not delegate without a full page')
  })
  await tick()
  assert.equal(delegated, false)

  const before = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(before.session.waiting, true)
  assert.deepEqual(before.session.questions, [{
    callId: 'call-live',
    state: 'live',
    questions: [{
      id: 'q1',
      question: 'Ship it?',
      header: 'Confirm',
      options: [{ label: 'Yes' }, { label: 'No', description: 'not yet' }],
    }],
  }])

  const wrong = await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-live',
    answers: [{ id: 'q9', selected: ['Yes'] }],
  })
  assert.equal(wrong.status, 400)
  const accepted = await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-live',
    answers: [{ id: 'q1', selected: ['Yes'] }],
  })
  assert.equal(accepted.status, 200)
  assert.deepEqual(await pending, { answers: [{ id: 'q1', selected: ['Yes'] }] })

  const after = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(after.session.waiting, false)
  assert.equal(after.session.questions, undefined)
})

test('fallback: a live full page answers first', async () => {
  const agent = liveAgent()
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: { hasLiveClient: () => true },
  })
  let delegated = false
  const pending = h.dispatch('user-questions/request', blockingQuestion(agent), () => {
    delegated = true
    return { answers: [{ id: 'q1', selected: ['No'] }] }
  })
  assert.deepEqual(await pending, { answers: [{ id: 'q1', selected: ['No'] }] })
  assert.equal(delegated, true)

  const body = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(body.session.waiting, false)
  assert.equal(body.session.questions, undefined)
})

test('fallback: a recently viewed Lite session wins over a full page', async () => {
  const agent = liveAgent()
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: { hasLiveClient: () => true },
  })
  // The phone polled this exact session just now.
  await get(h, '/api/lite/session?id=s1')
  let delegated = false
  const pending = h.dispatch('user-questions/request', blockingQuestion(agent), () => {
    delegated = true
    return { answers: [{ id: 'q1', selected: ['Yes'] }] }
  })
  await tick()
  assert.equal(delegated, false)

  const state = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(state.session.questions?.[0]?.state, 'live')
  await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-live',
    answers: [{ id: 'q1', selected: ['Yes'] }],
  })
  assert.deepEqual(await pending, { answers: [{ id: 'q1', selected: ['Yes'] }] })
})

test('fallback: a silent Lite page hands off to the full page', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const agent = liveAgent()
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: { hasLiveClient: () => true },
  })
  await get(h, '/api/lite/session?id=s1')
  let delegated = false
  const pending = h.dispatch('user-questions/request', blockingQuestion(agent), () => {
    delegated = true
    return { answers: [{ id: 'q1', selected: ['Yes'] }] }
  })
  await tick()
  assert.equal(delegated, false)

  t.mock.timers.tick(31_000)
  assert.deepEqual(await pending, { answers: [{ id: 'q1', selected: ['Yes'] }] })
  assert.equal(delegated, true)

  const body = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(body.session.waiting, false)
  assert.equal(body.session.questions, undefined)
})

test('fallback: Lite takes over after full-page delegation', async () => {
  const agent = liveAgent()
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: { hasLiveClient: () => true },
  })
  let delegated = false
  const pending = h.dispatch('user-questions/request', blockingQuestion(agent), () => {
    delegated = true
    throw Object.assign(new Error('no answerer'), { code: 'NO_PROVIDER' })
  })
  await tick()
  assert.equal(delegated, true)

  const held = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(held.session.waiting, true)
  assert.equal(held.session.questions?.[0]?.state, 'live')

  await post(h, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-live',
    answers: [{ id: 'q1', selected: [] }],
  })
  assert.deepEqual(await pending, { answers: [{ id: 'q1', selected: [] }] })
})

test('fallback: a held question expires instead of blocking forever', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const agent = liveAgent()
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: { hasLiveClient: () => false },
  })
  const pending = h.dispatch('user-questions/request', blockingQuestion(agent))
  await tick()
  t.mock.timers.tick(10 * 60_000)
  await assert.rejects(pending, /no answer arrived/)
  const body = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(body.session.waiting, false)
  assert.equal(body.session.questions, undefined)
})

test('cancelling the tool drops the held question', async () => {
  const agent = liveAgent()
  const h = harness({
    agents: { get: (id) => (id === 's1' ? agent : undefined) },
    typertGateway: { hasLiveClient: () => false },
  })
  const controller = new AbortController()
  const pending = h.dispatch('user-questions/request', blockingQuestion(agent, { signal: controller.signal }))
  await tick()
  controller.abort(new Error('turn cancelled'))
  await assert.rejects(pending, /turn cancelled/)

  const body = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(body.session.waiting, false)
  assert.equal(body.session.questions, undefined)
})

test('answer rejects malformed batches, dead sessions, and stale questions', async () => {
  const live = harness({
    agents: { get: () => ({ id: 'agent-s1' }) },
    userQuestions: { answer: () => true },
  })
  const missingId = await post(live, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-1',
    answers: [{ selected: ['A'] }],
  })
  assert.equal(missingId.status, 400)
  const duplicate = await post(live, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-1',
    answers: [{ id: 'q1', selected: ['A'] }, { id: 'q1', selected: ['B'] }],
  })
  assert.equal(duplicate.status, 400)

  const dead = harness({ agents: { get: () => undefined }, userQuestions: { answer: () => true } })
  const deadResponse = await post(dead, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-1',
    answers: [{ id: 'q1', selected: ['A'] }],
  })
  assert.equal(deadResponse.status, 409)
  assert.equal((await deadResponse.json()).error.code, 'lite/no-live-agent')

  const stale = harness({
    agents: { get: () => ({ id: 'agent-s1' }) },
    userQuestions: { answer: () => false },
  })
  const staleResponse = await post(stale, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-1',
    answers: [{ id: 'q1', selected: ['A'] }],
  })
  assert.equal(staleResponse.status, 409)
  assert.equal((await staleResponse.json()).error.code, 'lite/question-not-answerable')

  const unsupported = harness({ agents: { get: () => ({ id: 'agent-s1' }) }, userQuestions: undefined })
  const unsupportedResponse = await post(unsupported, '/api/lite/answer', {
    sessionId: 's1',
    callId: 'call-1',
    answers: [{ id: 'q1', selected: ['A'] }],
  })
  assert.equal(unsupportedResponse.status, 501)
})

function approvalRequest(agent = { id: 'agent-s1', session: { id: 's1' } }, overrides = {}) {
  return {
    agent,
    toolName: 'bash',
    reason: 'Run the test suite',
    displayReason: { en: 'Run a command', zh: '执行命令' },
    ...overrides,
  }
}

test('an approval is held while Lite polls the session and allow settles the waterfall', async () => {
  const h = harness({ agents: { get: () => undefined } })
  // A poll marks the exact session as the surface being looked at.
  await get(h, '/api/lite/session?id=s1')
  let delegated = 0
  const relay = h.dispatch('approval/request', approvalRequest(), async () => {
    delegated += 1
    return 'unavailable'
  })
  await tick()

  const before = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(before.session.waiting, true)
  assert.equal(before.session.approval.length, 1)
  assert.equal(before.session.approval[0].toolName, 'bash')
  assert.equal(before.session.approval[0].reason, 'Run the test suite')
  assert.deepEqual(before.session.approval[0].displayReason, { en: 'Run a command', zh: '执行命令' })

  const response = await post(h, '/api/lite/approval', {
    sessionId: 's1',
    id: before.session.approval[0].id,
    decision: 'allow',
  })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).accepted, true)
  assert.equal(await relay, 'allowed-once')
  assert.equal(delegated, 0)

  const after = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(after.session.approval, undefined)
  assert.equal(after.session.waiting, false)
})

test('reject settles the approval as rejected and a second decision is stale', async () => {
  const h = harness()
  await get(h, '/api/lite/session?id=s1')
  const relay = h.dispatch('approval/request', approvalRequest(), async () => 'unavailable')
  await tick()
  const before = await (await get(h, '/api/lite/session?id=s1')).json()
  const id = before.session.approval[0].id

  const response = await post(h, '/api/lite/approval', { sessionId: 's1', id, decision: 'reject' })
  assert.equal(response.status, 200)
  assert.equal(await relay, 'rejected')

  const stale = await post(h, '/api/lite/approval', { sessionId: 's1', id, decision: 'allow' })
  assert.equal(stale.status, 409)
  assert.equal((await stale.json()).error.code, 'lite/approval-not-answerable')
})

test('an approval on a session Lite is not watching is delegated', async () => {
  const h = harness()
  let delegated = 0
  const result = await h.dispatch('approval/request', approvalRequest(), async () => {
    delegated += 1
    return 'rejected'
  })
  assert.equal(result, 'rejected')
  assert.equal(delegated, 1)
})

test('an aborted approval clears the Lite card and settles as cancelled', async () => {
  const controller = new AbortController()
  const h = harness()
  await get(h, '/api/lite/session?id=s1')
  const relay = h.dispatch(
    'approval/request',
    approvalRequest(undefined, { signal: controller.signal }),
    async () => 'unavailable',
  )
  await tick()
  const before = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(before.session.approval.length, 1)

  controller.abort()
  assert.equal(await relay, 'cancelled')
  const after = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(after.session.approval, undefined)
})

test('approval decisions reject malformed or unknown requests', async () => {
  const h = harness()
  await get(h, '/api/lite/session?id=s1')
  const relay = h.dispatch('approval/request', approvalRequest(), async () => 'unavailable')
  await tick()
  const id = (await (await get(h, '/api/lite/session?id=s1')).json()).session.approval[0].id

  const malformed = await post(h, '/api/lite/approval', { sessionId: 's1', id, decision: 'always' })
  assert.equal(malformed.status, 400)
  const missing = await post(h, '/api/lite/approval', { sessionId: 's1', id: 'nope', decision: 'allow' })
  assert.equal(missing.status, 409)

  await post(h, '/api/lite/approval', { sessionId: 's1', id, decision: 'allow' })
  assert.equal(await relay, 'allowed-once')
})

test('a silent Lite page hands the approval back instead of blocking the tool', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const h = harness()
  await get(h, '/api/lite/session?id=s1')
  let delegated = 0
  const relay = h.dispatch('approval/request', approvalRequest(), async () => {
    delegated += 1
    return 'unavailable'
  })
  await tick()
  t.mock.timers.tick(60_000)
  assert.equal(await relay, 'unavailable')
  assert.equal(delegated, 1)
})

test('compactApproval keeps the decision surface small and localized', () => {
  assert.deepEqual(compactApproval({
    toolName: '  bash  ',
    callId: 'call-1',
    reason: 'x'.repeat(3000),
    displayReason: { en: 'Run a command', zh: '执行命令', fr: 'ignored' },
  }), {
    toolName: 'bash',
    callId: 'call-1',
    reason: `${'x'.repeat(2000)}…`,
    displayReason: { en: 'Run a command', zh: '执行命令' },
  })
  assert.equal(compactApproval({ toolName: '   ' }), undefined)
  assert.deepEqual(compactApproval({ toolName: 'read' }), { toolName: 'read' })
})



test('compactPlan, compactUsage, and compactBreakdown keep only displayable values', () => {
  assert.equal(compactPlan(null), null)
  assert.equal(compactPlan({ active: false, pending: false }), null)
  assert.deepEqual(compactPlan({ active: true, pending: false }), { active: true, pending: false })
  assert.deepEqual(compactPlan({ active: false, wanted: true }), { active: false, pending: true })
  assert.deepEqual(compactPlan({ active: true, running: { commandId: 'c1' } }), { active: true, pending: true })

  assert.equal(compactUsage(null), null)
  assert.equal(compactUsage({}), null)
  assert.deepEqual(compactUsage({
    totals: { uncachedInputTokens: 12.4, outputTokens: 3, cacheReadTokens: 100, cacheWriteTokens: 0 },
  }), { input: 12, output: 3, cacheRead: 100, cacheWrite: 0 })
  assert.deepEqual(compactUsage({ uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 }), {
    input: 1, output: 2, cacheRead: 3, cacheWrite: 4,
  })

  assert.equal(compactBreakdown(null), null)
  assert.equal(compactBreakdown({}), null)
  assert.deepEqual(compactBreakdown({ breakdown: { systemTokens: 10, toolsTokens: 20, messageTokens: 30 } }), {
    system: 10, tools: 20, messages: 30,
  })
})

test('session insights expose plan, usage, and context composition on demand', async () => {
  const h = harness({}, {
    hints: new Map([['s1', {
      plan: { active: true, pending: false },
      tokenUsage: { totals: { uncachedInputTokens: 1000, outputTokens: 500, cacheReadTokens: 2000, cacheWriteTokens: 0 } },
      contextBreakdown: { breakdown: { systemTokens: 100, toolsTokens: 200, messageTokens: 300 } },
      contextPressure: { projectedTokens: 4000, contextWindow: 10000 },
    }]]),
  })
  const session = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.deepEqual(session.session.plan, { active: true, pending: false })
  const response = await get(h, '/api/lite/insights?id=s1')
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.deepEqual(body.insights, {
    plan: { active: true, pending: false },
    context: { used: 4000, window: 10000, percent: 40 },
    usage: { input: 1000, output: 500, cacheRead: 2000, cacheWrite: 0 },
    breakdown: { system: 100, tools: 200, messages: 300 },
  })
  assert.equal((await get(h, '/api/lite/insights')).status, 400)
})

test('compactActivity reports the latest pending tool', () => {
  const events = [
    { type: 'turn/start', seq: 1, time: 1000, data: { turn: 1 } },
    {
      type: 'tool/call', seq: 2, time: 1050,
      data: { turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: JSON.stringify({ command: 'npm test' }) },
    },
    { type: 'tool/result', seq: 3, time: 1070, data: { turn: 1, step: 1, message: { toolCallId: 'c1' } } },
    {
      type: 'tool/call', seq: 4, time: 1100,
      data: { turn: 1, step: 2, callId: 'c2', name: 'read', arguments: JSON.stringify({ path: '/work/a.ts' }) },
    },
  ]
  assert.deepEqual(compactActivity(events), {
    kind: 'tool',
    name: 'read',
    target: '/work/a.ts',
    startedAt: 1100,
    count: 1,
  })

  events.push({
    type: 'tool/call', seq: 5, time: 1110,
    data: { turn: 1, step: 2, callId: 'c3', name: 'grep', arguments: JSON.stringify({ pattern: 'needle' }) },
  })
  assert.deepEqual(compactActivity(events), {
    kind: 'tool',
    name: 'grep',
    target: 'needle',
    startedAt: 1110,
    count: 2,
  })
})

test('compactActivity falls back to thinking, hides after turn end, and trims targets', () => {
  assert.deepEqual(compactActivity([
    { type: 'turn/start', seq: 1, time: 2000, data: { turn: 2 } },
    { type: 'assistant/message', seq: 2, time: 2010, data: { turn: 2 } },
  ]), { kind: 'thinking', startedAt: 2000 })

  assert.equal(compactActivity([
    { type: 'turn/start', seq: 1, time: 2000, data: { turn: 2 } },
    { type: 'turn/end', seq: 2, time: 2010, data: { turn: 2 } },
  ]), null)

  const long = compactActivity([{
    type: 'tool/call', seq: 1, time: 3000,
    data: {
      name: 'bash',
      callId: 'c1',
      arguments: JSON.stringify({ command: `echo ${'x'.repeat(300)}` }),
    },
  }])
  assert.equal(long.name, 'bash')
  assert.equal(long.target.length, 121)
  assert.ok(long.target.endsWith('…'))

  const malformed = compactActivity([{
    type: 'tool/call', seq: 1, time: 3000,
    data: { name: 'bash', callId: 'c1', arguments: '{not json' },
  }])
  assert.deepEqual(malformed, { kind: 'tool', name: 'bash', startedAt: 3000, count: 1 })
})

test('session state exposes the current tool activity while running', async () => {
  const events = [
    { type: 'turn/start', seq: 1, time: 1000, data: { turn: 1 } },
    {
      type: 'tool/call', seq: 2, time: 1050,
      data: { turn: 1, step: 1, callId: 'c1', name: 'read', arguments: JSON.stringify({ path: '/work/a.ts' }) },
    },
  ]
  const session = {
    id: 's1',
    snapshotEvents(start, end) {
      return events.filter((event) => event.seq >= start && event.seq < end)
    },
  }
  const h = harness({
    agents: { get: () => ({ id: 'agent-s1', status: 'running', session }) },
  }, { events, cursor: 2 })
  const body = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(body.session.running, true)
  assert.deepEqual(body.session.activity, {
    kind: 'tool',
    name: 'read',
    target: '/work/a.ts',
    startedAt: 1050,
    count: 1,
  })
})

test('history endpoint rejects empty or non-integer beforeSeq', async () => {
  const h = harness()
  const empty = await get(h, '/api/lite/history?id=s1&beforeSeq=')
  assert.equal(empty.status, 400)
  const bad = await get(h, '/api/lite/history?id=s1&beforeSeq=1.5')
  assert.equal(bad.status, 400)
})

test('approval honors the 45s APPROVAL_IDLE_MS window before handing back', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const h = harness()
  await get(h, '/api/lite/session?id=s1')
  let delegated = 0
  const relay = h.dispatch('approval/request', approvalRequest(), async () => {
    delegated += 1
    return 'unavailable'
  })
  await tick()
  t.mock.timers.tick(35_000)
  await tick()
  assert.equal(delegated, 0)
  t.mock.timers.tick(15_000)
  assert.equal(await relay, 'unavailable')
  assert.equal(delegated, 1)
})

test('bootstrap and sessions expose attention state for approval, question, and blocked goals', async () => {
  const s1Agent = { id: 'agent-s1', status: 'running', session: { id: 's1', snapshotEvents: () => [] } }
  const s3Agent = { id: 'agent-s3', status: 'idle', session: { id: 's3', snapshotEvents: () => [] } }
  const liveHints = new Map([
    ['s1', { title: 'Needs approval', sessionListMetadata: { blank: false, lastPromptAt: 500 }, goal: { goal: { phase: 'blocked' } } }],
    ['s3', { title: 'Blocked goal', sessionListMetadata: { blank: false, lastPromptAt: 400 }, goal: { goal: { phase: 'blocked' } } }],
  ])
  const h = harness({
    agents: { get: (id) => (id === 's1' ? s1Agent : id === 's3' ? s3Agent : undefined) },
    sessionProjections: {
      cachedSnapshot(session) {
        const values = liveHints.get(session?.id)
        return values === undefined ? undefined : { values }
      },
    },
  })

  // Hold a blocking approval on s1 (after marking Lite active on s1).
  await get(h, '/api/lite/session?id=s1')
  const relay = h.dispatch('approval/request', approvalRequest(s1Agent), async () => 'unavailable')
  await tick()

  const during = await (await get(h, '/api/lite/bootstrap')).json()
  const row1 = during.sessions.find((row) => row.id === 's1')
  const row3 = during.sessions.find((row) => row.id === 's3')
  assert.equal(row1.attention, 'approval')
  assert.equal(row3.attention, 'blocked')

  // Settling approval invalidates bootstrapCache and falls back to lower-priority blocked attention.
  const pendingApproval = (await (await get(h, '/api/lite/session?id=s1')).json()).session.approval[0]
  await post(h, '/api/lite/approval', { sessionId: 's1', id: pendingApproval.id, decision: 'allow' })
  assert.equal(await relay, 'allowed-once')

  // Projection userQuestions.active surfaces attention: 'question'.
  liveHints.set('s3', {
    title: 'Has question',
    sessionListMetadata: { blank: false, lastPromptAt: 400 },
    userQuestions: { active: [{ callId: 'c1', state: 'continued', questions: [{ id: 'q1', question: 'ok?' }] }] },
  })
  const after = await (await get(h, '/api/lite/bootstrap?refresh=1')).json()
  assert.equal(after.sessions.find((row) => row.id === 's1').attention, 'blocked')
  assert.equal(after.sessions.find((row) => row.id === 's3').attention, 'question')
})

test('new reuses an existing unarchived blank session in the target workspace and bootstrap flags blank rows', async () => {
  const records = [
    { header: { id: 's-used', cwd: '/work/alpha', origin: 'user', createdAt: 100 }, live: false },
    { header: { id: 's-blank-archived', cwd: '/work/alpha', origin: 'user', createdAt: 400 }, live: true },
    { header: { id: 's-blank-live', cwd: '/work/alpha', origin: 'user', createdAt: 300 }, live: true },
    { header: { id: 's-other-ws', cwd: '/work/beta', origin: 'user', createdAt: 500 }, live: true },
  ]
  const h = harness({
    sessionController: {
      async create(request) {
        h.calls.create = request
        return { sessionId: request.sessionId ?? 'fresh-session' }
      },
      async modelCatalog() {
        return { default: null, groups: [] }
      },
    },
  }, {
    records,
    archivedSessionIds: ['s-blank-archived'],
    workspaces: [
      { id: 'w-alpha', path: '/work/alpha', title: 'Alpha', sessionIds: ['s-used', 's-blank-archived', 's-blank-live'] },
      { id: 'w-beta', path: '/work/beta', title: 'Beta', sessionIds: ['s-other-ws'] },
    ],
    hints: [
      ['s-used', { title: 'Real work', sessionListMetadata: { blank: false, lastPromptAt: 100 } }],
      ['s-blank-archived', { title: '', sessionListMetadata: { blank: true, lastPromptAt: 400 } }],
      ['s-blank-live', { title: '', sessionListMetadata: { blank: true, lastPromptAt: 300 } }],
      ['s-other-ws', { title: '', sessionListMetadata: { blank: true, lastPromptAt: 500 } }],
    ],
  })

  const bootstrap = await (await get(h, '/api/lite/bootstrap?refresh=1')).json()
  assert.equal(bootstrap.sessions.find((row) => row.id === 's-blank-live')?.blank, true)
  assert.equal(bootstrap.sessions.find((row) => row.id === 's-used')?.blank, undefined)

  const reused = await (await post(h, '/api/lite/new', { workspaceId: 'w-alpha' })).json()
  assert.equal(reused.ok, true)
  assert.equal(reused.sessionId, 's-blank-live')
  assert.equal(reused.reused, true)
  assert.deepEqual(h.calls.create, { workspaceId: 'w-alpha', sessionId: 's-blank-live' })

  // Unknown workspace does not reuse any blank from another workspace.
  const fresh = await (await post(h, '/api/lite/new', { workspaceId: 'w-missing' })).json()
  assert.equal(fresh.sessionId, 'fresh-session')
  assert.equal(fresh.reused, undefined)
  assert.deepEqual(h.calls.create, { workspaceId: 'w-missing' })
})

test('workspace creates a workspace, validates path, and reports unsupported hosts', async () => {
  const h = harness()
  const ok = await post(h, '/api/lite/workspace', { path: '  /work/new-repo  ' })
  assert.equal(ok.status, 200)
  assert.deepEqual(await ok.json(), {
    ok: true,
    workspace: { id: 'w-created', title: 'Created', path: '/work/new-repo' },
    created: true,
  })
  assert.deepEqual(h.calls.createWorkspace, { path: '/work/new-repo' })

  assert.equal((await post(h, '/api/lite/workspace', { path: '   ' })).status, 400)
  assert.equal((await post(h, '/api/lite/workspace', { path: 'x'.repeat(1025) })).status, 413)

  const unsupported = harness({ workspaceController: {} })
  assert.equal((await post(unsupported, '/api/lite/workspace', { path: '/work/a' })).status, 501)
})

test('compactActivityTrail builds chronological steps, trims targets to 80 chars, and caps at 15', () => {
  assert.deepEqual(compactActivityTrail([]), { startedAt: null, steps: [] })
  assert.deepEqual(compactActivityTrail([
    { type: 'turn/start', seq: 1, time: 1000 },
    { type: 'turn/end', seq: 2, time: 1100 },
  ]), { startedAt: null, steps: [] })

  const events = [{ type: 'turn/start', seq: 1, time: 1000 }]
  for (let i = 1; i <= 18; i += 1) {
    const callId = `c${i}`
    events.push({
      type: 'tool/call',
      seq: i * 2,
      time: 1000 + i * 100,
      data: {
        callId,
        name: `tool-${i}`,
        arguments: JSON.stringify({ path: i === 18 ? `/work/${'a'.repeat(120)}` : `/work/file-${i}.js` }),
      },
    })
    if (i < 18) {
      events.push({
        type: 'tool/result',
        seq: i * 2 + 1,
        time: 1000 + i * 100 + 45,
        data: { message: { toolCallId: callId } },
      })
    }
  }
  const trail = compactActivityTrail(events)
  assert.equal(trail.startedAt, 1000)
  assert.equal(trail.steps.length, 15)
  assert.equal(trail.steps[0].name, 'tool-4')
  assert.equal(trail.steps[0].done, true)
  assert.equal(trail.steps[0].ms, 45)
  const last = trail.steps.at(-1)
  assert.equal(last.name, 'tool-18')
  assert.equal(last.done, false)
  assert.equal(last.ms, undefined)
  assert.equal(last.target.length, 81)
  assert.ok(last.target.endsWith('…'))
})

test('activity endpoint validates id, returns idle when not running, and serves live steps on demand', async () => {
  const idle = harness()
  assert.equal((await get(idle, '/api/lite/activity')).status, 400)
  const idleBody = await (await get(idle, '/api/lite/activity?id=s1')).json()
  assert.deepEqual(idleBody, { ok: true, running: false, startedAt: null, steps: [] })

  const events = [
    { type: 'turn/start', seq: 1, time: 5000 },
    { type: 'tool/call', seq: 2, time: 5100, data: { callId: 'c1', name: 'read', arguments: JSON.stringify({ path: 'README.md' }) } },
    { type: 'tool/result', seq: 3, time: 5220, data: { message: { toolCallId: 'c1' } } },
    { type: 'tool/call', seq: 4, time: 5300, data: { callId: 'c2', name: 'bash', arguments: JSON.stringify({ command: 'npm test' }) } },
  ]
  const session = {
    id: 's1',
    snapshotEvents(start, end) {
      return events.filter((event) => event.seq >= start && event.seq < end)
    },
  }
  const live = harness({
    agents: { get: () => ({ id: 'agent-s1', status: 'running', session }) },
  }, { events, cursor: 4 })
  const liveBody = await (await get(live, '/api/lite/activity?id=s1')).json()
  assert.deepEqual(liveBody, {
    ok: true,
    running: true,
    startedAt: 5000,
    steps: [
      { name: 'read', target: 'README.md', done: true, ms: 120, startedAt: 5100 },
      { name: 'bash', target: 'npm test', done: false, startedAt: 5300 },
    ],
  })
})

test('bootstrap reads model catalog from DSH 0.3 modelController.catalog when sessionController.modelCatalog is absent', async () => {
  const h = harness({
    modelController: {
      async catalog() {
        return {
          default: { provider: 'openai', model: 'gpt-5' },
          groups: [{ id: 'openai', name: 'OpenAI', models: [{ id: 'gpt-5', name: 'GPT-5' }] }],
        }
      },
    },
    sessionController: {
      async prompt() { return { accepted: true } },
      async selectModel() { return { selected: {} } },
      cancel() { return { accepted: true } },
      async create() { return { sessionId: 's-new' } },
      async fork() { return { sessionId: 's-fork' } },
      async resolveAgent() { return { error: { code: 'session/not-found', message: 'missing' } } },
      async updateQueue() { return { accepted: true } },
      async rename() { return { title: 't', seq: 1 } },
    },
  })
  const res = await get(h, '/api/lite/bootstrap?refresh=1')
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.deepEqual(body.models, {
    default: { provider: 'openai', model: 'gpt-5' },
    groups: [{ id: 'openai', name: 'OpenAI', models: [{ id: 'gpt-5', name: 'GPT-5' }] }],
  })
})

test('session list, state, and insights read DSH 0.3 getProjections and getProjectionsFromCache when cachedSnapshot is absent', async () => {
  const liveSession = {
    id: 's1',
    snapshotEvents(start, end) {
      return []
    },
  }
  const h = harness({
    agents: { get: (id) => (id === 's1' ? { id: 'agent-s1', status: 'idle', session: liveSession } : undefined) },
    sessionProjectionCache: {},
    sessionProjections: {
      getProjections(session, keys) {
        assert.equal(session, liveSession)
        const values = {
          title: 'Live 0.3 Title',
          sessionListMetadata: { blank: false, lastPromptAt: 500 },
          userQuestions: {
            active: [{ callId: 'call-1', state: 'continued', questions: [{ id: 'q1', question: 'Ready?' }] }],
          },
          plan: { phase: 'reviewing', items: [] },
        }
        return {
          asOfSeq: 12,
          values: Object.fromEntries(Object.entries(values).filter(([key]) => keys.includes(key))),
        }
      },
      getProjectionsFromCache(header, keys, options) {
        if (header.id !== 's3') return undefined
        if (options?.acceptLowerFormatVersion === true) {
          return { asOfSeq: 1, values: { title: 'Cold Lower Title' } }
        }
        if (keys.includes('title')) return undefined
        return {
          asOfSeq: 1,
          values: {
            title: 'Cold 0.3 Title',
            sessionListMetadata: { blank: false, lastPromptAt: 200 },
            contextPressure: { projectedTokens: 500, contextWindow: 2000 },
          },
        }
      },
    },
  })

  const listBody = await (await get(h, '/api/lite/sessions')).json()
  assert.equal(listBody.ok, true)
  const s1Row = listBody.sessions.find((row) => row.id === 's1')
  const s3Row = listBody.sessions.find((row) => row.id === 's3')
  assert.equal(s1Row.title, 'Live 0.3 Title')
  assert.equal(s1Row.attention, 'question')
  assert.equal(s3Row.title, 'Cold Lower Title')

  const stateBody = await (await get(h, '/api/lite/session?id=s1')).json()
  assert.equal(stateBody.ok, true)
  assert.equal(stateBody.session.title, 'Live 0.3 Title')
  assert.equal(stateBody.session.waiting, true)
  assert.equal(stateBody.session.questions[0].callId, 'call-1')

  const insightsBody = await (await get(h, '/api/lite/insights?id=s3')).json()
  assert.equal(insightsBody.ok, true)
  assert.equal(insightsBody.insights.context.percent, 25)
})

