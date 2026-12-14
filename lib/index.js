/**
 * dsh-lite — a deliberately small mobile surface for one DSH Web host.
 *
 * The full Web UI fetches every Session projection on list refresh and a full
 * projection baseline when a Session opens. This plugin serves a separate page
 * and a separate API that only reads:
 *   - recent Session headers + cached title/list metadata (no projection fold),
 *   - the model catalog and one Session's modelSelection,
 *   - a bounded newest segment of one Session plus incremental message tails
 *     (no tool calls, old turns, attachments, trace, or context projections),
 *   - queue edits and slash-command execution through the host seams.
 *
 * The page is public (it contains no data); every /api/lite route is registered
 * through connection.fetch and therefore inherits DSH's Host/Origin fence and
 * browser/API cookie authentication. No second auth scheme.
 */

import { randomUUID } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-lite'

const PUBLIC_DIR = fileURLToPath(new URL('../public/', import.meta.url))
const LIST_LIMIT = 30
const BOOTSTRAP_TTL_MS = 10_000
const CATALOG_TTL_MS = 5 * 60_000
const CATALOG_FAILURE_TTL_MS = 15_000
const COMMAND_TTL_MS = 30_000
const MAX_MESSAGE_CHARS = 12_000
const MAX_GOAL_CHARS = 2_000
const MAX_PROMPT_CHARS = 16_000
const MAX_PROMPT_IMAGES = 4
const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const MAX_IMAGE_TOTAL_BYTES = 6 * 1024 * 1024
const MAX_IMAGE_DATA_CHARS = 4 * 1024 * 1024
const MAX_IMAGE_NAME_CHARS = 120
const IMAGE_MEDIA_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/
const ACTIVITY_SCAN_EVENTS = 240
const MAX_ACTIVITY_TARGET_CHARS = 120
const MAX_ACTIVITY_TRAIL_TARGET_CHARS = 80
const MAX_ACTIVITY_TRAIL_STEPS = 15
const MAX_ACTIVITY_NAME_CHARS = 60
const MAX_QUEUE_TEXT = 4_000
const MAX_TITLE_CHARS = 200
const MAX_PATH_CHARS = 1024
const MAX_SEARCH_CHARS = 80
const MAX_QUESTION_CALLS = 3
const MAX_QUESTION_OPTIONS = 8
const MAX_QUESTION_TEXT_CHARS = 600
const MAX_QUESTION_DETAIL_CHARS = 2_000
const MAX_ANSWERS = 12
const MAX_ANSWER_SELECTIONS = 12
const MAX_ANSWER_CUSTOM_CHARS = 2_000
const QUESTION_FALLBACK_WAIT_MS = 10 * 60_000
// The Lite page stops polling while hidden. A recent poll of the exact session
// means someone is looking at it on the phone right now.
const QUESTION_LITE_ACTIVE_MS = 30_000
// Approvals block a running tool, so they are held far less patiently than a
// question. If the phone stops polling, hand the request back (or fail closed).
const APPROVAL_IDLE_MS = 45_000
const APPROVAL_WAIT_MS = 5 * 60_000
const MAX_APPROVAL_CALLS = 3
const MAX_APPROVAL_TOOL_CHARS = 120
const MAX_APPROVAL_REASON_CHARS = 2_000
const MAX_APPROVAL_DISPLAY_CHARS = 600
const SEGMENT_LIMIT = 12
const HISTORY_LIMIT = 12
const HISTORY_CHUNK = 500
const INCREMENTAL_LIMIT = 60
const INCREMENTAL_CHARS = 32_000

const LIST_HINT_KEYS = ['title', 'sessionListMetadata']
const LIVE_LIST_HINT_KEYS = ['title', 'sessionListMetadata', 'userQuestions', 'goal']
const SESSION_HINT_KEYS = ['title', 'sessionListMetadata', 'modelSelection', 'userQuestions', 'goal', 'inbox', 'contextPressure', 'plan']
const INSIGHT_HINT_KEYS = ['tokenUsage', 'contextBreakdown', 'contextPressure', 'plan']

const CSP = [
  "default-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data:",
  "style-src 'self'",
  "script-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

const ASSET_ROUTES = [
  ['/lite/', 'index.html', 'text/html; charset=utf-8', 'no-cache'],
  ['/lite/index.html', 'index.html', 'text/html; charset=utf-8', 'no-cache'],
  ['/lite/app.js', 'app.js', 'text/javascript; charset=utf-8', 'no-cache'],
  ['/lite/i18n.js', 'i18n.js', 'text/javascript; charset=utf-8', 'no-cache'],
  ['/lite/style.css', 'style.css', 'text/css; charset=utf-8', 'no-cache'],
  ['/lite/theme.css', 'theme.css', 'text/css; charset=utf-8', 'no-cache'],
  ['/lite/theme.js', 'theme.js', 'text/javascript; charset=utf-8', 'no-cache'],
  ['/lite/question-answers.js', 'question-answers.js', 'text/javascript; charset=utf-8', 'no-cache'],
  ['/lite/manifest.webmanifest', 'manifest.webmanifest', 'application/manifest+json; charset=utf-8', 'no-cache'],
  ['/lite/sw.js', 'sw.js', 'text/javascript; charset=utf-8', 'no-cache'],
  ['/lite/icon-192.png', 'icon-192.png', 'image/png', 'public, max-age=86400'],
  ['/lite/icon-512.png', 'icon-512.png', 'image/png', 'public, max-age=86400'],
  ['/lite/favicon.svg', 'favicon.svg', 'image/svg+xml', 'public, max-age=86400'],
]

let bootstrapCache = { at: 0, value: undefined }
let catalogCache = { at: 0, value: undefined, ttl: CATALOG_TTL_MS }
const commandCache = new Map()
const assetCache = new Map()
const pendingQuestionStores = new WeakMap()
const pendingApprovalStores = new WeakMap()
const liteActivity = new WeakMap()

/**
 * Mount the static page and the compact API in the Web host.
 * @param ctx - Cordis context of the dsh-lite bundle row.
 */
export function apply(ctx) {
  ctx.inject(['webServer'], (c) => {
    c.effect(() => {
      const disposers = staticRoutes().map((route) => c.webServer.register(route))
      return () => {
        for (const dispose of disposers) dispose()
      }
    }, 'dsh-lite: static routes')
  })

  ctx.inject(['connection', 'sessionQuery', 'sessionController', 'sessionProjections'], (c) => {
    c.effect(() => {
      const disposers = apiRoutes(c).map((route) => c.connection.fetch.register(route))
      c.logger?.info?.('dsh-lite: /lite/ ready')
      return () => {
        for (const dispose of disposers) dispose()
      }
    }, 'dsh-lite: api routes')

    // The Web host's Remote bridge claims every question even when no page is
    // connected, so a phone-only user would otherwise wait forever. This
    // listener runs before that bridge: with a live full page it delegates,
    // and without one it holds the question for the Lite answer card.
    c.effect(() => {
      const dispose = c.on(
        'user-questions/request',
        (request, next) => relayQuestion(c, request, next),
        { prepend: true, global: true },
      )
      return () => {
        dispose()
        rejectPendingQuestions(c, new Error('dsh-lite: question fallback was disposed'))
      }
    }, 'dsh-lite: user question fallback')

    // Approvals are blocking: claim one only while this exact session is being
    // polled by Lite. Otherwise the full page (or the host's fail-closed
    // answerer) keeps ownership. A silent phone hands the request back.
    c.effect(() => {
      const dispose = c.on(
        'approval/request',
        (request, next) => relayApproval(c, request, next),
        { prepend: true, global: true },
      )
      return () => {
        dispose()
        rejectPendingApprovals(c, 'unavailable')
      }
    }, 'dsh-lite: approval fallback')
  })

  // The slash-command seam is optional: profiles without `commands` keep the
  // rest of /api/lite working instead of leaving every route pending.
  ctx.inject(['connection', 'sessionController', 'commands'], (c) => {
    c.effect(() => {
      const disposers = commandRoutes(c).map((route) => c.connection.fetch.register(route))
      return () => {
        for (const dispose of disposers) dispose()
      }
    }, 'dsh-lite: command routes')
  })
}

function staticRoutes() {
  return [
    {
      kind: 'exact',
      path: '/lite',
      handler: (_req, res) => {
        res.writeHead(302, { location: '/lite/' })
        res.end()
      },
    },
    ...ASSET_ROUTES.map(([path, file, type, cacheControl]) => ({
      kind: 'exact',
      path,
      handler: (req, res) => serveAsset(req, res, file, type, cacheControl),
    })),
  ]
}

function serveAsset(req, res, file, type, cacheControl) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { allow: 'GET, HEAD' })
    res.end()
    return
  }
  let body
  try {
    const path = join(PUBLIC_DIR, file)
    const mtimeMs = statSync(path).mtimeMs
    const cached = assetCache.get(file)
    if (cached !== undefined && cached.mtimeMs === mtimeMs) {
      body = cached.body
    } else {
      body = readFileSync(path)
      assetCache.set(file, { mtimeMs, body })
    }
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('not found')
    return
  }
  res.writeHead(200, {
    'content-type': type,
    'content-length': body.byteLength,
    'cache-control': cacheControl,
    'content-security-policy': CSP,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  })
  res.end(req.method === 'HEAD' ? undefined : body)
}

function apiRoutes(c) {
  const route = (path, methods, fetch) => ({ path, methods, requestBody: 'buffered', fetch })
  return [
    route('/api/lite/bootstrap', ['GET'], (request) => handleBootstrap(c, request)),
    route('/api/lite/session', ['GET'], (request) => handleSession(c, request)),
    route('/api/lite/insights', ['GET'], (request) => handleInsights(c, request)),
    route('/api/lite/activity', ['GET'], (request) => handleActivity(c, request)),
    route('/api/lite/history', ['GET'], (request) => handleHistory(c, request)),
    route('/api/lite/queue', ['POST'], (request) => handleQueue(c, request)),
    route('/api/lite/prompt', ['POST'], (request) => handlePrompt(c, request)),
    route('/api/lite/model', ['POST'], (request) => handleModel(c, request)),
    route('/api/lite/cancel', ['POST'], (request) => handleCancel(c, request)),
    route('/api/lite/new', ['POST'], (request) => handleNew(c, request)),
    route('/api/lite/fork', ['POST'], (request) => handleFork(c, request)),
    route('/api/lite/permissions', ['GET', 'POST'], (request) => handlePermissions(c, request)),
    route('/api/lite/rename', ['POST'], (request) => handleRename(c, request)),
    route('/api/lite/archive', ['POST'], (request) => handleArchive(c, request)),
    route('/api/lite/unarchive', ['POST'], (request) => handleUnarchive(c, request)),
    route('/api/lite/pin', ['POST'], (request) => handlePin(c, request)),
    route('/api/lite/archived', ['GET'], (request) => handleArchivedList(c, request)),
    route('/api/lite/sessions', ['GET'], (request) => handleSessions(c, request)),
    route('/api/lite/answer', ['POST'], (request) => handleAnswer(c, request)),
    route('/api/lite/approval', ['POST'], (request) => handleApproval(c, request)),
    route('/api/lite/workspace', ['POST'], (request) => handleCreateWorkspace(c, request)),
  ]
}

function commandRoutes(c) {
  const route = (path, methods, fetch) => ({ path, methods, requestBody: 'buffered', fetch })
  return [
    route('/api/lite/commands', ['GET'], (request) => handleCommands(c, request)),
    route('/api/lite/command', ['POST'], (request) => handleCommand(c, request)),
  ]
}

async function handleBootstrap(c, request) {
  const url = new URL(request.url)
  const force = url.searchParams.get('refresh') === '1'
  if (!force && bootstrapCache.value !== undefined && Date.now() - bootstrapCache.at < BOOTSTRAP_TTL_MS) {
    return jsonResponse(bootstrapCache.value)
  }
  try {
    const [page, models, presets] = await Promise.all([
      buildSessionList(c, request.signal),
      getCatalog(c, force),
      getPresets(c),
    ])
    const value = {
      ok: true,
      sessions: page.rows,
      activeTotal: page.total,
      activeHasMore: page.rows.length < page.total,
      models,
      presets,
      workspaces: workspaceList(c),
      archivedCount: archivedIds(c).length,
      generatedAt: Date.now(),
    }
    bootstrapCache = { at: Date.now(), value }
    return jsonResponse(value)
  } catch (error) {
    return errorResponse(c, 'bootstrap', error)
  }
}

async function handleSession(c, request) {
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  const afterRaw = url.searchParams.get('after')
  let after
  if (afterRaw !== null) {
    after = Number(afterRaw)
    if (!/^\d+$/.test(afterRaw) || !Number.isSafeInteger(after)) {
      return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'after must be a non-negative integer' } }, 400)
    }
  }
  if (typeof id !== 'string' || id.length === 0) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'id is required' } }, 400)
  }
  noteLiteActivity(c, id)
  try {
    const session = await buildSessionState(c, id, request.signal, after)
    return jsonResponse({ ok: true, session })
  } catch (error) {
    return errorResponse(c, 'session', error)
  }
}

async function handleInsights(c, request) {
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (typeof id !== 'string' || id.length === 0) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'id is required' } }, 400)
  }
  try {
    return jsonResponse({ ok: true, insights: await buildInsights(c, id, request.signal) })
  } catch (error) {
    return errorResponse(c, 'insights', error)
  }
}

async function handleActivity(c, request) {
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (typeof id !== 'string' || id.length === 0) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'id is required' } }, 400)
  }
  try {
    return jsonResponse({ ok: true, ...await buildActivityTrail(c, id, request.signal) })
  } catch (error) {
    return errorResponse(c, 'activity', error)
  }
}

async function handleHistory(c, request) {
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  const beforeRaw = url.searchParams.get('beforeSeq')
  if (typeof id !== 'string' || id.length === 0) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'id is required' } }, 400)
  }
  if (beforeRaw !== null && !/^\d+$/.test(beforeRaw)) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'beforeSeq must be a non-negative integer' } }, 400)
  }
  const beforeSeq = beforeRaw === null ? undefined : Number(beforeRaw)
  if (beforeSeq !== undefined && !Number.isSafeInteger(beforeSeq)) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'beforeSeq must be a non-negative integer' } }, 400)
  }
  try {
    const page = await buildHistory(c, id, beforeSeq, request.signal)
    return jsonResponse({ ok: true, ...page })
  } catch (error) {
    return errorResponse(c, 'history', error)
  }
}

async function handleQueue(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  const itemId = stringField(body, 'itemId')
  const action = stringField(body, 'action')
  if (sessionId === undefined || itemId === undefined || !['edit', 'remove', 'steer'].includes(action)) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId, itemId, and action (edit|remove|steer) are required' } }, 400)
  }
  const text = stringField(body, 'text')
  if (action === 'edit' && (text === undefined || text.trim().length === 0)) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'text is required for a queue edit' } }, 400)
  }
  if (action === 'edit' && text.length > MAX_QUEUE_TEXT) {
    return jsonResponse({ ok: false, error: { code: 'lite/too-long', message: `queue text exceeds ${MAX_QUEUE_TEXT} characters` } }, 413)
  }
  try {
    await c.sessionController.updateQueue({
      sessionId,
      itemId,
      action: action === 'edit'
        ? { kind: 'edit', content: [{ type: 'text', text }] }
        : { kind: action },
    })
    bootstrapCache.at = 0
    return jsonResponse({ ok: true, accepted: true })
  } catch (error) {
    return errorResponse(c, 'queue', error)
  }
}

async function handleCommands(c, request) {
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (typeof id !== 'string' || id.length === 0) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'id is required' } }, 400)
  }
  const force = url.searchParams.get('refresh') === '1'
  try {
    const cached = commandCache.get(id)
    if (!force && cached !== undefined && Date.now() - cached.at < COMMAND_TTL_MS) {
      return jsonResponse({ ok: true, commands: cached.value })
    }
    const agent = await resolveAgentOf(c, id)
    const registry = commandsOf(c, agent)
    const commands = (registry?.list(agent) ?? []).map((command) => ({
      name: command.name,
      description: command.description,
      hint: command.input?.hint ?? '',
    }))
    commandCache.set(id, { at: Date.now(), value: commands })
    return jsonResponse({ ok: true, commands })
  } catch (error) {
    return errorResponse(c, 'commands', error)
  }
}

async function handleCommand(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  const line = stringField(body, 'line')
  if (sessionId === undefined || line === undefined || !line.trim().startsWith('/')) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId and a slash command line are required' } }, 400)
  }
  if (line.length > MAX_PROMPT_CHARS) {
    return jsonResponse({ ok: false, error: { code: 'lite/too-long', message: `command exceeds ${MAX_PROMPT_CHARS} characters` } }, 413)
  }
  try {
    const agent = await resolveAgentOf(c, sessionId)
    const registry = commandsOf(c, agent)
    const value = await registry?.execute(agent, line.trim(), [], request.signal)
    commandCache.delete(sessionId)
    if (value === undefined) return jsonResponse({ ok: true, executed: false })
    bootstrapCache.at = 0
    return jsonResponse({ ok: true, executed: true, commandId: value.commandId, result: value.result })
  } catch (error) {
    commandCache.delete(sessionId)
    return errorResponse(c, 'command', error)
  }
}

/**
 * Unwrap the Session controller's agent lookup. It returns `{agent}` or a
 * stable `{error}` failure; the wrapper is not a scope key, so passing it to
 * the command registry would hide every preset-scoped command.
 */
async function resolveAgentOf(c, sessionId) {
  const found = await c.sessionController.resolveAgent(sessionId)
  if (found !== null && typeof found === 'object' && found.error !== undefined) throw found.error
  const agent = found !== null && typeof found === 'object' && found.agent !== undefined ? found.agent : found
  if (agent === null || typeof agent !== 'object') throw new Error(`session "${sessionId}" has no agent`)
  return agent
}

/**
 * Resolve the command registry nearest to the agent. Preset realms may isolate
 * `commands`, so the agent context is authoritative and the host service is
 * only a fallback.
 */
function commandsOf(c, agent) {
  const scoped = agent.ctx?.get?.('commands')
  return scoped ?? c.commands
}

async function handlePrompt(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  const text = typeof body?.text === 'string' ? body.text : ''
  const normalized = normalizePromptImages(body?.images)
  if (normalized.error !== undefined) {
    const { status, ...error } = normalized.error
    return jsonResponse({ ok: false, error }, status)
  }
  const images = normalized.images
  if (sessionId === undefined || (text.trim().length === 0 && images.length === 0)) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId and non-empty text or at least one image are required' } }, 400)
  }
  if (text.length > MAX_PROMPT_CHARS) {
    return jsonResponse({ ok: false, error: { code: 'lite/too-long', message: `prompt exceeds ${MAX_PROMPT_CHARS} characters` } }, 413)
  }
  const content = [
    ...text.trim().length > 0 ? [{ type: 'text', text }] : [],
    ...images,
  ]
  try {
    const result = await c.sessionController.prompt(
      {
        requestId: randomUUID(),
        sessionId,
        mode: 'queue',
        content,
      },
      request.signal,
    )
    bootstrapCache.at = 0
    return jsonResponse({ ok: true, accepted: result.accepted === true })
  } catch (error) {
    return errorResponse(c, 'prompt', error)
  }
}

function normalizePromptImages(value) {
  if (value === undefined || value === null) return { images: [] }
  if (!Array.isArray(value)) return { error: imageError('images must be an array') }
  if (value.length === 0) return { images: [] }
  if (value.length > MAX_PROMPT_IMAGES) {
    return { error: imageError(`at most ${MAX_PROMPT_IMAGES} images are allowed`, 413) }
  }
  const images = []
  let total = 0
  for (const item of value) {
    if (item === null || typeof item !== 'object') return { error: imageError('each image must be an object') }
    const mediaType = stringField(item, 'mediaType')
    const data = stringField(item, 'data')
    if (mediaType === undefined || !IMAGE_MEDIA_TYPES.has(mediaType)) {
      return { error: imageError('mediaType must be image/png, image/jpeg, image/webp, or image/gif') }
    }
    if (data === undefined) return { error: imageError('image data is required') }
    if (data.length > MAX_IMAGE_DATA_CHARS) {
      return { error: imageError('image data is too large', 413) }
    }
    if (!BASE64_PATTERN.test(data)) return { error: imageError('image data must be canonical base64') }
    const bytes = Buffer.from(data, 'base64')
    if (bytes.length === 0 || bytes.toString('base64') !== data) {
      return { error: imageError('image data must be canonical base64') }
    }
    if (!hasImageSignature(bytes, mediaType)) {
      return { error: imageError(`image bytes do not match ${mediaType}`) }
    }
    if (bytes.length > MAX_IMAGE_BYTES) {
      return { error: imageError(`each image must be at most ${MAX_IMAGE_BYTES} bytes`, 413) }
    }
    total += bytes.length
    if (total > MAX_IMAGE_TOTAL_BYTES) {
      return { error: imageError(`images must total at most ${MAX_IMAGE_TOTAL_BYTES} bytes`, 413) }
    }
    const name = typeof item.name === 'string' && item.name.trim().length > 0
      ? truncateText(item.name.trim(), MAX_IMAGE_NAME_CHARS)
      : undefined
    images.push({
      type: 'image',
      mediaType,
      data,
      ...name === undefined ? {} : { name },
    })
  }
  return { images }
}

function hasImageSignature(bytes, mediaType) {
  if (mediaType === 'image/png') {
    return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  }
  if (mediaType === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  }
  if (mediaType === 'image/webp') {
    return bytes.length >= 12 &&
      bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP'
  }
  if (mediaType === 'image/gif') {
    return bytes.length >= 6 &&
      (bytes.toString('ascii', 0, 6) === 'GIF87a' || bytes.toString('ascii', 0, 6) === 'GIF89a')
  }
  return false
}

function imageError(message, status = 400) {
  return {
    status,
    code: status === 413 ? 'lite/too-large' : 'lite/bad-request',
    message,
  }
}

async function handleModel(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  const provider = stringField(body, 'provider')
  const model = stringField(body, 'model')
  const reasoningEffort = stringField(body, 'reasoningEffort')
  if (sessionId === undefined || provider === undefined || model === undefined) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId, provider, and model are required' } }, 400)
  }
  try {
    const value = await c.sessionController.selectModel({
      sessionId,
      provider,
      model,
      ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
    })
    bootstrapCache.at = 0
    return jsonResponse({ ok: true, selected: value.selected })
  } catch (error) {
    return errorResponse(c, 'model', error)
  }
}

async function handleCancel(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  if (sessionId === undefined) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId is required' } }, 400)
  }
  try {
    const value = c.sessionController.cancel({ sessionId })
    return jsonResponse({ ok: true, accepted: value.accepted === true })
  } catch (error) {
    return errorResponse(c, 'cancel', error)
  }
}

async function handleNew(c, request) {
  const body = await readJson(request)
  const cwd = stringField(body, 'cwd')
  const workspaceId = stringField(body, 'workspaceId')
  const agentPreset = stringField(body, 'agentPreset')
  const options = {}
  if (cwd !== undefined) options.cwd = cwd
  if (workspaceId !== undefined) options.workspaceId = workspaceId
  if (agentPreset !== undefined) options.agentPreset = agentPreset
  try {
    const blankId = await findReusableBlankSession(c, { workspaceId, cwd, agentPreset }, request.signal)
    if (blankId !== undefined) options.sessionId = blankId
    const value = await c.sessionController.create(options)
    bootstrapCache.at = 0
    return jsonResponse({
      ok: true,
      sessionId: value.sessionId,
      ...blankId !== undefined && value.sessionId === blankId ? { reused: true } : {},
    })
  } catch (error) {
    return errorResponse(c, 'new', error)
  }
}

async function handleCreateWorkspace(c, request) {
  const body = await readJson(request)
  const path = stringField(body, 'path')?.trim()
  if (path === undefined || path.length === 0) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'path is required' } }, 400)
  }
  if (path.length > MAX_PATH_CHARS) {
    return jsonResponse({ ok: false, error: { code: 'lite/too-long', message: `path exceeds ${MAX_PATH_CHARS} characters` } }, 413)
  }
  const controller = workspaceOf(c)
  if (controller === undefined || typeof controller.create !== 'function') {
    return jsonResponse({ ok: false, error: { code: 'lite/unsupported', message: 'this deployment cannot create workspaces' } }, 501)
  }
  try {
    const value = await controller.create({ path })
    bootstrapCache.at = 0
    const workspace = compactWorkspace(value?.workspace)
    return jsonResponse({
      ok: true,
      ...workspace === undefined ? {} : { workspace },
      created: value?.created === true,
    })
  } catch (error) {
    return errorResponse(c, 'workspace', error)
  }
}

async function handleFork(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  if (sessionId === undefined) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId is required' } }, 400)
  }
  try {
    const value = await c.sessionController.fork({ sessionId })
    bootstrapCache.at = 0
    return jsonResponse({ ok: true, sessionId: value.sessionId })
  } catch (error) {
    return errorResponse(c, 'fork', error)
  }
}

async function handlePermissions(c, request) {
  const service = c.get('permissionPresets') ?? c.permissionPresets
  if (service === undefined || service === null || typeof service.catalog !== 'function' || typeof service.set !== 'function') {
    return jsonResponse({ ok: false, error: { code: 'lite/unsupported', message: 'this deployment has no permission presets' } }, 501)
  }
  const url = new URL(request.url)
  let body = null
  let sessionId
  if (request.method === 'GET') {
    sessionId = url.searchParams.get('id')
  } else {
    body = await readJson(request)
    sessionId = stringField(body, 'sessionId')
  }
  if (typeof sessionId !== 'string' || sessionId.length === 0) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'id is required' } }, 400)
  }
  try {
    const agent = await resolveAgentOf(c, sessionId)
    if (request.method === 'GET') {
      const catalog = service.catalog()
      return jsonResponse({
        ok: true,
        current: service.current(agent.session),
        options: compactPermissionOptions(catalog?.options),
      })
    }
    const preset = stringField(body ?? {}, 'preset')
    if (preset === undefined) {
      return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'preset is required' } }, 400)
    }
    service.set(agent.session, preset)
    return jsonResponse({ ok: true, current: service.current(agent.session), options: compactPermissionOptions(service.catalog()?.options) })
  } catch (error) {
    return errorResponse(c, 'permissions', error)
  }
}

function compactPermissionOptions(options) {
  if (!Array.isArray(options)) return []
  return options.slice(0, 20).map((option) => ({
    value: String(option.value),
    name: typeof option.name === 'string' && option.name.length > 0 ? option.name : String(option.value),
    ...typeof option.description === 'string' && option.description.length > 0 ? { description: option.description } : {},
  }))
}

async function handleRename(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  const title = stringField(body, 'title')?.trim()
  if (sessionId === undefined || title === undefined || title.length === 0) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId and a non-empty title are required' } }, 400)
  }
  if (title.length > MAX_TITLE_CHARS) {
    return jsonResponse({ ok: false, error: { code: 'lite/too-long', message: `title exceeds ${MAX_TITLE_CHARS} characters` } }, 413)
  }
  try {
    const value = await c.sessionController.rename({ sessionId, title })
    bootstrapCache.at = 0
    return jsonResponse({ ok: true, title: typeof value?.title === 'string' ? value.title : title })
  } catch (error) {
    return errorResponse(c, 'rename', error)
  }
}

async function handleArchive(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  if (sessionId === undefined) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId is required' } }, 400)
  }
  const controller = workspaceOf(c)
  if (controller === undefined) {
    return jsonResponse({ ok: false, error: { code: 'lite/unsupported', message: 'this deployment has no workspace controller' } }, 501)
  }
  try {
    await controller.archiveSession({
      sessionId,
      ...body.stopActivity === true ? { stopActivity: true } : {},
    })
    bootstrapCache.at = 0
    return jsonResponse({ ok: true, archivedCount: archivedIds(c).length })
  } catch (error) {
    return errorResponse(c, 'archive', error)
  }
}

async function handleUnarchive(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  if (sessionId === undefined) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId is required' } }, 400)
  }
  const controller = workspaceOf(c)
  if (controller === undefined) {
    return jsonResponse({ ok: false, error: { code: 'lite/unsupported', message: 'this deployment has no workspace controller' } }, 501)
  }
  try {
    await controller.unarchiveSession({ sessionId })
    bootstrapCache.at = 0
    return jsonResponse({ ok: true, archivedCount: archivedIds(c).length })
  } catch (error) {
    return errorResponse(c, 'unarchive', error)
  }
}

async function handleArchivedList(c, request) {
  return respondSessionPage(c, request, true, 'archived')
}

async function handleSessions(c, request) {
  const scope = new URL(request.url).searchParams.get('scope') ?? 'active'
  if (scope !== 'active' && scope !== 'archived') {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'scope must be active or archived' } }, 400)
  }
  return respondSessionPage(c, request, scope === 'archived', 'sessions')
}

async function respondSessionPage(c, request, archivedOnly, operation) {
  const options = pageOptions(new URL(request.url))
  if (options === null) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'offset must be a non-negative integer' } }, 400)
  }
  try {
    const page = await collectSessionRows(c, request.signal, archivedOnly, options)
    return jsonResponse({
      ok: true,
      sessions: page.rows,
      total: page.total,
      offset: page.offset,
      limit: page.limit,
      hasMore: page.offset + page.rows.length < page.total,
      archivedCount: archivedIds(c).length,
    })
  } catch (error) {
    return errorResponse(c, operation, error)
  }
}

function pageOptions(url) {
  const raw = url.searchParams.get('offset')
  let offset = 0
  if (raw !== null) {
    if (!/^\d+$/.test(raw)) return null
    offset = Number(raw)
    if (!Number.isSafeInteger(offset)) return null
  }
  const query = (url.searchParams.get('q') ?? '').trim().slice(0, MAX_SEARCH_CHARS)
  return { offset, query }
}

async function handlePin(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  if (sessionId === undefined || typeof body.pinned !== 'boolean') {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId and a boolean pinned are required' } }, 400)
  }
  const controller = workspaceOf(c)
  if (controller === undefined) {
    return jsonResponse({ ok: false, error: { code: 'lite/unsupported', message: 'this deployment has no workspace controller' } }, 501)
  }
  const pinned = body.pinned
  try {
    if (pinned) await controller.pinSession({ sessionId })
    else await controller.unpinSession({ sessionId })
    bootstrapCache.at = 0
    return jsonResponse({ ok: true, pinned })
  } catch (error) {
    return errorResponse(c, 'pin', error)
  }
}

async function handleAnswer(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  const callId = stringField(body, 'callId')
  if (sessionId === undefined || callId === undefined) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId and callId are required' } }, 400)
  }
  const answers = normalizeAnswerBatch(body.answers)
  if (answers === null) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'answers must name each question once' } }, 400)
  }
  // A held blocking question is resolved in-process; a timed-out one goes
  // through the user-questions service as a continued reply.
  const held = await answerPendingQuestion(c, sessionId, callId, answers)
  if (held === 'invalid') {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'answers must name each waiting question once' } }, 400)
  }
  if (held === 'not-ready') {
    return jsonResponse({ ok: false, error: { code: 'lite/question-not-ready', message: 'the answer channel is still opening; try again' } }, 409)
  }
  if (held === 'accepted') return jsonResponse({ ok: true, accepted: true })
  const agent = c.get('agents')?.get(sessionId)
  if (agent === undefined) {
    return jsonResponse({ ok: false, error: { code: 'lite/no-live-agent', message: 'the session is not live; reopen it in DSH first' } }, 409)
  }
  const service = c.get('userQuestions') ?? c.userQuestions
  if (service === undefined || typeof service.answer !== 'function') {
    return jsonResponse({ ok: false, error: { code: 'lite/unsupported', message: 'this deployment has no user-questions service' } }, 501)
  }
  try {
    const accepted = await service.answer(agent, callId, { answers })
    if (accepted !== true) {
      return jsonResponse({ ok: false, error: { code: 'lite/question-not-answerable', message: 'the question is no longer waiting for a reply' } }, 409)
    }
    return jsonResponse({ ok: true, accepted: true })
  } catch (error) {
    return errorResponse(c, 'answer', error)
  }
}

async function handleApproval(c, request) {
  const body = await readJson(request)
  const sessionId = stringField(body, 'sessionId')
  const id = stringField(body, 'id')
  const decision = stringField(body, 'decision')
  if (sessionId === undefined || id === undefined || (decision !== 'allow' && decision !== 'reject')) {
    return jsonResponse({ ok: false, error: { code: 'lite/bad-request', message: 'sessionId, id, and decision allow|reject are required' } }, 400)
  }
  const record = pendingApprovalStores.get(c)?.get(sessionId)?.get(id)
  if (record === undefined || record.done) {
    return jsonResponse({ ok: false, error: { code: 'lite/approval-not-answerable', message: 'the approval is no longer waiting for a decision' } }, 409)
  }
  record.finish(undefined, decision === 'allow' ? 'allowed-once' : 'rejected')
  bootstrapCache.at = 0
  c.logger?.info?.(`dsh-lite: ${decision === 'allow' ? 'allowed' : 'rejected'} ${record.toolName} for ${sessionId}`)
  return jsonResponse({ ok: true, accepted: true })
}

function normalizeAnswerBatch(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_ANSWERS) return null
  const rows = []
  const seen = new Set()
  for (const item of value) {
    if (item === null || typeof item !== 'object') return null
    const id = stringField(item, 'id')
    if (id === undefined || seen.has(id)) return null
    seen.add(id)
    const selected = Array.isArray(item.selected)
      ? item.selected.filter((option) => typeof option === 'string' && option.length > 0)
      : []
    if (selected.length > MAX_ANSWER_SELECTIONS) return null
    const custom = typeof item.custom === 'string' ? item.custom.trim() : ''
    if (custom.length > MAX_ANSWER_CUSTOM_CHARS) return null
    // Empty selected + no custom is the protocol's explicit "skipped" answer.
    rows.push({ id, selected, ...custom.length > 0 ? { custom } : {} })
  }
  return rows
}

/**
 * Mirror the question on both surfaces when the Web host's gateway exposes its
 * pending-event table. Lite then settles the same pending event a full-page
 * client would, so the gateway sends its normal cancel frame to every other
 * window. Without those internals, fall back to one-surface arbitration.
 *
 * Two request shapes arrive here. The timed schema keys itself with
 * `wait.callId`. The blocking `legacy` tool — the default — carries no such
 * key, so Lite keys that card by a synthetic id and finds the gateway's
 * pending event again by agent plus question identity. Either way the request
 * is also forwarded (`next`) so the full page shows the same card.
 */
function relayQuestion(c, request, next) {
  const bridge = remoteQuestionBridge(c)
  if (bridge !== null) return relayWithRemoteBridge(c, request, bridge, next)
  return relayAsFallback(c, request, next)
}

function remoteQuestionBridge(c) {
  try {
    const gateway = c.get('typertGateway') ?? c.typertGateway
    if (gateway === undefined || gateway === null) return null
    if (typeof gateway.settleRemoteEvent !== 'function') return null
    if (!(gateway.pendingRemoteEvents instanceof Map)) return null
    return gateway
  } catch {
    return null
  }
}

function relayWithRemoteBridge(c, request, bridge, next) {
  const record = createHeldQuestion(c, request, { mode: 'remote', bridge, timeLimit: false })
  // Nothing to key a card under (no live agent or session): forward the
  // request untouched rather than starve it with NO_PROVIDER.
  if (record === undefined) return Promise.resolve().then(next)
  // Forward first: every full-page client gets the same card, exactly as when
  // another full-page tab is open. A client answer resolves this promise.
  Promise.resolve().then(next).then(
    (value) => record.finish(undefined, value),
    (error) => {
      if (record.done) return
      if (!isNoProvider(error)) {
        record.finish(error)
        return
      }
      // No Remote bridge claimed it: this card is now the only answerer.
      record.mode = 'local'
      record.armTimeout()
    },
  )
  return record.answer
}

/**
 * Degraded path for a DSH build without the gateway internals above: only one
 * surface may hold the question, so prefer whichever one is being looked at.
 */
function relayAsFallback(c, request, next) {
  const sessionId = request.agent?.session?.id
  const fullPage = hasFullPageAnswerer(c)
  if (isLiteActive(c, sessionId)) {
    const record = createHeldQuestion(c, request, { mode: 'local', timeLimit: true, watchIdle: fullPage })
    if (record === undefined) return Promise.reject(noProviderError())
    return record.answer.catch((error) => {
      if (error?.code !== 'LITE_HANDOFF') throw error
      // The full page may have closed during the idle window; do not hand the
      // request to a bridge with no connected client.
      if (!hasFullPageAnswerer(c)) return holdQuestion(c, request)
      return Promise.resolve().then(next).catch((handoff) => {
        if (!isNoProvider(handoff)) throw handoff
        return holdQuestion(c, request)
      })
    })
  }
  if (!fullPage) return holdQuestion(c, request)
  return Promise.resolve().then(next).catch((error) => {
    if (!isNoProvider(error)) throw error
    // Every full-page client delegated or disconnected: fall back to Lite.
    return holdQuestion(c, request)
  })
}

function noteLiteActivity(c, sessionId) {
  let seen = liteActivity.get(c)
  if (seen === undefined) {
    seen = new Map()
    liteActivity.set(c, seen)
  }
  const now = Date.now()
  seen.set(sessionId, now)
  if (seen.size > 200) {
    const retainMs = Math.max(QUESTION_LITE_ACTIVE_MS, APPROVAL_IDLE_MS)
    for (const [id, at] of seen) if (now - at >= retainMs) seen.delete(id)
  }
}

function isLiteActive(c, sessionId, windowMs = QUESTION_LITE_ACTIVE_MS) {
  if (typeof sessionId !== 'string' || sessionId.length === 0) return false
  const at = liteActivity.get(c)?.get(sessionId) ?? 0
  return Date.now() - at < windowMs
}

function hasFullPageAnswerer(c) {
  try {
    const gateway = c.get('typertGateway') ?? c.typertGateway
    return gateway !== undefined && typeof gateway.hasLiveClient === 'function' && gateway.hasLiveClient() === true
  } catch {
    return false
  }
}

function isNoProvider(error) {
  return error !== null && typeof error === 'object' && error.code === 'NO_PROVIDER'
}

function createHeldQuestion(c, request, options) {
  const sessionId = request.agent?.session?.id
  const agentId = request.agent?.id
  // `undefined` for the legacy blocking shape; the gateway's pending event is
  // then matched by agent plus question identity instead of by call id.
  const callId = request.wait?.callId
  const questions = compactQuestionRows(request.questions)
  const ids = Array.isArray(request.questions) ? request.questions.map((question) => question?.id) : []
  if (
    typeof sessionId !== 'string' || sessionId.length === 0 ||
    typeof agentId !== 'string' || agentId.length === 0 ||
    (callId !== undefined && (typeof callId !== 'string' || callId.length === 0)) ||
    ids.length === 0 ||
    questions.length !== ids.length ||
    ids.some((id) => typeof id !== 'string' || id.length === 0) ||
    new Set(ids).size !== ids.length
  ) {
    return undefined
  }
  // Store and client key: the real call id when the schema provides one, a
  // synthetic id for legacy questions. The client treats it as opaque.
  const key = callId ?? legacyQuestionKey(agentId)

  c.logger?.info?.(`dsh-lite: ${options.mode === 'remote' ? 'mirroring' : 'holding'} question ${key} for ${sessionId}`)
  const store = questionStore(c)
  let calls = store.get(sessionId)
  if (calls === undefined) {
    calls = new Map()
    store.set(sessionId, calls)
  }
  const previous = calls.get(key)
  if (previous !== undefined) previous.finish(noProviderError())

  let accept
  let refuse
  const answer = new Promise((resolve, reject) => {
    accept = resolve
    refuse = reject
  })
  const record = {
    sessionId,
    agentId,
    callId,
    key,
    ids,
    questions,
    mode: options.mode,
    bridge: options.bridge ?? null,
    done: false,
    timer: undefined,
    idle: undefined,
    answer,
    finish(error, value) {
      if (record.done) return
      record.done = true
      clearTimeout(record.timer)
      clearInterval(record.idle)
      request.signal?.removeEventListener?.('abort', record.abort)
      const current = store.get(sessionId)
      if (current?.get(key) === record) {
        current.delete(key)
        if (current.size === 0) store.delete(sessionId)
      }
      bootstrapCache.at = 0
      if (error === undefined) accept(value)
      else refuse(error)
    },
    armTimeout() {
      if (record.done || record.timer !== undefined) return
      record.timer = setTimeout(() => {
        record.finish(questionTimeoutError())
      }, QUESTION_FALLBACK_WAIT_MS)
      record.timer?.unref?.()
    },
    abort() {
      record.finish(abortError(request.signal))
    },
  }
  if (options.timeLimit !== false) record.armTimeout()
  if (options.watchIdle === true) {
    // The phone was in front when the question arrived. Once it stops polling
    // (screen locked, tab closed, network gone), leave the request untouched
    // for the full page instead of stranding it on a silent phone.
    record.idle = setInterval(() => {
      if (!isLiteActive(c, sessionId)) record.finish(handoffError())
    }, 5_000)
    record.idle?.unref?.()
  }
  calls.set(key, record)
  bootstrapCache.at = 0
  if (request.signal?.aborted === true) record.abort()
  else request.signal?.addEventListener?.('abort', record.abort, { once: true })
  return record
}

let legacyQuestionSeq = 0

/** Synthetic, process-unique card key for a request the schema left unkeyed. */
function legacyQuestionKey(agentId) {
  legacyQuestionSeq = (legacyQuestionSeq + 1) % Number.MAX_SAFE_INTEGER
  return `legacy:${agentId}:${legacyQuestionSeq.toString(36)}`
}

function holdQuestion(c, request) {
  const record = createHeldQuestion(c, request, { mode: 'local', timeLimit: true })
  return record === undefined ? Promise.reject(noProviderError()) : record.answer
}

function questionStore(c) {
  let store = pendingQuestionStores.get(c)
  if (store === undefined) {
    store = new Map()
    pendingQuestionStores.set(c, store)
  }
  return store
}

function pendingQuestionsFor(c, sessionId) {
  const calls = pendingQuestionStores.get(c)?.get(sessionId)
  if (calls === undefined) return []
  return [...calls.values()]
    .filter((record) => !record.done)
    .slice(0, MAX_QUESTION_CALLS)
    .map((record) => ({ callId: record.key, state: 'live', questions: record.questions }))
}

/**
 * Resolve a held request before it reaches the user-questions service.
 * @returns `accepted`, `invalid`, `missing` (no blocking call), or `not-ready`
 *   when the gateway has not exposed the pending event yet.
 */
async function answerPendingQuestion(c, sessionId, key, answers) {
  const record = pendingQuestionStores.get(c)?.get(sessionId)?.get(key)
  if (record === undefined || record.done) return 'missing'
  if (answers.length !== record.ids.length) return 'invalid'
  const seen = new Set(answers.map((answer) => answer.id))
  if (seen.size !== record.ids.length || !record.ids.every((id) => seen.has(id))) return 'invalid'
  if (record.mode === 'local' || record.bridge === null) {
    record.finish(undefined, { answers })
    return 'accepted'
  }

  // The pending event is created asynchronously by the gateway's event queue;
  // wait briefly for it instead of failing a fast tap.
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (record.done) return 'missing'
    if (record.mode === 'local') {
      record.finish(undefined, { answers })
      return 'accepted'
    }
    const pending = findPendingRemoteQuestion(record.bridge, record)
    if (pending !== undefined) {
      try {
        record.bridge.settleRemoteEvent(pending, { kind: 'result', value: { answers } })
      } catch {
        return record.done ? 'missing' : 'not-ready'
      }
      c.logger?.info?.(`dsh-lite: answered question ${record.key} from Lite`)
      return 'accepted'
    }
    await delay(50)
  }
  return record.done ? 'missing' : 'not-ready'
}

/**
 * Locate the gateway's pending event for a held question. Timed requests
 * carry `wait.callId` on both sides. Legacy blocking requests carry no key
 * at all, so identity is "same agent, same unanswered questions in the same
 * order" — the gateway keys those events by an internal id Lite never sees.
 */
function findPendingRemoteQuestion(bridge, record) {
  const pending = bridge.pendingRemoteEvents
  if (!(pending instanceof Map)) return undefined
  for (const entry of pending.values()) {
    const frame = entry?.frame
    if (frame?.event !== 'user-questions/request') continue
    if (frame.agentId !== record.agentId) continue
    if (record.callId === undefined) {
      if (frame.request?.wait !== undefined) continue
      if (!sameQuestionIds(frame.request?.questions, record.ids)) continue
    } else if (frame.request?.wait?.callId !== record.callId) continue
    return entry
  }
  return undefined
}

function sameQuestionIds(questions, ids) {
  if (!Array.isArray(questions) || questions.length !== ids.length) return false
  return questions.every((question, index) => question?.id === ids[index])
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function rejectPendingQuestions(c, error) {
  const store = pendingQuestionStores.get(c)
  if (store === undefined) return
  pendingQuestionStores.delete(c)
  for (const calls of store.values()) {
    for (const record of calls.values()) {
      if (record.mode === 'remote' && record.bridge !== null) {
        const pending = findPendingRemoteQuestion(record.bridge, record)
        if (pending !== undefined && typeof record.bridge.cancelRemoteEvent === 'function') {
          try {
            record.bridge.cancelRemoteEvent(pending, error)
          } catch {
            // The gateway already settled or tore the event down.
          }
        }
      }
      record.finish(error)
    }
  }
}

/**
 * Hold a blocking approval only while the phone is polling that exact session.
 * Otherwise the full page keeps ownership; a silent phone hands it back.
 * Unlike questions there is no mirroring: the approval waterfall allows one
 * answerer, and a stuck full-page card would be worse than one-surface
 * arbitration.
 */
function relayApproval(c, request, next) {
  const sessionId = request?.agent?.session?.id
  if (typeof sessionId !== 'string' || sessionId.length === 0) {
    return Promise.resolve().then(next)
  }
  if (!isLiteActive(c, sessionId, APPROVAL_IDLE_MS)) return Promise.resolve().then(next)
  const record = createHeldApproval(c, request)
  if (record === undefined) return Promise.resolve().then(next)
  return record.answer.catch((error) => {
    if (error?.code !== 'LITE_HANDOFF') throw error
    // The tool may have been cancelled while the phone was idle; do not invoke
    // a waterfall that the host already withdrew.
    if (request?.signal?.aborted === true) return 'cancelled'
    return Promise.resolve().then(next)
  })
}

function createHeldApproval(c, request) {
  const sessionId = request?.agent?.session?.id
  const view = compactApproval(request)
  if (typeof sessionId !== 'string' || sessionId.length === 0 || view === undefined) return undefined
  const store = approvalStore(c)
  let calls = store.get(sessionId)
  if (calls === undefined) {
    calls = new Map()
    store.set(sessionId, calls)
  }
  if (calls.size >= MAX_APPROVAL_CALLS) return undefined

  const id = randomUUID()
  let accept
  let refuse
  const answer = new Promise((resolve, reject) => {
    accept = resolve
    refuse = reject
  })
  const record = {
    id,
    sessionId,
    view,
    toolName: view.toolName,
    done: false,
    timer: undefined,
    idle: undefined,
    answer,
    finish(error, value) {
      if (record.done) return
      record.done = true
      clearTimeout(record.timer)
      clearInterval(record.idle)
      request.signal?.removeEventListener?.('abort', record.cancel)
      const current = store.get(sessionId)
      if (current?.get(id) === record) {
        current.delete(id)
        if (current.size === 0) store.delete(sessionId)
      }
      bootstrapCache.at = 0
      if (error === undefined) accept(value)
      else refuse(error)
    },
    cancel() {
      record.finish(undefined, 'cancelled')
    },
  }
  record.timer = setTimeout(() => {
    record.finish(handoffError())
  }, APPROVAL_WAIT_MS)
  record.timer?.unref?.()
  record.idle = setInterval(() => {
    if (!isLiteActive(c, sessionId, APPROVAL_IDLE_MS)) record.finish(handoffError())
  }, 5_000)
  record.idle?.unref?.()
  calls.set(id, record)
  bootstrapCache.at = 0
  c.logger?.info?.(`dsh-lite: holding approval ${view.toolName} for ${sessionId}`)
  if (request.signal?.aborted === true) record.cancel()
  else request.signal?.addEventListener?.('abort', record.cancel, { once: true })
  return record
}

function approvalStore(c) {
  let store = pendingApprovalStores.get(c)
  if (store === undefined) {
    store = new Map()
    pendingApprovalStores.set(c, store)
  }
  return store
}

function pendingApprovalsFor(c, sessionId) {
  const calls = pendingApprovalStores.get(c)?.get(sessionId)
  if (calls === undefined) return []
  return [...calls.values()]
    .filter((record) => !record.done)
    .slice(0, MAX_APPROVAL_CALLS)
    .map((record) => ({ id: record.id, ...record.view }))
}

function rejectPendingApprovals(c, outcome) {
  const store = pendingApprovalStores.get(c)
  if (store === undefined) return
  pendingApprovalStores.delete(c)
  for (const calls of store.values()) {
    for (const record of calls.values()) record.finish(undefined, outcome)
  }
}

function compactApproval(value) {
  if (value === null || typeof value !== 'object') return undefined
  const toolName = typeof value.toolName === 'string' ? value.toolName.trim() : ''
  if (toolName.length === 0) return undefined
  const callId = stringField(value, 'callId')
  const reason = typeof value.reason === 'string' && value.reason.trim().length > 0
    ? truncateText(value.reason.trim(), MAX_APPROVAL_REASON_CHARS)
    : undefined
  const displayReason = compactDisplayReason(value.displayReason)
  return {
    toolName: truncateText(toolName, MAX_APPROVAL_TOOL_CHARS),
    ...callId === undefined ? {} : { callId: truncateText(callId, 200) },
    ...reason === undefined ? {} : { reason },
    ...displayReason === undefined ? {} : { displayReason },
  }
}

function compactDisplayReason(value) {
  if (value === null || typeof value !== 'object') return undefined
  const en = typeof value.en === 'string' && value.en.trim().length > 0
    ? truncateText(value.en.trim(), MAX_APPROVAL_DISPLAY_CHARS)
    : undefined
  const zh = typeof value.zh === 'string' && value.zh.trim().length > 0
    ? truncateText(value.zh.trim(), MAX_APPROVAL_DISPLAY_CHARS)
    : undefined
  if (en === undefined && zh === undefined) return undefined
  return { ...en === undefined ? {} : { en }, ...zh === undefined ? {} : { zh } }
}

function noProviderError() {
  return Object.assign(new Error('no answer surface can hold this question'), { code: 'NO_PROVIDER' })
}

function questionTimeoutError() {
  return Object.assign(
    new Error(`dsh-lite: no answer arrived within ${String(QUESTION_FALLBACK_WAIT_MS / 60_000)} minutes`),
    { code: 'LITE_QUESTION_TIMEOUT' },
  )
}

function handoffError() {
  return Object.assign(new Error('dsh-lite: handing the question back to the full page'), { code: 'LITE_HANDOFF' })
}

function abortError(signal) {
  const reason = signal?.reason
  return reason instanceof Error ? reason : new Error('dsh-lite: the question was cancelled')
}

function workspaceOf(c) {
  return c.get('workspaceController') ?? c.workspaceController
}

function archivedIds(c) {
  const registry = c.get('workspaceRegistry') ?? c.workspaceRegistry
  const value = registry?.archivedSessionIds
  return Array.isArray(value) ? value : []
}

function pinnedIds(c) {
  const registry = c.get('workspaceRegistry') ?? c.workspaceRegistry
  const value = registry?.pinnedSessionIds
  return Array.isArray(value) ? value : []
}

function readWorkspaces(c) {
  const registry = c.get('workspaceRegistry') ?? c.workspaceRegistry
  if (typeof registry?.list !== 'function') return { list: [], bySession: new Map() }
  try {
    const list = registry.list()
    const bySession = new Map()
    for (const workspace of list) {
      // The registry entity exposes `id`; the wire `WorkspaceView` shape uses
      // `workspaceId`. Accept both so a host may hand us either projection.
      const identity = workspace.id ?? workspace.workspaceId
      if (identity === undefined || identity === null) continue
      const value = {
        id: String(identity),
        title: typeof workspace.title === 'string' && workspace.title.length > 0
          ? workspace.title
          : String(workspace.path),
        path: String(workspace.path),
      }
      for (const sessionId of Array.isArray(workspace.sessionIds) ? workspace.sessionIds : []) {
        bySession.set(String(sessionId), value)
      }
    }
    return { list, bySession }
  } catch {
    return { list: [], bySession: new Map() }
  }
}

function compactWorkspace(workspace) {
  if (workspace === null || typeof workspace !== 'object') return undefined
  const identity = workspace.id ?? workspace.workspaceId
  if (identity === undefined || identity === null) return undefined
  const path = typeof workspace.path === 'string' ? workspace.path : ''
  return {
    id: String(identity),
    title: typeof workspace.title === 'string' && workspace.title.length > 0 ? workspace.title : path,
    path,
  }
}

function workspaceList(c) {
  return readWorkspaces(c).list.slice(0, 50).flatMap((workspace) => {
    const item = compactWorkspace(workspace)
    return item === undefined ? [] : [item]
  })
}

/**
 * Mirror the host workspace UI's `createInWorkspace` blank-session reuse:
 * if the target workspace (or cwd) already has an unarchived blank session
 * with a compatible preset, pass its `sessionId` to `sessionController.create`
 * instead of stacking duplicate empty sessions. Zero disk I/O.
 */
async function findReusableBlankSession(c, { workspaceId, cwd, agentPreset }, signal) {
  const { list, bySession } = readWorkspaces(c)
  let targetWorkspace = null
  if (workspaceId !== undefined) {
    targetWorkspace = list.find((ws) => String(ws.id ?? ws.workspaceId) === workspaceId) ?? null
    if (targetWorkspace === null) return undefined
  } else if (cwd === undefined && list.length === 1) {
    targetWorkspace = list[0]
  }
  const targetWorkspaceId = targetWorkspace === null ? undefined : String(targetWorkspace.id ?? targetWorkspace.workspaceId)
  const targetPath = targetWorkspace !== null ? String(targetWorkspace.path) : cwd
  if (targetWorkspaceId === undefined && targetPath === undefined) return undefined

  const records = await c.sessionQuery.listSessions(signal)
  const archived = new Set(archivedIds(c))
  const cache = c.get('sessionProjectionCache')
  const projections = c.get('sessionProjections')
  const agents = c.get('agents')
  let best = null
  for (const record of records) {
    const header = record.header
    if (header === undefined || header === null) continue
    if (header.origin === 'subagent') continue
    if (archived.has(header.id)) continue
    if (targetWorkspaceId !== undefined) {
      if (bySession.get(String(header.id))?.id !== targetWorkspaceId) continue
    }
    if (targetPath !== undefined && header.cwd !== targetPath) continue
    if (
      agentPreset !== undefined &&
      typeof header.agentPreset === 'string' &&
      header.agentPreset.length > 0 &&
      header.agentPreset !== agentPreset
    ) continue
    const agent = agents?.get(header.id)
    const hint = readProjectionHints(projections, cache, header, agent, LIST_HINT_KEYS)
    if (hint.sessionListMetadata?.blank !== true) continue
    const updatedAt = typeof hint.sessionListMetadata?.lastPromptAt === 'number'
      ? hint.sessionListMetadata.lastPromptAt
      : (Number.isFinite(header.createdAt) ? header.createdAt : 0)
    if (best === null || updatedAt > best.updatedAt) {
      best = { id: header.id, updatedAt }
    }
  }
  return best?.id
}

async function buildSessionList(c, signal) {
  return collectSessionRows(c, signal, false)
}

async function collectSessionRows(c, signal, archivedOnly, options = {}) {
  const records = await c.sessionQuery.listSessions(signal)
  const membership = readWorkspaces(c).bySession
  const cache = c.get('sessionProjectionCache')
  const projections = c.get('sessionProjections')
  const agents = c.get('agents')
  const archived = new Set(archivedIds(c))
  const pinned = new Set(archivedOnly ? [] : pinnedIds(c))
  const query = typeof options.query === 'string' ? options.query.trim().toLowerCase() : ''
  const rows = []
  for (const record of records) {
    const header = record.header
    if (header.origin === 'subagent') continue
    if (archived.has(header.id) !== archivedOnly) continue
    const agent = agents?.get(header.id)
    // Live sessions have in-memory projection cells; cold rows only have the
    // checkpoint cache. Neither path folds the log or reads events.
    const hint = readProjectionHints(projections, cache, header, agent, LIST_HINT_KEYS, LIVE_LIST_HINT_KEYS)
    const metadata = hint.sessionListMetadata
    // The active list hides auto-created blanks; an archived blank is still a
    // user action and must stay reachable through the archive tab.
    if (!archivedOnly && metadata?.blank === true && !record.live) continue
    const title = titleOf(header, hint)
    const cwd = header.cwd ?? null
    const workspace = membership.get(String(header.id))
    if (query.length > 0) {
      const haystack = `${title}\n${cwd ?? ''}\n${workspace?.title ?? ''}`.toLowerCase()
      if (!haystack.includes(query)) continue
    }
    const updatedAt = typeof metadata?.lastPromptAt === 'number' ? metadata.lastPromptAt : header.createdAt
    const createdAt = Number.isFinite(header.createdAt) ? header.createdAt : updatedAt
    const running = record.live && agent?.status === 'running'
    const attention = archivedOnly ? undefined : sessionAttention(c, header.id, agent, hint)
    rows.push({
      id: header.id,
      title,
      updatedAt,
      createdAt,
      live: record.live,
      running,
      ...metadata?.blank === true ? { blank: true } : {},
      ...attention === undefined ? {} : { attention },
      cwd,
      workspaceId: workspace?.id ?? null,
      ...workspace === undefined ? {} : { workspaceTitle: workspace.title },
      ...pinned.has(header.id) ? { pinned: true } : {},
      ...archivedOnly ? { archived: true } : {},
    })
  }
  rows.sort((left, right) => Number(right.pinned === true) - Number(left.pinned === true) || right.updatedAt - left.updatedAt)
  const total = rows.length
  const offset = Number.isSafeInteger(options.offset) && options.offset > 0 ? options.offset : 0
  return { rows: rows.slice(offset, offset + LIST_LIMIT), total, offset, limit: LIST_LIMIT }
}

function sessionAttention(c, sessionId, agent, hint) {
  if (pendingApprovalsFor(c, sessionId).length > 0) return 'approval'
  if (agent !== undefined && pendingQuestionsFor(c, sessionId).length > 0) return 'question'
  if (Array.isArray(hint.userQuestions?.active) && hint.userQuestions.active.length > 0) return 'question'
  if (hint.goal?.goal?.phase === 'blocked') return 'blocked'
  return undefined
}

async function buildSessionState(c, id, signal, after) {
  const observation = await c.sessionQuery.observeSession(id, { signal, projectionMode: 'none' })
  try {
    const header = observation.header
    const agent = c.get('agents')?.get(id)
    const live = observation.source === 'live' || agent !== undefined
    const running = agent?.status === 'running'
    const cursor = observation.cursor
    const cache = c.get('sessionProjectionCache')
    const projections = c.get('sessionProjections')
    const hint = readProjectionHints(projections, cache, header, agent, SESSION_HINT_KEYS)
    const selection = hint.modelSelection ?? null
    const catalog = await getCatalog(c)
    const model = normalizeSelection(selection) ?? catalog.default ?? null

    const liveSession = live && agent?.session !== undefined ? agent.session : null
    const activity = running ? compactActivity(activityEvents(liveSession, cursor, observation.events)) : null
    let messages
    let reset = false
    let includePaging = false
    let historyCursor = null
    let historyHasMore = false
    let gap = false
    if (after !== undefined && after === cursor) {
      // Nothing new since the previous poll: only the small state payload moves.
      messages = []
    } else {
      const incremental = after !== undefined && after < cursor
        ? liveSession !== null
          ? incrementalFromLive(liveSession, cursor, after)
          : incrementalFromArray(observation.events, after)
        : null
      if (incremental !== null) {
        messages = incremental
      } else {
        const fresh = cursor < 0
          ? { messages: [], historyCursor: null, hasMore: false, gap: false }
          : liveSession !== null
            ? segmentFromLive(liveSession, cursor)
            : segmentFromArray(observation.events)
        messages = fresh.messages
        historyCursor = fresh.historyCursor
        historyHasMore = fresh.hasMore
        gap = fresh.gap
        includePaging = true
        reset = after !== undefined
      }
    }

    const activeQuestions = Array.isArray(hint.userQuestions?.active) ? hint.userQuestions.active : []
    // A held blocking question does not exist in the projection: the host is
    // still inside the tool call. Expose it here so the Lite card can answer.
    const heldQuestions = live ? pendingQuestionsFor(c, id) : []
    const questions = mergeQuestions(compactQuestions(hint.userQuestions), heldQuestions)
    // Held approvals only exist while this Lite page is polling the session,
    // so they are answerable even if the observation itself looks cold.
    const heldApprovals = pendingApprovalsFor(c, id)
    const plan = compactPlan(hint.plan)
    return {
      id,
      title: titleOf(header, hint),
      cwd: header.cwd ?? null,
      live,
      archived: archivedIds(c).includes(id),
      pinned: pinnedIds(c).includes(id),
      running,
      ...activity === null ? {} : { activity },
      waiting: activeQuestions.length > 0 || heldQuestions.length > 0 || heldApprovals.length > 0,
      ...questions.length > 0 ? { questions } : {},
      ...heldApprovals.length > 0 ? { approval: heldApprovals } : {},
      model,
      plan,
      context: compactContext(hint.contextPressure),
      goal: compactGoal(hint.goal),
      messages,
      reset,
      ...includePaging ? { historyCursor, historyHasMore, gap } : {},
      queued: queueFromInbox(hint.inbox, running),
      cursor,
      updatedAt: typeof hint.sessionListMetadata?.lastPromptAt === 'number'
        ? hint.sessionListMetadata.lastPromptAt
        : header.createdAt,
    }
  } finally {
    observation[Symbol.dispose]?.()
  }
}

async function buildInsights(c, id, signal) {
  const observation = await c.sessionQuery.observeSession(id, { signal, projectionMode: 'none' })
  try {
    const agent = c.get('agents')?.get(id)
    const projections = c.get('sessionProjections')
    const cache = c.get('sessionProjectionCache')
    const hint = readProjectionHints(projections, cache, observation.header, agent, INSIGHT_HINT_KEYS)
    return {
      plan: compactPlan(hint.plan),
      context: compactContext(hint.contextPressure),
      usage: compactUsage(hint.tokenUsage),
      breakdown: compactBreakdown(hint.contextBreakdown),
    }
  } finally {
    observation[Symbol.dispose]?.()
  }
}

function readProjectionHints(projections, cache, header, agent, coldKeys, liveKeys = coldKeys) {
  if (agent !== undefined) {
    if (typeof projections?.getProjections === 'function') {
      return projections.getProjections(agent.session, liveKeys)?.values ?? {}
    }
    if (typeof projections?.cachedSnapshot === 'function') {
      return projections.cachedSnapshot(agent.session, liveKeys)?.values ?? {}
    }
    if (typeof projections?.snapshot === 'function') {
      return projections.snapshot(agent.session, liveKeys)?.values ?? {}
    }
    return {}
  }
  if (typeof projections?.getProjectionsFromCache === 'function') {
    const cached = projections.getProjectionsFromCache(header, coldKeys)
      ?? (coldKeys.includes('title')
        ? projections.getProjectionsFromCache(header, ['title'], { acceptLowerFormatVersion: true })
        : undefined)
    return cached?.values ?? {}
  }
  if (typeof cache?.cachedSnapshot === 'function') {
    return cache.cachedSnapshot(header, coldKeys)?.values ?? {}
  }
  return {}
}

async function buildActivityTrail(c, id, signal) {
  const observation = await c.sessionQuery.observeSession(id, { signal, projectionMode: 'none' })
  try {
    const agent = c.get('agents')?.get(id)
    const live = observation.source === 'live' || agent !== undefined
    const running = agent?.status === 'running'
    if (!running) return { running: false, startedAt: null, steps: [] }
    const liveSession = live && agent?.session !== undefined ? agent.session : null
    const trail = compactActivityTrail(activityEvents(liveSession, observation.cursor, observation.events))
    return { running: true, startedAt: trail.startedAt, steps: trail.steps }
  } finally {
    observation[Symbol.dispose]?.()
  }
}

function activityEvents(liveSession, cursor, events) {
  if (liveSession !== null && typeof liveSession.snapshotEvents === 'function' && cursor >= 0) {
    try {
      const end = cursor + 1
      const start = Math.max(0, end - ACTIVITY_SCAN_EVENTS)
      const slice = liveSession.snapshotEvents(start, end)
      if (Array.isArray(slice)) return slice
    } catch {
      // Fall through to the observation snapshot.
    }
  }
  return Array.isArray(events) ? events.slice(-ACTIVITY_SCAN_EVENTS) : []
}

/**
 * One compact line for the running turn. It deliberately reads only turn/tool
 * boundary events: no arguments beyond a display target, no results, no trace.
 */
function compactActivity(events) {
  if (!Array.isArray(events) || events.length === 0) return null
  const completed = new Set()
  const pending = []
  let turnStart = null
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = eventOf(events[index])
    if (event === null || typeof event !== 'object') continue
    if (event.type === 'turn/end') return null
    if (event.type === 'turn/start') {
      turnStart = event
      break
    }
    if (event.type === 'tool/result') {
      const callId = event.data?.message?.toolCallId
      if (typeof callId === 'string') completed.add(callId)
      continue
    }
    if (event.type === 'tool/call') {
      const callId = event.data?.callId
      if (typeof callId === 'string' && !completed.has(callId)) pending.push(event)
    }
  }
  if (pending.length > 0) {
    const latest = pending[0]
    const data = latest.data ?? {}
    const name = typeof data.name === 'string' && data.name.length > 0
      ? truncateText(data.name, MAX_ACTIVITY_NAME_CHARS)
      : 'tool'
    const target = toolTarget(data.arguments)
    return {
      kind: 'tool',
      name,
      ...target === undefined ? {} : { target },
      startedAt: typeof latest.time === 'number' && Number.isFinite(latest.time) ? latest.time : null,
      count: pending.length,
    }
  }
  if (turnStart !== null) {
    return {
      kind: 'thinking',
      startedAt: typeof turnStart.time === 'number' && Number.isFinite(turnStart.time) ? turnStart.time : null,
    }
  }
  return null
}

/**
 * Bounded step trail for the running turn, fetched only on demand when the
 * user expands the running bar. Carries only tool names, short targets, and
 * timing — never raw arguments or tool outputs.
 */
function compactActivityTrail(events) {
  if (!Array.isArray(events) || events.length === 0) return { startedAt: null, steps: [] }
  const finishedAt = new Map()
  const calls = []
  let startedAt = null
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = eventOf(events[index])
    if (event === null || typeof event !== 'object') continue
    if (event.type === 'turn/end') return { startedAt: null, steps: [] }
    if (event.type === 'turn/start') {
      startedAt = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : null
      break
    }
    if (event.type === 'tool/result') {
      const callId = event.data?.message?.toolCallId
      if (typeof callId === 'string') {
        const endTime = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : null
        finishedAt.set(callId, endTime)
      }
      continue
    }
    if (event.type === 'tool/call') {
      calls.push(event)
    }
  }
  calls.reverse()
  const steps = calls.slice(-MAX_ACTIVITY_TRAIL_STEPS).map((event) => {
    const data = event.data ?? {}
    const callId = typeof data.callId === 'string' ? data.callId : undefined
    const name = typeof data.name === 'string' && data.name.length > 0
      ? truncateText(data.name, MAX_ACTIVITY_NAME_CHARS)
      : 'tool'
    const target = toolTarget(data.arguments, MAX_ACTIVITY_TRAIL_TARGET_CHARS)
    const stepStart = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : null
    const done = callId !== undefined && finishedAt.has(callId)
    const endTime = done ? finishedAt.get(callId) : null
    const ms = done && stepStart !== null && endTime !== null && endTime >= stepStart
      ? Math.round(endTime - stepStart)
      : undefined
    return {
      name,
      ...target === undefined ? {} : { target },
      done,
      ...ms === undefined ? {} : { ms },
      ...stepStart === null ? {} : { startedAt: stepStart },
    }
  })
  return { startedAt, steps }
}

function toolTarget(argumentsText, max = MAX_ACTIVITY_TARGET_CHARS) {
  if (typeof argumentsText !== 'string' || argumentsText.length === 0 || argumentsText.length > 64_000) return undefined
  let value
  try {
    value = JSON.parse(argumentsText)
  } catch {
    return undefined
  }
  if (value === null || typeof value !== 'object') return undefined
  for (const key of ['command', 'path', 'file_path', 'pattern', 'url', 'query', 'prompt', 'name', 'description']) {
    const field = value[key]
    if (typeof field === 'string' && field.trim().length > 0) {
      return truncateText(field.trim().replace(/\s+/g, ' '), max)
    }
  }
  return undefined
}

async function buildHistory(c, id, beforeSeq, signal) {
  const observation = await c.sessionQuery.observeSession(id, { signal, projectionMode: 'none' })
  try {
    const agent = c.get('agents')?.get(id)
    const live = observation.source === 'live' || agent !== undefined
    if (live && agent?.session !== undefined) {
      return collectFromLive(agent.session, observation.cursor, beforeSeq)
    }
    return collectFromArray(observation.events, beforeSeq)
  } finally {
    observation[Symbol.dispose]?.()
  }
}

async function getCatalog(c, force = false) {
  if (!force && catalogCache.value !== undefined && Date.now() - catalogCache.at < catalogCache.ttl) return catalogCache.value
  try {
    const modelController = typeof c.get === 'function' ? c.get('modelController') : c.modelController
    const rawCatalog = typeof modelController?.catalog === 'function'
      ? await modelController.catalog()
      : await c.sessionController.modelCatalog()
    const value = compactCatalog(rawCatalog)
    catalogCache = { at: Date.now(), value, ttl: CATALOG_TTL_MS }
    return value
  } catch (error) {
    // A transient catalog failure must not poison the list for the whole TTL;
    // keep the empty fallback for a short backoff so polls do not hammer it.
    c.logger?.warn?.(`dsh-lite: model catalog failed: ${String(error)}`)
    const value = { default: null, groups: [] }
    catalogCache = { at: Date.now(), value, ttl: CATALOG_FAILURE_TTL_MS }
    return value
  }
}

function compactCatalog(catalog) {
  const groups = Array.isArray(catalog?.groups)
    ? catalog.groups.map((group) => ({
        id: group.id,
        name: group.name,
        models: Array.isArray(group.models)
          ? group.models.map((model) => ({
              id: model.id,
              name: model.name,
              ...model.reasoning === undefined
                ? {}
                : {
                    reasoning: {
                      efforts: model.reasoning.efforts.map((effort) => ({ id: effort.id, name: effort.name })),
                      ...model.reasoning.defaultEffort === undefined ? {} : { defaultEffort: model.reasoning.defaultEffort },
                    },
                  },
            }))
          : [],
      }))
    : []
  return {
    default: normalizeSelection(catalog?.default) ?? null,
    groups,
  }
}

function normalizeSelection(value) {
  if (value === null || typeof value !== 'object') return null
  const selection = value.next ?? value.pending ?? value.lastUsed ?? value
  if (selection === null || typeof selection !== 'object') return null
  if (typeof selection.provider !== 'string' || typeof selection.model !== 'string') return null
  return {
    provider: selection.provider,
    model: selection.model,
    ...typeof selection.reasoningEffort === 'string' ? { reasoningEffort: selection.reasoningEffort } : {},
  }
}

function titleOf(header, hint) {
  const title = typeof hint?.title === 'string' ? hint.title.trim() : ''
  if (title.length > 0) return title
  const cwd = header?.cwd
  if (typeof cwd === 'string' && cwd.length > 0) {
    const base = basename(cwd)
    if (base.length > 0) return base
  }
  const id = typeof header?.id === 'string' ? header.id : ''
  return id.length > 8 ? `…${id.slice(-8)}` : id
}

function textFromContent(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  let text = ''
  for (const block of content) {
    if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') text += block.text
  }
  return text
}

function imageCountFromContent(content) {
  if (!Array.isArray(content)) return 0
  let count = 0
  for (const block of content) {
    if (block !== null && typeof block === 'object' && block.type === 'image') count += 1
  }
  return count
}

function userTextFromContent(content) {
  const text = textFromContent(content).trim()
  if (text.length > 0) return text
  const images = imageCountFromContent(content)
  if (images === 1) return '[图片]'
  if (images > 1) return `[${images} 张图片]`
  return ''
}

function eventOf(entry) {
  if (entry === null || typeof entry !== 'object') return null
  if (entry.type === 'event' && entry.event !== null && typeof entry.event === 'object') return entry.event
  return entry
}

function messageContent(event) {
  return event?.data?.message?.content ?? event?.data?.content
}

function messageText(event) {
  return textFromContent(messageContent(event))
}

function isHumanPrompt(event) {
  return event?.type === 'user/message' && event.data?.source?.kind === 'user' && userTextFromContent(messageContent(event)).length > 0
}

/** One rendered conversation item, including command results and failures. */
function visibleMessageAt(event) {
  if (event === null || typeof event !== 'object') return null
  const base = {
    time: typeof event.time === 'number' ? event.time : null,
    seq: typeof event.seq === 'number' ? event.seq : null,
  }
  if (event.type === 'user/message') {
    if (event.data?.source?.kind !== 'user') return null
    const text = userTextFromContent(messageContent(event))
    return text.length === 0 ? null : { role: 'user', text: clipText(text), ...base }
  }
  if (event.type === 'assistant/message') {
    const text = messageText(event).trim()
    return text.length === 0 ? null : { role: 'assistant', text: clipText(text), ...base }
  }
  if (event.type === 'command/run') {
    const name = typeof event.data?.name === 'string' ? event.data.name : ''
    if (name.length === 0) return null
    const args = typeof event.data?.args === 'string' ? event.data.args.trim() : ''
    return { role: 'command', text: `/${name}${args.length > 0 ? ` ${args}` : ''}`, ...base }
  }
  if (event.type === 'command/done') {
    const failed = event.data?.kind === 'error'
    const text = typeof event.data?.text === 'string' ? event.data.text.trim() : ''
    return {
      role: failed ? 'error' : 'system',
      text: clipText(text.length > 0 ? text : failed ? '指令执行失败' : '指令已完成'),
      ...base,
    }
  }
  if (event.type === 'turn/end' && event.data?.reason?.kind === 'error') {
    const failure = event.data.reason.error ?? {}
    const message = typeof failure.message === 'string' ? failure.message : '模型调用失败'
    const code = typeof failure.code === 'string' && failure.code !== 'UNKNOWN' ? ` (${failure.code})` : ''
    return { role: 'error', text: clipText(`模型调用失败${code}：${message}`), ...base }
  }
  if (event.type === 'compaction/end' && typeof event.data?.error === 'string' && event.data.error.trim().length > 0) {
    return { role: 'error', text: clipText(`上下文压缩失败：${event.data.error.trim()}`), ...base }
  }
  return null
}

function assembleSegment(recent, human) {
  let messages = recent
  let gap = false
  if (human !== null && !recent.includes(human)) {
    messages = [human, ...recent]
    gap = true
  }
  const oldest = recent.find((message) => typeof message.seq === 'number')
  const historyCursor = oldest?.seq ?? human?.seq ?? null
  return {
    messages,
    historyCursor,
    hasMore: typeof historyCursor === 'number' && historyCursor > 0,
    gap,
  }
}

/**
 * The opening segment: the newest visible messages and the last human prompt.
 * The history cursor points at the oldest of the newest window, not at the
 * human prompt, so paging back fills any gap instead of skipping it.
 */
function segmentFromArray(events) {
  if (!Array.isArray(events)) return { messages: [], historyCursor: null, hasMore: false, gap: false }
  let human = null
  let humanEvent = null
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = eventOf(events[index])
    if (isHumanPrompt(event)) {
      humanEvent = event
      human = visibleMessageAt(event)
      break
    }
  }
  const recent = []
  const floor = human === null ? null : human.seq
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = eventOf(events[index])
    if (event === null) continue
    if (floor !== null && typeof event.seq === 'number' && event.seq < floor) break
    // Reuse the already-rendered human item so the segment does not duplicate it.
    const message = event === humanEvent && human !== null ? human : visibleMessageAt(event)
    if (message === null) continue
    if (recent.length >= SEGMENT_LIMIT) break
    recent.push(message)
  }
  recent.reverse()
  return assembleSegment(recent, human)
}

/** Live variant of {@link segmentFromArray}, reading bounded slices of the log. */
function segmentFromLive(session, cursor) {
  const recent = []
  let human = null
  let end = cursor + 1
  while (end > 0 && human === null) {
    const start = Math.max(0, end - HISTORY_CHUNK)
    const slice = session.snapshotEvents(start, end)
    for (let index = slice.length - 1; index >= 0; index -= 1) {
      const event = eventOf(slice[index])
      if (isHumanPrompt(event)) {
        human = visibleMessageAt(event)
        if (human !== null && recent.length < SEGMENT_LIMIT) recent.push(human)
        break
      }
      const message = visibleMessageAt(event)
      if (message === null) continue
      if (recent.length < SEGMENT_LIMIT) recent.push(message)
    }
    end = start
  }
  recent.reverse()
  return assembleSegment(recent, human)
}

function collectFromArray(events, beforeSeq) {
  const messages = []
  let hasMore = false
  const upper = typeof beforeSeq === 'number' ? beforeSeq : Infinity
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const message = visibleMessageAt(eventOf(events[index]))
    if (message === null) continue
    if (typeof message.seq === 'number' && message.seq >= upper) continue
    if (messages.length === HISTORY_LIMIT) {
      hasMore = true
      break
    }
    messages.push(message)
  }
  messages.reverse()
  return {
    messages,
    nextBeforeSeq: messages.length > 0 ? messages[0].seq : null,
    hasMore: hasMore && messages.length > 0,
  }
}

function collectFromLive(session, cursor, beforeSeq) {
  const upper = typeof beforeSeq === 'number' ? beforeSeq : cursor + 1
  let end = Math.min(cursor + 1, upper)
  const messages = []
  let hasMore = false
  while (end > 0 && !hasMore) {
    const start = Math.max(0, end - HISTORY_CHUNK)
    const slice = session.snapshotEvents(start, end)
    for (let index = slice.length - 1; index >= 0; index -= 1) {
      const message = visibleMessageAt(eventOf(slice[index]))
      if (message === null) continue
      if (typeof message.seq === 'number' && message.seq >= upper) continue
      if (messages.length === HISTORY_LIMIT) {
        hasMore = true
        break
      }
      messages.push(message)
    }
    end = start
  }
  messages.reverse()
  return {
    messages,
    nextBeforeSeq: messages.length > 0 ? messages[0].seq : null,
    hasMore: hasMore && messages.length > 0,
  }
}

/**
 * Messages newer than the client's cursor. Returns null when the backlog is too
 * large to stream safely; the caller then falls back to a fresh segment.
 */
function collectIncremental(count, read, after) {
  const messages = []
  let chars = 0
  let end = count
  while (end > 0) {
    const start = Math.max(0, end - HISTORY_CHUNK)
    const slice = read(start, end)
    for (let index = slice.length - 1; index >= 0; index -= 1) {
      const event = eventOf(slice[index])
      if (event === null) continue
      if (typeof event.seq === 'number' && event.seq <= after) {
        messages.reverse()
        return messages
      }
      const message = visibleMessageAt(event)
      if (message === null) continue
      if (messages.length >= INCREMENTAL_LIMIT || chars + message.text.length > INCREMENTAL_CHARS) return null
      chars += message.text.length
      messages.push(message)
    }
    end = start
  }
  messages.reverse()
  return messages
}

function incrementalFromArray(events, after) {
  if (!Array.isArray(events)) return []
  return collectIncremental(events.length, (start, end) => events.slice(start, end), after)
}

function incrementalFromLive(session, cursor, after) {
  return collectIncremental(cursor + 1, (start, end) => session.snapshotEvents(start, end), after)
}

function queueFromInbox(inbox, running) {
  const rows = []
  if (inbox === null || typeof inbox !== 'object') return rows
  for (const target of ['next-step', 'next-turn']) {
    const list = Array.isArray(inbox[target]) ? inbox[target] : []
    for (const item of list) {
      if (item === null || typeof item !== 'object') continue
      if (item.source?.kind !== 'user') continue
      if (typeof item.id !== 'string' || item.id.length === 0) continue
      const text = userTextFromContent(item.content)
      if (text.length === 0) continue
      rows.push({
        id: item.id,
        text: clipText(text, MAX_QUEUE_TEXT),
        target,
        steerable: target === 'next-turn' && running === true,
        editable: !Array.isArray(item.content) || item.content.every((block) => block?.type === 'text'),
      })
    }
  }
  return rows
}

/**
 * Read the preset roster for the "new session" picker. The registry is
 * optional, so a profile without presets simply reports an empty roster.
 */
async function getPresets(c) {
  const registry = c.get('agentPresets')
  if (registry === undefined) return []
  try {
    const value = typeof registry.remoteExportList === 'function'
      ? await registry.remoteExportList()
      : { presets: await registry.list() }
    return (Array.isArray(value?.presets) ? value.presets : []).map((preset) => ({
      id: preset.id,
      name: typeof preset.name === 'string' && preset.name.length > 0 ? preset.name : preset.id,
      ...typeof preset.description === 'string' && preset.description.length > 0 ? { description: preset.description } : {},
      ...preset.isDefault === true ? { isDefault: true } : {},
      ...typeof preset.broken === 'string' && preset.broken.length > 0 ? { broken: preset.broken } : {},
    }))
  } catch (error) {
    c.logger?.warn?.(`dsh-lite: preset roster failed: ${String(error)}`)
    return []
  }
}

/** Prompt-side context occupancy for the header meter. */
function compactContext(pressure) {
  if (pressure === null || typeof pressure !== 'object') return null
  const used = typeof pressure.projectedTokens === 'number'
    ? pressure.projectedTokens
    : typeof pressure.pressureTokens === 'number'
      ? pressure.pressureTokens
      : undefined
  const window = typeof pressure.contextWindow === 'number' && pressure.contextWindow > 0
    ? pressure.contextWindow
    : undefined
  if (used === undefined || window === undefined) return null
  const tokens = Math.max(0, Math.round(used))
  return {
    used: tokens,
    window: Math.round(window),
    percent: Math.min(100, Math.round((tokens / window) * 100)),
  }
}

/** Plan-mode badge state; absence when plan mode is composed but inactive. */
function compactPlan(value) {
  if (value === null || typeof value !== 'object') return null
  const active = value.active === true
  const pending = value.pending === true
    || (value.wanted !== undefined && value.wanted !== null)
    || (value.running !== undefined && value.running !== null)
  if (!active && !pending) return null
  return { active, pending }
}

function tokenCount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : 0
}

/** Durable provider usage totals for the on-demand insights dialog. */
function compactUsage(value) {
  if (value === null || typeof value !== 'object') return null
  const totals = value.totals !== null && typeof value.totals === 'object' ? value.totals : value
  const fields = ['uncachedInputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens']
  if (!fields.some((field) => typeof totals[field] === 'number')) return null
  return {
    input: tokenCount(totals.uncachedInputTokens),
    output: tokenCount(totals.outputTokens),
    cacheRead: tokenCount(totals.cacheReadTokens),
    cacheWrite: tokenCount(totals.cacheWriteTokens),
  }
}

/** Heuristic composition of the next prompt: system, tool schemas, messages. */
function compactBreakdown(value) {
  if (value === null || typeof value !== 'object') return null
  const source = value.breakdown !== null && typeof value.breakdown === 'object' ? value.breakdown : value
  const fields = ['systemTokens', 'toolsTokens', 'messageTokens']
  if (!fields.some((field) => typeof source[field] === 'number')) return null
  return {
    system: tokenCount(source.systemTokens),
    tools: tokenCount(source.toolsTokens),
    messages: tokenCount(source.messageTokens),
  }
}

function compactGoal(value) {
  const goal = value?.goal
  if (goal === null || typeof goal !== 'object' || typeof goal.objective !== 'string') return null
  const objective = goal.objective.trim()
  if (objective.length === 0) return null
  const blocked = goal.blockedReason
  const blockedReason = typeof blocked === 'string'
    ? blocked
    : blocked !== null && typeof blocked === 'object' && typeof blocked.message === 'string'
      ? blocked.message
      : undefined
  return {
    id: typeof goal.id === 'string' ? goal.id : null,
    objective: clipText(objective, MAX_GOAL_CHARS),
    phase: typeof goal.phase === 'string' ? goal.phase : null,
    roundsStarted: typeof value.roundsStarted === 'number' ? value.roundsStarted : null,
    maxGoalRounds: typeof goal.maxGoalRounds === 'number' ? goal.maxGoalRounds : null,
    ...blockedReason === undefined || blockedReason.trim().length === 0 ? {} : { blockedReason: clipText(blockedReason.trim(), 500) },
  }
}

function compactQuestions(value) {
  const active = Array.isArray(value?.active) ? value.active : []
  const calls = []
  for (const call of active) {
    if (call === null || typeof call !== 'object') continue
    const callId = typeof call.callId === 'string' ? call.callId : ''
    if (callId.length === 0) continue
    // The answer batch must name every question exactly once; a call larger
    // than the batch cap is left to the full page instead of showing a card
    // that can never submit.
    if (Array.isArray(call.questions) && call.questions.length > MAX_ANSWERS) continue
    const rows = compactQuestionRows(call.questions)
    if (rows.length === 0) continue
    calls.push({ callId, state: call.state === 'continued' ? 'continued' : 'open', questions: rows })
    if (calls.length >= MAX_QUESTION_CALLS) break
  }
  return calls
}

function compactQuestionRows(questions) {
  const rows = []
  for (const question of Array.isArray(questions) ? questions : []) {
    if (question === null || typeof question !== 'object') continue
    const id = typeof question.id === 'string' ? question.id : ''
    const text = typeof question.question === 'string' ? question.question.trim() : ''
    if (id.length === 0 || text.length === 0) continue
    const options = []
    for (const option of Array.isArray(question.options) ? question.options : []) {
      if (option === null || typeof option !== 'object') continue
      const label = typeof option.label === 'string' ? option.label.trim() : ''
      if (label.length === 0) continue
      options.push({
        label: clipText(label, 120),
        ...typeof option.description === 'string' && option.description.trim().length > 0
          ? { description: clipText(option.description.trim(), 240) }
          : {},
      })
      if (options.length >= MAX_QUESTION_OPTIONS) break
    }
    rows.push({
      id,
      question: clipText(text, MAX_QUESTION_TEXT_CHARS),
      ...typeof question.header === 'string' && question.header.trim().length > 0
        ? { header: clipText(question.header.trim(), 80) }
        : {},
      ...typeof question.detail === 'string' && question.detail.trim().length > 0
        ? { detail: clipText(question.detail.trim(), MAX_QUESTION_DETAIL_CHARS) }
        : {},
      ...options.length > 0 ? { options } : {},
      ...question.multiSelect === true ? { multiSelect: true } : {},
    })
    if (rows.length >= MAX_ANSWERS) break
  }
  return rows
}

/** Held calls come first: they are the ones the agent is blocked on. */
function mergeQuestions(base, held) {
  if (held.length === 0) return base
  const seen = new Set(held.map((call) => call.callId))
  return [...held, ...base.filter((call) => !seen.has(call.callId))].slice(0, MAX_QUESTION_CALLS)
}

function clipText(text, max = MAX_MESSAGE_CHARS) {
  if (text.length <= max) return text
  return `${text.slice(0, max)}\n\n…（已截断，完整内容请在完整页面查看）`
}

function truncateText(text, max) {
  return text.length <= max ? text : `${text.slice(0, max)}…`
}

function stringField(value, key) {
  if (value === null || typeof value !== 'object') return undefined
  const field = value[key]
  return typeof field === 'string' && field.length > 0 ? field : undefined
}

async function readJson(request) {
  try {
    const value = await request.json()
    return value !== null && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function errorResponse(c, operation, error) {
  const code = error !== null && typeof error === 'object' && typeof error.code === 'string'
    ? error.code
    : 'lite/internal'
  const message = error instanceof Error
    ? error.message
    : error !== null && typeof error === 'object' && typeof error.message === 'string'
      ? error.message
      : String(error)
  c.logger?.warn?.(`dsh-lite: ${operation} failed (${code}): ${message}`)
  return jsonResponse({ ok: false, error: { code, message } })
}

export {
  clipText,
  collectFromArray,
  collectFromLive,
  compactActivity,
  compactActivityTrail,
  compactApproval,
  compactBreakdown,
  compactCatalog,
  compactContext,
  compactGoal,
  compactPlan,
  compactQuestions,
  compactUsage,
  isHumanPrompt,
  normalizeSelection,
  queueFromInbox,
  segmentFromArray,
  segmentFromLive,
  textFromContent,
  titleOf,
  visibleMessageAt,
}
