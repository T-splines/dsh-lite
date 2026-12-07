import {
  applyStaticTranslations,
  currentLanguage,
  goalPhaseLabel,
  initLanguage,
  languageToggleLabel,
  languageToggleText,
  setLanguage,
  t,
} from './i18n.js?v=37'
import {
  COLOR_MODES,
  THEME_CHANGE_EVENT,
  THEME_FAMILIES,
  getTheme,
  initTheme,
  setColorMode,
  setThemeFamily,
  toggleColorMode,
} from './theme.js?v=37'
import { buildAnswerBatch, hasOptions, isAnswered } from './question-answers.js?v=37'

const API = {
  bootstrap: '/api/lite/bootstrap',
  session: '/api/lite/session',
  activity: '/api/lite/activity',
  insights: '/api/lite/insights',
  history: '/api/lite/history',
  queue: '/api/lite/queue',
  commands: '/api/lite/commands',
  command: '/api/lite/command',
  prompt: '/api/lite/prompt',
  model: '/api/lite/model',
  cancel: '/api/lite/cancel',
  new: '/api/lite/new',
  fork: '/api/lite/fork',
  permissions: '/api/lite/permissions',
  rename: '/api/lite/rename',
  archive: '/api/lite/archive',
  unarchive: '/api/lite/unarchive',
  pin: '/api/lite/pin',
  archived: '/api/lite/archived',
  sessions: '/api/lite/sessions',
  answer: '/api/lite/answer',
  approval: '/api/lite/approval',
  workspace: '/api/lite/workspace',
}

const STORAGE = {
  session: 'dsh-lite:session',
  bootstrap: 'dsh-lite:bootstrap',
  preset: 'dsh-lite:preset',
  drafts: 'dsh-lite:drafts',
  notify: 'dsh-lite:notify',
  listView: 'dsh-lite:list-view',
  listSort: 'dsh-lite:list-sort',
  listArchived: 'dsh-lite:list-archived',
  listCollapsed: 'dsh-lite:list-collapsed',
}

const GROUP_WATERLINE = 5
const MAX_DRAFT_CHARS = 16_000
const MAX_PENDING_IMAGES = 4
const MAX_IMAGE_LONG_EDGE = 1600
const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const MAX_IMAGE_SOURCE_BYTES = 20 * 1024 * 1024
const HIDDEN_POLL_MS = 30_000

const state = {
  bootstrap: null,
  sessionId: null,
  session: null,
  timer: null,
  pollToken: 0,
  sending: false,
  creatingSession: false,
  authError: false,
  bannerTimer: null,
  installPrompt: null,
  modelSignature: '',
  messageSignature: '',
  history: [],
  historyCursor: null,
  historyHasMore: true,
  historyLoading: false,
  historyInitialized: false,
  sessionCursor: null,
  loadingSession: 0,
  queueEditingId: null,
  queueDraft: '',
  queueSignature: '',
  queueExpanded: false,
  titlePopoverOpen: false,
  activityTrailOpen: false,
  activityTrailSteps: [],
  activityTrailLoading: false,
  activityTrailToken: 0,
  activityTrailSignature: '',
  commands: null,
  commandsSessionId: null,
  commandsAt: 0,
  commandMenuToken: 0,
  sessionFilter: '',
  goalEditing: false,
  modelRefreshing: false,
  effortSignature: '',
  archivedFilter: 'hide',
  listView: 'grouped',
  listSort: 'recent',
  collapsedGroups: new Set(),
  groupWatermarks: new Map(),
  viewMenuOpen: false,
  archived: [],
  archivedLoading: false,
  archivedLoadedAt: 0,
  archivedTotal: 0,
  archivedHasMore: false,
  archivedToken: 0,
  activeExtra: [],
  activeTotal: 0,
  activeHasMore: false,
  activeLoadingMore: false,
  activeToken: 0,
  searchRows: [],
  searchTotal: 0,
  searchHasMore: false,
  searchLoading: false,
  searchQuery: '',
  searchScope: '',
  searchOffsets: { active: 0, archived: 0 },
  searchToken: 0,
  searchTimer: null,
  pagedSearch: false,
  drafts: {},
  draftTimer: null,
  questionSignature: '',
  questionSubmitting: false,
  answeredCalls: new Set(),
  approvalSignature: '',
  approvalSubmitting: false,
  pendingImages: [],
  imageBusy: false,
  notifyEnabled: false,
  unread: false,
  linkedSessionId: null,
  appearanceOpen: false,
  dialogResolve: null,
  dialogLastFocus: null,
}

class ApiError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

const el = {
  title: document.getElementById('sessionTitle'),
  subtitle: document.getElementById('sessionSubtitle'),
  titleTrigger: document.getElementById('titleTrigger'),
  titlePopover: document.getElementById('titlePopover'),
  titlePopoverTitle: document.getElementById('titlePopoverTitle'),
  titlePopoverPath: document.getElementById('titlePopoverPath'),
  titlePopoverMeta: document.getElementById('titlePopoverMeta'),
  messages: document.getElementById('messages'),
  empty: document.getElementById('emptyState'),
  emptyText: document.getElementById('emptyText'),
  runningBar: document.getElementById('runningBar'),
  runningToggle: document.getElementById('runningToggle'),
  runningText: document.getElementById('runningText'),
  activityTrail: document.getElementById('activityTrail'),
  waitingBar: document.getElementById('waitingBar'),
  stop: document.getElementById('stopButton'),
  prompt: document.getElementById('promptInput'),
  send: document.getElementById('sendButton'),
  imageButton: document.getElementById('imageButton'),
  imageInput: document.getElementById('imageInput'),
  imageTray: document.getElementById('imageTray'),
  banner: document.getElementById('banner'),
  contextMeter: document.getElementById('contextMeter'),
  planChip: document.getElementById('planChip'),
  modelSelect: document.getElementById('modelSelect'),
  effortSelect: document.getElementById('effortSelect'),
  modelRefresh: document.getElementById('modelRefresh'),
  modelStatus: document.getElementById('modelStatus'),
  sessionsButton: document.getElementById('sessionsButton'),
  refreshButton: document.getElementById('refreshButton'),
  sheet: document.getElementById('sessionSheet'),
  sessionList: document.getElementById('sessionList'),
  sheetSubtitle: document.getElementById('sheetSubtitle'),
  newSessionButton: document.getElementById('newSessionButton'),
  newOptionsToggle: document.getElementById('newOptionsToggle'),
  newSessionOptions: document.getElementById('newSessionOptions'),
  themeToggle: document.getElementById('themeToggle'),
  appearanceButton: document.getElementById('appearanceButton'),
  appearancePanel: document.getElementById('appearancePanel'),
  appearanceClose: document.getElementById('appearanceClose'),
  themeFamilyOptions: document.getElementById('themeFamilyOptions'),
  themeModeOptions: document.getElementById('themeModeOptions'),
  langToggle: document.getElementById('langToggle'),
  fullPageButton: document.getElementById('fullPageButton'),
  fullPageHeaderButton: document.getElementById('fullPageHeaderButton'),
  notifyToggle: document.getElementById('notifyToggle'),
  notifyLabel: document.getElementById('notifyLabel'),
  listToolbar: document.getElementById('listToolbar'),
  viewMenuButton: document.getElementById('viewMenuButton'),
  viewSummary: document.getElementById('viewSummary'),
  viewMenu: document.getElementById('viewMenu'),
  viewArchivedCount: document.getElementById('viewArchivedCount'),
  goalBar: document.getElementById('goalBar'),
  goalToggle: document.getElementById('goalToggle'),
  goalSummary: document.getElementById('goalSummary'),
  goalPhase: document.getElementById('goalPhase'),
  goalPause: document.getElementById('goalPause'),
  goalEdit: document.getElementById('goalEdit'),
  goalDelete: document.getElementById('goalDelete'),
  goalEditor: document.getElementById('goalEditor'),
  goalInput: document.getElementById('goalInput'),
  goalSave: document.getElementById('goalSave'),
  goalCancel: document.getElementById('goalCancel'),
  historyBar: document.getElementById('historyBar'),
  loadEarlier: document.getElementById('loadEarlier'),
  queueBar: document.getElementById('queueBar'),
  presetBar: document.getElementById('presetBar'),
  presetSelect: document.getElementById('presetSelect'),
  workspaceBar: document.getElementById('workspaceBar'),
  workspaceSelect: document.getElementById('workspaceSelect'),
  sessionSearchBar: document.getElementById('sessionSearchBar'),
  sessionSearch: document.getElementById('sessionSearch'),
  scrollWrap: document.getElementById('scrollBottomWrap'),
  scrollBottom: document.getElementById('scrollBottom'),
  commandMenu: document.getElementById('commandMenu'),
  commandMenuList: document.getElementById('commandMenuList'),
  questionCard: document.getElementById('questionCard'),
  approvalCard: document.getElementById('approvalCard'),
  listMore: document.getElementById('listMore'),
  loadMoreButton: document.getElementById('loadMoreButton'),
  listMoreHint: document.getElementById('listMoreHint'),
  dialog: document.getElementById('dialog'),
  dialogTitle: document.getElementById('dialogTitle'),
  dialogMessage: document.getElementById('dialogMessage'),
  dialogInput: document.getElementById('dialogInput'),
  dialogActions: document.getElementById('dialogActions'),
}

function api(path, options = {}) {
  return fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
  }).then(async (response) => {
    let data = null
    try {
      data = await response.json()
    } catch {
      // Non-JSON responses are transport/auth failures below.
    }
    if (response.status === 401 || response.status === 403) {
      throw new ApiError('auth', data?.error?.message || t('未登录或 cookie 已过期'))
    }
    if (!response.ok) {
      throw new ApiError(data?.error?.code || `http-${response.status}`, data?.error?.message || `HTTP ${response.status}`)
    }
    if (data === null || data.ok !== true) {
      throw new ApiError(data?.error?.code || 'lite/error', data?.error?.message || t('请求失败'))
    }
    return data
  })
}

function post(path, body) {
  return api(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function showBanner(message, persistent = false, tone = 'error') {
  el.banner.textContent = message
  el.banner.dataset.tone = tone
  el.banner.hidden = false
  if (state.bannerTimer !== null) clearTimeout(state.bannerTimer)
  state.bannerTimer = null
  if (!persistent) {
    state.bannerTimer = setTimeout(() => {
      el.banner.hidden = true
      state.bannerTimer = null
    }, 6000)
  }
}

function clearBanner() {
  el.banner.hidden = true
  el.banner.textContent = ''
  if (state.bannerTimer !== null) {
    clearTimeout(state.bannerTimer)
    state.bannerTimer = null
  }
}

function isAuthError(error) {
  return error instanceof ApiError && error.code === 'auth'
}

function handleError(error) {
  if (isAuthError(error)) {
    state.authError = true
    showBanner(t('未登录或 cookie 已过期：先在手机浏览器打开一次 DSH 完整页面（启动时打印的带 token 链接），再回来刷新。'), true)
    return
  }
  showBanner(error instanceof Error ? error.message : String(error))
}

function authRecovered() {
  if (!state.authError) return
  state.authError = false
  clearBanner()
}

function savedSessionId() {
  try {
    return localStorage.getItem(STORAGE.session)
  } catch {
    return null
  }
}

function saveSessionId(id) {
  try {
    localStorage.setItem(STORAGE.session, id)
  } catch {
    // Private mode/localStorage refusal is non-fatal.
  }
}

function linkedSessionId() {
  try {
    const value = new URL(location.href).searchParams.get('session')
    return typeof value === 'string' && value.length > 0 ? value : null
  } catch {
    return null
  }
}

/**
 * Hand over to the full page on the same origin. The full page has no routes;
 * it restores its selected session from the `dsh.sessions.current` snapshot
 * store, so write the current session there first (best effort — a storage
 * failure just opens the full page on whatever it had last).
 */
function openFullPage() {
  const sessionId = state.sessionId
  if (typeof sessionId === 'string' && sessionId.length > 0) {
    try {
      localStorage.setItem('dsh.sessions.current', JSON.stringify({ sessionId }))
    } catch {
      // Private mode or quota: the full page still opens, on its last session.
    }
  }
  location.assign('/')
}

function completionNotifyPreference() {
  try {
    return localStorage.getItem(STORAGE.notify) === '1'
  } catch {
    return false
  }
}

function savedPresetId() {
  try {
    return localStorage.getItem(STORAGE.preset)
  } catch {
    return null
  }
}

function savePresetId(id) {
  try {
    localStorage.setItem(STORAGE.preset, id)
  } catch {
    // Non-fatal.
  }
}

function readListView() {
  try {
    return localStorage.getItem(STORAGE.listView) === 'flat' ? 'flat' : 'grouped'
  } catch {
    return 'grouped'
  }
}

function saveListView(view) {
  try {
    localStorage.setItem(STORAGE.listView, view)
  } catch {
    // Non-fatal.
  }
}

function readListSort() {
  try {
    const value = localStorage.getItem(STORAGE.listSort)
    return value === 'title' || value === 'created' ? value : 'recent'
  } catch {
    return 'recent'
  }
}

function saveListSort(sort) {
  try {
    localStorage.setItem(STORAGE.listSort, sort)
  } catch {
    // Non-fatal.
  }
}

function readArchivedFilter() {
  try {
    const value = localStorage.getItem(STORAGE.listArchived)
    return value === 'show' || value === 'only' ? value : 'hide'
  } catch {
    return 'hide'
  }
}

function saveArchivedFilter(filter) {
  try {
    localStorage.setItem(STORAGE.listArchived, filter)
  } catch {
    // Non-fatal.
  }
}

function readCollapsedGroups() {
  try {
    const raw = localStorage.getItem(STORAGE.listCollapsed)
    const value = raw === null ? null : JSON.parse(raw)
    if (!Array.isArray(value)) return new Set()
    return new Set(value.filter((key) => typeof key === 'string').slice(0, 100))
  } catch {
    return new Set()
  }
}

function saveCollapsedGroups() {
  try {
    localStorage.setItem(STORAGE.listCollapsed, JSON.stringify([...state.collapsedGroups]))
  } catch {
    // Non-fatal.
  }
}

function readDrafts() {
  try {
    const raw = localStorage.getItem(STORAGE.drafts)
    const value = raw === null ? null : JSON.parse(raw)
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return {}
    const drafts = {}
    for (const [key, text] of Object.entries(value)) {
      if (typeof text === 'string' && text.length > 0) drafts[key] = text.slice(0, MAX_DRAFT_CHARS)
    }
    return drafts
  } catch {
    return {}
  }
}

function writeDrafts() {
  try {
    const keys = Object.keys(state.drafts)
    if (keys.length > 20) {
      for (const key of keys.slice(0, keys.length - 20)) delete state.drafts[key]
    }
    localStorage.setItem(STORAGE.drafts, JSON.stringify(state.drafts))
  } catch {
    // Non-fatal.
  }
}

function scheduleDraftWrite() {
  if (state.draftTimer !== null) return
  state.draftTimer = setTimeout(() => {
    state.draftTimer = null
    writeDrafts()
  }, 400)
}

function saveCurrentDraft() {
  const key = state.sessionId ?? '__new__'
  const text = el.prompt.value
  if (text.length === 0) delete state.drafts[key]
  else state.drafts[key] = text.slice(0, MAX_DRAFT_CHARS)
  scheduleDraftWrite()
}

function restoreDraft() {
  const key = state.sessionId ?? '__new__'
  el.prompt.value = state.drafts[key] ?? ''
  resizePrompt()
}

function clearDraft(sessionId) {
  const key = sessionId ?? '__new__'
  if (state.drafts[key] === undefined) return
  delete state.drafts[key]
  writeDrafts()
}

function clearPendingImages() {
  state.pendingImages = []
  renderImageTray()
}

function renderImageTray() {
  el.imageTray.replaceChildren()
  if (state.pendingImages.length === 0) {
    el.imageTray.hidden = true
    return
  }
  el.imageTray.hidden = false
  for (const image of state.pendingImages) {
    const chip = document.createElement('div')
    chip.className = 'image-chip'
    chip.title = image.name
    const preview = document.createElement('img')
    preview.src = `data:${image.mediaType};base64,${image.data}`
    preview.alt = image.name
    preview.loading = 'lazy'
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'image-chip-remove'
    remove.textContent = '×'
    remove.setAttribute('aria-label', t('移除图片 {name}', { name: image.name }))
    remove.addEventListener('click', () => {
      state.pendingImages = state.pendingImages.filter((candidate) => candidate.id !== image.id)
      renderImageTray()
    })
    chip.append(preview, remove)
    el.imageTray.append(chip)
  }
}

async function addImages(files) {
  const available = MAX_PENDING_IMAGES - state.pendingImages.length
  if (available <= 0) {
    showBanner(t('最多发送 {max} 张图片', { max: MAX_PENDING_IMAGES }))
    return
  }
  const list = [...files].slice(0, available)
  if (list.length === 0) return
  state.imageBusy = true
  el.imageButton.disabled = true
  const errors = []
  showBanner(t('正在处理图片…'), true)
  try {
    for (const file of list) {
      try {
        const image = await compressImage(file)
        if (state.pendingImages.length >= MAX_PENDING_IMAGES) break
        state.pendingImages.push(image)
        renderImageTray()
      } catch (error) {
        errors.push(error instanceof Error ? error.message : t('图片处理失败'))
      }
    }
  } finally {
    state.imageBusy = false
    el.imageButton.disabled = false
    clearBanner()
    if (files.length > available) showBanner(t('最多发送 {max} 张图片，已取前 {count} 张', { max: MAX_PENDING_IMAGES, count: available }))
    else if (errors.length > 0) showBanner(errors[0])
  }
}

async function compressImage(file) {
  if (!file.type.startsWith('image/')) throw new Error(t('只支持图片文件'))
  if (file.size > MAX_IMAGE_SOURCE_BYTES) throw new Error(t('原图超过 20 MB，请先缩小'))
  const bitmap = await createImageBitmap(file).catch(async () => {
    const url = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      return image
    } finally {
      URL.revokeObjectURL(url)
    }
  }).catch(() => {
    throw new Error(t('浏览器无法读取这张图片'))
  })
  const width = bitmap.naturalWidth || bitmap.width
  const height = bitmap.naturalHeight || bitmap.height
  if (!(width > 0) || !(height > 0)) {
    bitmap.close?.()
    throw new Error(t('图片尺寸无效'))
  }
  let blob = await scaleToBlob(bitmap, MAX_IMAGE_LONG_EDGE, 0.84)
  if (blob === null) {
    bitmap.close?.()
    throw new Error(t('图片压缩失败'))
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    const smaller = await scaleToBlob(bitmap, Math.min(1200, MAX_IMAGE_LONG_EDGE), 0.7)
    if (smaller !== null) blob = smaller
  }
  bitmap.close?.()
  if (blob.size > MAX_IMAGE_BYTES) throw new Error(t('压缩后仍超过 2 MB，请选择更小的图片'))
  const data = await blobToBase64(blob)
  return {
    id: typeof globalThis.crypto?.randomUUID === 'function' ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    name: typeof file.name === 'string' && file.name.length > 0 ? file.name.slice(0, 120) : 'image',
    mediaType: blob.type,
    data,
    bytes: blob.size,
  }
}

async function scaleToBlob(bitmap, longEdge, quality) {
  const sourceWidth = bitmap.naturalWidth || bitmap.width
  const sourceHeight = bitmap.naturalHeight || bitmap.height
  const scale = Math.min(1, longEdge / Math.max(sourceWidth, sourceHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sourceWidth * scale))
  canvas.height = Math.max(1, Math.round(sourceHeight * scale))
  const context = canvas.getContext('2d')
  if (context === null) return null
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  let blob = await canvasToBlob(canvas, 'image/webp', quality)
  if (blob === null || blob.type !== 'image/webp') blob = await canvasToBlob(canvas, 'image/jpeg', quality)
  return blob
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const comma = result.indexOf(',')
      if (comma < 0) reject(new Error(t('图片读取失败')))
      else resolve(result.slice(comma + 1))
    }
    reader.onerror = () => reject(new Error(t('图片读取失败')))
    reader.readAsDataURL(blob)
  })
}

function familyText(family) {
  return currentLanguage() === 'zh' ? family.label.zh : family.label.en
}

function modeText(mode) {
  return currentLanguage() === 'zh' ? mode.label.zh : mode.label.en
}

function renderThemeToggle() {
  const theme = getTheme()
  el.themeToggle.setAttribute('aria-label', theme.resolvedMode === 'dark' ? t('切换为浅色主题') : t('切换为深色主题'))
}

function renderAppearanceOptions() {
  if (el.themeFamilyOptions === null || el.themeModeOptions === null) return
  const theme = getTheme()
  const active = document.activeElement
  const activeFamily = active instanceof HTMLElement && active.closest('#themeFamilyOptions') !== null
    ? active.dataset.family
    : null
  const activeMode = active instanceof HTMLElement && active.closest('#themeModeOptions') !== null
    ? active.dataset.mode
    : null

  el.themeFamilyOptions.textContent = ''
  for (const family of THEME_FAMILIES) {
    const selected = theme.family === family.id
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `appearance-option${selected ? ' is-selected' : ''}`
    button.dataset.family = family.id
    button.setAttribute('role', 'radio')
    button.setAttribute('aria-checked', String(selected))
    button.tabIndex = selected ? 0 : -1
    button.title = currentLanguage() === 'zh' ? family.description.zh : family.description.en
    const swatch = document.createElement('span')
    swatch.className = 'appearance-swatch'
    swatch.dataset.family = family.id
    swatch.setAttribute('aria-hidden', 'true')
    const label = document.createElement('span')
    label.className = 'appearance-option-label'
    label.textContent = familyText(family)
    const hint = document.createElement('span')
    hint.className = 'appearance-hint'
    hint.textContent = selected ? '✓' : ''
    button.append(swatch, label, hint)
    button.addEventListener('click', () => {
      if (getTheme().family === family.id) return
      setThemeFamily(family.id)
    })
    el.themeFamilyOptions.append(button)
  }

  el.themeModeOptions.textContent = ''
  for (const mode of COLOR_MODES) {
    const selected = theme.mode === mode.id
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `appearance-mode${selected ? ' is-selected' : ''}`
    button.dataset.mode = mode.id
    button.setAttribute('role', 'radio')
    button.setAttribute('aria-checked', String(selected))
    button.tabIndex = selected ? 0 : -1
    button.textContent = modeText(mode)
    button.addEventListener('click', () => {
      if (getTheme().mode === mode.id) return
      setColorMode(mode.id)
    })
    el.themeModeOptions.append(button)
  }

  if (activeFamily !== null && activeFamily !== undefined) {
    el.themeFamilyOptions.querySelector(`.appearance-option[data-family="${activeFamily}"]`)?.focus()
  }
  if (activeMode !== null && activeMode !== undefined) {
    el.themeModeOptions.querySelector(`.appearance-mode[data-mode="${activeMode}"]`)?.focus()
  }
}

function wireRadioGroup(container, selector) {
  container.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
    const buttons = [...container.querySelectorAll(selector)]
    const index = buttons.indexOf(document.activeElement)
    if (index < 0) return
    event.preventDefault()
    let next = 0
    if (event.key === 'End') next = buttons.length - 1
    else if (event.key !== 'Home') {
      const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1
      next = (index + delta + buttons.length) % buttons.length
    }
    buttons[next].focus()
    buttons[next].click()
  })
}

function openAppearancePanel() {
  if (state.appearanceOpen) return
  closeViewMenu()
  state.appearanceOpen = true
  renderAppearanceOptions()
  el.appearancePanel.hidden = false
  el.appearanceButton.setAttribute('aria-expanded', 'true')
}

function closeAppearancePanel() {
  if (!state.appearanceOpen) return
  const hadFocus = el.appearancePanel.contains(document.activeElement)
  state.appearanceOpen = false
  el.appearancePanel.hidden = true
  el.appearanceButton.setAttribute('aria-expanded', 'false')
  if (hadFocus) el.appearanceButton.focus()
}

function toggleAppearancePanel() {
  if (state.appearanceOpen) closeAppearancePanel()
  else openAppearancePanel()
}

function renderLanguageToggle() {
  el.langToggle.textContent = languageToggleText()
  const label = languageToggleLabel()
  el.langToggle.setAttribute('aria-label', label)
  el.langToggle.title = label
}

function refreshForLanguage() {
  state.messageSignature = ''
  state.approvalSignature = ''
  state.questionSignature = ''
  state.queueSignature = ''
  state.modelSignature = ''
  el.modelStatus.textContent = ''
  el.presetSelect.dataset.signature = ''
  el.workspaceSelect.dataset.signature = ''
  el.effortSelect.dataset.signature = ''
  clearBanner()
  renderLanguageToggle()
  renderThemeToggle()
  renderAppearanceOptions()
  renderNotifyToggle()
  renderModelOptions()
  renderPresets()
  renderWorkspaces()
  if (state.session !== null) {
    renderSession()
  } else if (state.sessionId === null) {
    renderIdle()
  } else {
    const row = findSession(state.sessionId)
    if (row !== null) renderHeader(row)
    else {
      el.title.textContent = 'DSH Lite'
      el.subtitle.textContent = t('加载中…')
    }
  }
  renderSessionList()
}

function toggleLanguage() {
  setLanguage(currentLanguage() === 'zh' ? 'en' : 'zh')
  applyStaticTranslations()
  refreshForLanguage()
}

function cachedBootstrap() {
  try {
    const raw = localStorage.getItem(STORAGE.bootstrap)
    if (raw === null) return null
    const value = JSON.parse(raw)
    return value !== null && typeof value === 'object' && Array.isArray(value.sessions) ? value : null
  } catch {
    return null
  }
}

function cacheBootstrap(value) {
  try {
    localStorage.setItem(STORAGE.bootstrap, JSON.stringify(value))
  } catch {
    // Non-fatal.
  }
}

async function loadBootstrap(force = false) {
  try {
    const data = await api(`${API.bootstrap}${force ? '?refresh=1' : ''}`)
    state.bootstrap = data
    state.activeExtra = []
    state.activeToken += 1
    state.activeLoadingMore = false
    state.activeTotal = Number.isInteger(data.activeTotal) ? data.activeTotal : data.sessions.length
    state.activeHasMore = data.activeHasMore === true
    state.pagedSearch = Number.isInteger(data.activeTotal)
    cacheBootstrap(data)
    authRecovered()
    renderSessionList()
    renderModelOptions()
    renderPresets()
    renderWorkspaces()
    if (force && archivedVisible()) {
      if (searching()) void runSearch(false)
      else void loadArchivedSessions(true)
    }
    if (state.session !== null) {
      syncModelSelect(state.session.model)
      syncEffort(state.session.model)
    }
    if (state.sessionId === null) {
      const candidate = state.linkedSessionId ?? savedSessionId()
      const exists = data.sessions.some((session) => session.id === candidate)
      if (candidate !== null && (exists || state.linkedSessionId !== null)) openSession(candidate)
      else if (data.sessions.length > 0) openSession(data.sessions[0].id)
      else renderEmpty(t('还没有会话。点左上角 ☰ → 新建。'))
      state.linkedSessionId = null
    }
    return data
  } catch (error) {
    handleError(error)
    return null
  }
}

function findSession(id) {
  return state.bootstrap?.sessions.find((session) => session.id === id)
    ?? state.activeExtra.find((session) => session.id === id)
    ?? state.archived.find((session) => session.id === id)
    ?? state.searchRows.find((session) => session.id === id)
    ?? null
}

function openSession(id) {
  if (typeof id !== 'string' || id.length === 0) return
  saveCurrentDraft()
  closeTitlePopover()
  state.sessionId = id
  saveSessionId(id)
  state.session = null
  state.messageSignature = ''
  state.history = []
  state.historyCursor = null
  state.historyHasMore = true
  state.historyLoading = false
  state.historyInitialized = false
  state.sessionCursor = null
  state.queueEditingId = null
  state.queueDraft = ''
  state.queueSignature = ''
  state.queueExpanded = false
  resetActivityTrail()
  state.commands = null
  state.commandsSessionId = null
  state.goalEditing = false
  state.answeredCalls.clear()
  clearPendingImages()
  if (!sheetSidebarQuery().matches) closeSheet()
  renderSessionList()
  restoreDraft()
  renderHeader(findSession(id))
  renderEmpty(t('加载中…'))
  void loadSession()
}

async function loadSession() {
  const id = state.sessionId
  if (id === null) return
  const token = ++state.pollToken
  const after = state.sessionCursor
  const query = after === null ? '' : `&after=${after}`
  state.loadingSession += 1
  try {
    const data = await api(`${API.session}?id=${encodeURIComponent(id)}${query}`)
    if (token !== state.pollToken || id !== state.sessionId) return
    authRecovered()
    const next = data.session
    const previous = state.session
    const previousMessages = Array.isArray(previous?.messages) ? previous.messages : []
    const incoming = Array.isArray(next.messages) ? next.messages : []
    const replacing = after === null || next.reset === true || previous === null || previous.id !== next.id
    const messages = replacing
      ? incoming
      : incoming.length === 0
        ? previousMessages
        : mergeMessages(previousMessages, incoming)
    const gap = typeof next.gap === 'boolean' ? next.gap : previous?.gap === true
    const finished = previous?.id === next.id && previous.running === true && next.running !== true
    if (replacing && after !== null) state.messageSignature = ''
    state.session = { ...next, messages, gap }
    state.sessionCursor = typeof next.cursor === 'number' && next.cursor >= 0 ? next.cursor : null
    if (!state.historyInitialized || next.reset === true) {
      state.historyCursor = typeof next.historyCursor === 'number' ? next.historyCursor : null
      state.historyHasMore = next.historyHasMore === true
      state.historyInitialized = true
    }
    renderSession()
    if (finished) notifyTurnFinished(state.session)
    schedulePoll(next.running ? 1500 : 12000)
  } catch (error) {
    if (token !== state.pollToken) return
    handleError(error)
    schedulePoll(12000)
  } finally {
    state.loadingSession = Math.max(0, state.loadingSession - 1)
  }
}

function schedulePoll(delay) {
  if (state.timer !== null) {
    clearTimeout(state.timer)
    state.timer = null
  }
  if (state.sessionId === null) return
  if (document.visibilityState !== 'visible') {
    // A hidden page normally stops polling. With completion notifications on,
    // keep a slow poll only while a turn is running, so the page can notice the
    // transition and fire a Notification. Browsers may still suspend it.
    if (!completionNotificationsEnabled() || state.session?.running !== true) return
    delay = Math.max(delay, HIDDEN_POLL_MS)
  }
  state.timer = setTimeout(() => {
    state.timer = null
    void loadSession()
  }, delay)
}

function notificationsSupported() {
  return typeof Notification !== 'undefined'
}

function completionNotificationsEnabled() {
  return state.notifyEnabled && notificationsSupported() && Notification.permission === 'granted'
}

function renderNotifyToggle() {
  if (!notificationsSupported()) {
    el.notifyToggle.hidden = true
    return
  }
  el.notifyToggle.hidden = false
  const label = completionNotificationsEnabled() ? t('通知开') : t('通知关')
  if (el.notifyLabel !== null) el.notifyLabel.textContent = label
  el.notifyToggle.setAttribute('aria-label', label)
  el.notifyToggle.title = t('本轮结束时提醒；页面关闭后不保证提醒')
  el.notifyToggle.setAttribute('aria-pressed', String(completionNotificationsEnabled()))
}

function setUnread(value) {
  state.unread = value
  document.title = value ? '• DSH Lite' : 'DSH Lite'
}

function notifyTurnFinished(session) {
  const waiting = session.waiting === true
  if (document.visibilityState === 'visible') {
    if (!waiting) showBanner(t('本轮已结束'), false, 'ok')
    return
  }
  setUnread(true)
  if (!completionNotificationsEnabled()) return
  void showCompletionNotification(session, waiting ? t('模型正在等待你的回答或确认') : t('本轮已结束'))
}

async function showCompletionNotification(session, body) {
  const title = session.title || 'DSH Lite'
  const options = {
    body,
    tag: `dsh-lite-${session.id}`,
    icon: '/lite/icon-192.png',
    data: { sessionId: session.id },
  }
  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration('/lite/')
      if (registration !== undefined) {
        await registration.showNotification(title, options)
        return
      }
    }
  } catch {
    // Fall back to the page-level constructor below.
  }
  try {
    new Notification(title, options)
  } catch {
    // Some mobile browsers only allow service-worker notifications.
  }
}

async function toggleNotifications() {
  if (!notificationsSupported()) return
  if (completionNotificationsEnabled()) {
    state.notifyEnabled = false
    try { localStorage.setItem(STORAGE.notify, '0') } catch { /* non-fatal */ }
    renderNotifyToggle()
    showBanner(t('已关闭完成提醒'))
    return
  }
  let permission
  try {
    permission = Notification.permission
    if (permission === 'default') permission = await Notification.requestPermission()
  } catch {
    renderNotifyToggle()
    showBanner(t('浏览器不支持通知授权'))
    return
  }
  if (permission !== 'granted') {
    renderNotifyToggle()
    showBanner(t('浏览器没有授予通知权限'))
    return
  }
  state.notifyEnabled = true
  try { localStorage.setItem(STORAGE.notify, '1') } catch { /* non-fatal */ }
  renderNotifyToggle()
  showBanner(t('已开启完成提醒：页面在后台时可用，关闭页面后不保证'), false, 'ok')
}

function sessionDisplayTitle(session) {
  if (session?.blank === true) return t('新会话')
  return session?.title || ''
}

function updateTitlePopover(source) {
  if (el.titlePopover === null) return
  const title = el.title.textContent || 'DSH Lite'
  el.titlePopoverTitle.textContent = title
  const cwd = typeof source?.cwd === 'string' ? source.cwd : ''
  el.titlePopoverPath.textContent = cwd
  el.titlePopoverPath.hidden = cwd.length === 0
  const metaParts = []
  const ws = source ? sessionWorkspace(source) : null
  if (ws?.title && ws.title !== basenameOf(cwd)) metaParts.push(ws.title)
  if (source !== null && source !== undefined) {
    metaParts.push(source.archived ? t('已归档') : source.running ? t('运行中') : source.live ? t('空闲') : t('冷会话'))
  }
  el.titlePopoverMeta.textContent = metaParts.join(' · ')
  el.titlePopoverMeta.hidden = metaParts.length === 0
}

function openTitlePopover() {
  if (state.sessionId === null || state.titlePopoverOpen) return
  updateTitlePopover(state.session ?? findSession(state.sessionId))
  state.titlePopoverOpen = true
  el.titlePopover.hidden = false
  el.titleTrigger.setAttribute('aria-expanded', 'true')
}

function closeTitlePopover() {
  if (!state.titlePopoverOpen) return
  state.titlePopoverOpen = false
  el.titlePopover.hidden = true
  el.titleTrigger.setAttribute('aria-expanded', 'false')
}

function toggleTitlePopover() {
  if (state.titlePopoverOpen) closeTitlePopover()
  else openTitlePopover()
}

function activitySignature(activity) {
  if (activity === null || typeof activity !== 'object') return ''
  return [activity.kind ?? '', activity.name ?? '', activity.target ?? '', activity.count ?? '', activity.startedAt ?? ''].join('|')
}

function formatStepDuration(step) {
  if (typeof step.ms === 'number' && Number.isFinite(step.ms)) {
    if (step.ms < 1000) return `${Math.max(0, Math.round(step.ms))}ms`
    return `${(step.ms / 1000).toFixed(1)}s`
  }
  if (step.done !== true && typeof step.startedAt === 'number') return formatElapsed(step.startedAt)
  return ''
}

function resetActivityTrail() {
  state.activityTrailOpen = false
  state.activityTrailSteps = []
  state.activityTrailLoading = false
  state.activityTrailToken += 1
  state.activityTrailSignature = ''
  el.runningBar.classList.remove('expanded')
  el.runningToggle.setAttribute('aria-expanded', 'false')
  el.activityTrail.hidden = true
  el.activityTrail.replaceChildren()
}

function renderActivityTrail() {
  if (!state.activityTrailOpen) {
    el.activityTrail.hidden = true
    return
  }
  el.activityTrail.hidden = false
  el.activityTrail.replaceChildren()
  if (state.activityTrailLoading && state.activityTrailSteps.length === 0) {
    const loading = document.createElement('div')
    loading.className = 'activity-trail-empty'
    loading.textContent = t('加载运行步骤…')
    el.activityTrail.append(loading)
    return
  }
  if (state.activityTrailSteps.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'activity-trail-empty'
    empty.textContent = t('暂无工具调用步骤')
    el.activityTrail.append(empty)
    return
  }
  for (const step of state.activityTrailSteps) {
    const row = document.createElement('div')
    row.className = 'activity-step'
    const dot = document.createElement('span')
    dot.className = `activity-step-dot${step.done === true ? '' : ' is-running'}`
    dot.setAttribute('aria-hidden', 'true')
    const name = document.createElement('span')
    name.className = 'activity-step-name'
    name.textContent = step.name || 'tool'
    row.append(dot, name)
    if (typeof step.target === 'string' && step.target.length > 0) {
      const target = document.createElement('span')
      target.className = 'activity-step-target'
      target.textContent = step.target
      target.title = step.target
      row.append(target)
    }
    const duration = formatStepDuration(step)
    if (duration.length > 0) {
      const ms = document.createElement('span')
      ms.className = 'activity-step-ms'
      ms.textContent = duration
      row.append(ms)
    }
    el.activityTrail.append(row)
  }
}

async function loadActivityTrail(showLoading = false) {
  const id = state.sessionId
  if (id === null || !state.activityTrailOpen) return
  const token = ++state.activityTrailToken
  if (showLoading) {
    state.activityTrailLoading = true
    renderActivityTrail()
  }
  try {
    const data = await api(`${API.activity}?id=${encodeURIComponent(id)}`)
    if (token !== state.activityTrailToken || id !== state.sessionId || !state.activityTrailOpen) return
    state.activityTrailLoading = false
    if (data.running !== true) {
      resetActivityTrail()
      return
    }
    state.activityTrailSteps = Array.isArray(data.steps) ? data.steps : []
    renderActivityTrail()
  } catch {
    if (token !== state.activityTrailToken) return
    state.activityTrailLoading = false
    renderActivityTrail()
  }
}

function toggleActivityTrail() {
  if (state.session?.running !== true) return
  state.activityTrailOpen = !state.activityTrailOpen
  el.runningBar.classList.toggle('expanded', state.activityTrailOpen)
  el.runningToggle.setAttribute('aria-expanded', String(state.activityTrailOpen))
  if (state.activityTrailOpen) {
    state.activityTrailSignature = activitySignature(state.session?.activity)
    renderActivityTrail()
    void loadActivityTrail(true)
  } else {
    state.activityTrailToken += 1
    el.activityTrail.hidden = true
  }
}

function renderHeader(row) {
  el.title.textContent = sessionDisplayTitle(row) || 'DSH Lite'
  el.titleTrigger.dataset.idle = row === null || row === undefined ? 'true' : 'false'
  setSubtitle(row?.cwd, row?.running, row?.live, row?.archived)
  updateTitlePopover(row)
  resetActivityTrail()
  el.goalBar.hidden = true
  el.goalBar.classList.remove('expanded')
  el.goalToggle.setAttribute('aria-expanded', 'false')
  el.goalSummary.textContent = ''
  el.goalEditor.hidden = true
  state.goalEditing = false
  el.queueBar.hidden = true
  el.contextMeter.hidden = true
  hideCommandMenu()
  hideQuestionCard()
  hideApprovalCard()
}

function renderIdle() {
  closeTitlePopover()
  el.title.textContent = 'DSH Lite'
  el.titleTrigger.dataset.idle = 'true'
  el.subtitle.textContent = t('选择或新建一个会话')
  el.subtitle.dataset.state = 'idle'
  el.contextMeter.hidden = true
  el.planChip.hidden = true
  el.goalBar.hidden = true
  el.queueBar.hidden = true
  el.runningBar.hidden = true
  resetActivityTrail()
  el.waitingBar.hidden = true
  el.historyBar.hidden = true
  hideQuestionCard()
  hideApprovalCard()
}

function setSubtitle(cwd, running, live, archived) {
  const parts = []
  const name = basenameOf(cwd)
  if (name) parts.push(name)
  parts.push(archived ? t('已归档') : running ? t('运行中') : live ? t('空闲') : t('冷会话'))
  el.subtitle.textContent = parts.join(' · ')
  el.subtitle.title = typeof cwd === 'string' ? cwd : ''
  el.subtitle.dataset.state = archived ? 'archived' : running ? 'running' : live ? 'live' : 'cold'
}

function renderEmpty(text) {
  el.empty.hidden = false
  el.emptyText.textContent = text
  el.messages.replaceChildren()
  el.runningBar.hidden = true
  resetActivityTrail()
  el.waitingBar.hidden = true
  el.historyBar.hidden = true
  el.queueBar.hidden = true
  el.scrollWrap.hidden = true
  hideCommandMenu()
  hideQuestionCard()
  hideApprovalCard()
}

function formatElapsed(startedAt) {
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return ''
  const seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
  if (seconds > 24 * 60 * 60) return ''
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
  const hours = Math.floor(minutes / 60)
  return `${hours}h${String(minutes % 60).padStart(2, '0')}`
}

function activityText(session) {
  const activity = session?.activity
  if (activity === null || typeof activity !== 'object') return t('运行中…')
  const elapsed = formatElapsed(activity.startedAt)
  if (activity.kind === 'tool') {
    const parts = [t('运行中'), typeof activity.name === 'string' ? activity.name : 'tool']
    if (typeof activity.target === 'string' && activity.target.length > 0) parts.push(activity.target)
    if (Number.isInteger(activity.count) && activity.count > 1) parts.push(`+${activity.count - 1}`)
    if (elapsed) parts.push(elapsed)
    return parts.join(' · ')
  }
  if (activity.kind === 'thinking') {
    return elapsed ? t('正在生成回复… · {elapsed}', { elapsed }) : t('正在生成回复…')
  }
  return t('运行中…')
}

function renderSession() {
  const session = state.session
  if (session === null) return
  const row = findSession(session.id) || session
  const emptyBlank = row?.blank === true && (!Array.isArray(session.messages) || session.messages.length === 0)
  el.title.textContent = emptyBlank ? t('新会话') : (session.title || sessionDisplayTitle(row) || t('会话'))
  el.titleTrigger.dataset.idle = 'false'
  setSubtitle(session.cwd, session.running, session.live, session.archived)
  updateTitlePopover(session)
  renderContext(session.context)
  renderPlan(session.plan)
  renderGoal(session)

  const messages = conversationMessages(session)
  const last = messages[messages.length - 1]
  const lastText = last?.text ?? ''
  const signature = [
    messages.length,
    last?.role ?? '',
    last?.seq ?? '',
    lastText.length,
    lastText.slice(0, 48),
    lastText.slice(-48),
    session.running ? '1' : '0',
    session.waiting ? '1' : '0',
    session.model ? `${session.model.provider}/${session.model.model}` : '',
  ].join('\u0000')

  if (signature !== state.messageSignature) {
    state.messageSignature = signature
    renderMessages(session, messages)
  }

  renderQueue(session)
  renderApprovals(session)
  renderQuestions(session, session.live === true)
  updateHistoryBar(messages)
  el.runningBar.hidden = !session.running
  const runningLabel = activityText(session)
  el.runningText.textContent = runningLabel
  el.runningText.title = runningLabel
  if (!session.running) {
    if (state.activityTrailOpen || state.activityTrailSteps.length > 0) resetActivityTrail()
  } else if (state.activityTrailOpen) {
    const nextSig = activitySignature(session.activity)
    if (nextSig !== state.activityTrailSignature) {
      state.activityTrailSignature = nextSig
      void loadActivityTrail(false)
    }
  }
  el.waitingBar.hidden = !session.waiting ||
    hasHeldApproval(session) ||
    (session.live === true && hasAnswerableQuestions(session))
  el.stop.disabled = !session.running
  el.send.disabled = state.sending || state.sessionId === null
  syncModelSelect(session.model)
  syncEffort(session.model)
  updateScrollButton()
}

function isAnswerableCall(call) {
  return call?.state === 'continued' || call?.state === 'live'
}

function hasAnswerableQuestions(session) {
  const calls = Array.isArray(session?.questions) ? session.questions : []
  return calls.some((call) => isAnswerableCall(call) && Array.isArray(call.questions) && call.questions.length > 0)
}

function hideQuestionCard() {
  state.questionSignature = ''
  state.questionSubmitting = false
  el.questionCard.hidden = true
  el.questionCard.replaceChildren()
}

function hideApprovalCard() {
  state.approvalSignature = ''
  state.approvalSubmitting = false
  el.approvalCard.hidden = true
  el.approvalCard.replaceChildren()
}

function hasHeldApproval(session) {
  return Array.isArray(session?.approval) && session.approval.length > 0
}

function approvalReason(row) {
  const zh = typeof row?.displayReason?.zh === 'string' ? row.displayReason.zh : ''
  const en = typeof row?.displayReason?.en === 'string' ? row.displayReason.en : ''
  const lang = (document.documentElement.lang || navigator.language || '').toLowerCase()
  const localized = lang.startsWith('zh') ? (zh || en) : (en || zh)
  if (localized) return localized
  return typeof row?.reason === 'string' ? row.reason : ''
}

function renderApprovals(session) {
  const rows = Array.isArray(session?.approval) ? session.approval : []
  const signature = JSON.stringify(rows)
  if (signature === state.approvalSignature) return
  state.approvalSignature = signature
  el.approvalCard.replaceChildren()
  if (rows.length === 0) {
    el.approvalCard.hidden = true
    return
  }
  el.approvalCard.hidden = false
  const head = document.createElement('div')
  head.className = 'question-head approval-head'
  const kicker = document.createElement('span')
  kicker.className = 'question-kicker approval-kicker'
  kicker.textContent = t('需要确认')
  const note = document.createElement('span')
  note.className = 'question-note'
  note.textContent = t('只批准这一次，不改变权限设置')
  head.append(kicker, note)
  el.approvalCard.append(head)

  const active = document.activeElement
  const editing = active !== null && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')
  let focused = false
  for (const row of rows) {
    if (row === null || typeof row !== 'object' || typeof row.id !== 'string') continue
    const form = document.createElement('div')
    form.className = 'question-call approval-call'

    const title = document.createElement('div')
    title.className = 'approval-title'
    const label = document.createElement('span')
    label.className = 'approval-title-label'
    label.textContent = t('工具请求执行')
    const tool = document.createElement('code')
    tool.className = 'approval-tool'
    tool.textContent = typeof row.toolName === 'string' && row.toolName.length > 0 ? row.toolName : 'tool'
    title.append(label, tool)
    form.append(title)

    const reason = approvalReason(row)
    if (reason) {
      const text = document.createElement('div')
      text.className = 'question-text approval-reason'
      text.textContent = reason
      form.append(text)
    }
    if (typeof row.reason === 'string' && row.reason.length > 0 && row.reason !== reason) {
      const details = document.createElement('details')
      details.className = 'question-detail approval-detail'
      const summary = document.createElement('summary')
      summary.textContent = t('查看原始原因')
      const body = document.createElement('div')
      body.className = 'question-detail-body'
      body.textContent = row.reason
      details.append(summary, body)
      form.append(details)
    }

    const actions = document.createElement('div')
    actions.className = 'question-actions approval-actions'
    const reject = document.createElement('button')
    reject.type = 'button'
    reject.className = 'question-skip approval-reject'
    reject.textContent = t('拒绝')
    const allow = document.createElement('button')
    allow.type = 'button'
    allow.className = 'question-submit approval-allow'
    allow.textContent = t('允许一次')
    if (state.approvalSubmitting) {
      reject.disabled = true
      allow.disabled = true
    }
    reject.addEventListener('click', () => void submitApproval(session.id, row.id, 'reject', reject))
    allow.addEventListener('click', () => void submitApproval(session.id, row.id, 'allow', allow))
    actions.append(reject, allow)
    form.append(actions)
    el.approvalCard.append(form)

    if (!focused && !editing) {
      focused = true
      requestAnimationFrame(() => {
        if (!reject.disabled && document.visibilityState === 'visible') reject.focus({ preventScroll: true })
      })
    }
  }
}

async function submitApproval(sessionId, id, decision, activeButton) {
  if (state.approvalSubmitting) return
  state.approvalSubmitting = true
  const buttons = [...el.approvalCard.querySelectorAll('button')]
  for (const button of buttons) button.disabled = true
  const label = activeButton.textContent
  activeButton.textContent = decision === 'allow' ? t('允许中…') : t('拒绝中…')
  try {
    await post(API.approval, { sessionId, id, decision })
    if (state.session?.id === sessionId) {
      const approvals = Array.isArray(state.session.approval) ? state.session.approval : []
      state.session.approval = approvals.filter((row) => row.id !== id)
      const questions = Array.isArray(state.session.questions) ? state.session.questions : []
      state.session.waiting = questions.length > 0 || state.session.approval.length > 0
    }
    state.approvalSignature = ''
    renderSession()
    showBanner(decision === 'allow' ? t('已允许一次') : t('已拒绝'), false, 'ok')
    if (state.sessionId === sessionId) {
      await loadSession()
      schedulePoll(800)
    } else {
      await loadBootstrap(true)
    }
  } catch (error) {
    handleError(error)
    if (error instanceof ApiError && error.code === 'lite/approval-not-answerable') {
      state.approvalSignature = ''
      if (state.sessionId === sessionId) await loadSession()
    }
  } finally {
    state.approvalSubmitting = false
    for (const button of buttons) button.disabled = false
    activeButton.textContent = label
  }
}

function renderQuestions(session, answerable) {
  const allCalls = answerable && Array.isArray(session?.questions) ? session.questions : []
  const present = new Set(allCalls.map((call) => call?.callId).filter((id) => typeof id === 'string'))
  for (const id of state.answeredCalls) {
    if (!present.has(id)) state.answeredCalls.delete(id)
  }
  const calls = allCalls
    .filter((call) => call !== null && typeof call === 'object' &&
      isAnswerableCall(call) && Array.isArray(call.questions) && call.questions.length > 0 &&
      !state.answeredCalls.has(call.callId))
  const openCount = allCalls.filter((call) =>
    call?.state === 'open' && Array.isArray(call.questions) && call.questions.length > 0).length
  const liveCount = calls.filter((call) => call.state === 'live').length
  const continuedCount = calls.length - liveCount
  const signature = JSON.stringify([answerable, calls, openCount])
  if (signature === state.questionSignature) return
  state.questionSignature = signature
  el.questionCard.replaceChildren()
  if (calls.length === 0) {
    el.questionCard.hidden = true
    return
  }
  el.questionCard.hidden = false
  const head = document.createElement('div')
  head.className = 'question-head'
  const kicker = document.createElement('span')
  kicker.className = 'question-kicker'
  kicker.textContent = t('待回答')
  const note = document.createElement('span')
  note.className = 'question-note'
  const notes = []
  if (continuedCount > 0) notes.push(t('回答会作为新消息发给模型'))
  if (liveCount > 0) notes.push(t('回答会直接交给正在等待的模型'))
  if (openCount > 0) notes.push(t('另有 {count} 个问题等待完整页面', { count: openCount }))
  note.textContent = notes.join(' · ')
  head.append(kicker, note)
  el.questionCard.append(head)

  for (const call of calls) {
    const form = document.createElement('div')
    form.className = 'question-call'
    const inputs = []
    for (const question of call.questions) {
      if (question === null || typeof question !== 'object' || typeof question.id !== 'string') continue
      const block = document.createElement('div')
      block.className = 'question-item'
      if (typeof question.header === 'string' && question.header.length > 0) {
        const header = document.createElement('div')
        header.className = 'question-item-header'
        header.textContent = question.header
        block.append(header)
      }
      const text = document.createElement('div')
      text.className = 'question-text'
      text.textContent = question.question ?? ''
      block.append(text)
      if (typeof question.detail === 'string' && question.detail.length > 0) {
        const details = document.createElement('details')
        details.className = 'question-detail'
        const summary = document.createElement('summary')
        summary.textContent = t('查看详情')
        const body = document.createElement('div')
        body.className = 'question-detail-body'
        body.textContent = question.detail
        details.append(summary, body)
        block.append(details)
      }
      const selected = new Set()
      const options = Array.isArray(question.options) ? question.options : []
      if (options.length > 0) {
        const list = document.createElement('div')
        list.className = 'question-options'
        const buttons = []
        for (const option of options) {
          if (option === null || typeof option !== 'object' || typeof option.label !== 'string') continue
          const button = document.createElement('button')
          button.type = 'button'
          button.className = 'question-option'
          button.setAttribute('aria-pressed', 'false')
          const label = document.createElement('span')
          label.className = 'question-option-label'
          label.textContent = option.label
          button.append(label)
          if (typeof option.description === 'string' && option.description.length > 0) {
            const description = document.createElement('span')
            description.className = 'question-option-desc'
            description.textContent = option.description
            button.append(description)
          }
          button.addEventListener('click', () => {
            // Choosing an option withdraws a skip, as on the host card.
            if (entry.skipped) setSkipped(false)
            if (question.multiSelect === true) {
              if (selected.has(option.label)) selected.delete(option.label)
              else selected.add(option.label)
            } else {
              const wasSelected = selected.has(option.label)
              selected.clear()
              if (!wasSelected) selected.add(option.label)
            }
            for (const item of buttons) {
              const on = selected.has(item.dataset.label)
              item.classList.toggle('selected', on)
              item.setAttribute('aria-pressed', String(on))
            }
          })
          button.dataset.label = option.label
          buttons.push(button)
          list.append(button)
        }
        block.append(list)
      }
      const custom = document.createElement('input')
      custom.type = 'text'
      custom.className = 'question-custom'
      custom.placeholder = options.length > 0 ? t('其他回答（可选）') : t('输入回答')
      custom.autocomplete = 'off'
      custom.maxLength = 2000
      block.append(custom)
      // Per-question skip: the host card's semantics — a skipped question is
      // an explicit empty answer, and the other questions keep their answers.
      const skipToggle = document.createElement('button')
      skipToggle.type = 'button'
      skipToggle.className = 'question-item-skip'
      skipToggle.setAttribute('aria-pressed', 'false')
      skipToggle.textContent = t('跳过此题')
      const entry = { question, selected, custom, skipped: false }
      const setSkipped = (on) => {
        entry.skipped = on
        block.classList.toggle('skipped', on)
        skipToggle.setAttribute('aria-pressed', String(on))
        skipToggle.textContent = on ? t('已跳过，点此撤销') : t('跳过此题')
      }
      skipToggle.addEventListener('click', () => setSkipped(!entry.skipped))
      custom.addEventListener('input', () => {
        if (entry.skipped) setSkipped(false)
      })
      block.append(skipToggle)
      inputs.push(entry)
      form.append(block)
    }
    if (inputs.length === 0) continue
    const actions = document.createElement('div')
    actions.className = 'question-actions'
    const submit = document.createElement('button')
    submit.type = 'button'
    submit.className = 'question-submit'
    submit.textContent = t('提交回答')
    const skipAll = document.createElement('button')
    skipAll.type = 'button'
    skipAll.className = 'question-skip'
    skipAll.textContent = t('全部跳过')
    const buttons = [submit, skipAll]
    submit.addEventListener('click', () => void submitAnswers(session.id, call.callId, inputs, buttons, submit, t('提交中…')))
    skipAll.addEventListener('click', () => void skipAllAnswers(session.id, call.callId, inputs, buttons, skipAll))
    actions.append(submit, skipAll)
    form.append(actions)
    el.questionCard.append(form)
  }
}

function draftsOf(inputs) {
  return inputs.map((input) => ({ selected: input.selected, custom: input.custom.value, skipped: input.skipped }))
}

function promptFor(question) {
  const params = { question: question.question ?? t('问题') }
  return hasOptions(question)
    ? t('请选择或输入回答，或跳过此题：{question}', params)
    : t('请输入回答，或跳过此题：{question}', params)
}

async function submitAnswers(sessionId, callId, inputs, buttons, activeButton, pendingText) {
  if (state.questionSubmitting) return
  const batch = buildAnswerBatch(inputs.map((input) => input.question), draftsOf(inputs))
  if (batch.missing !== undefined) {
    const input = inputs[batch.missing]
    showBanner(promptFor(input.question))
    input.custom.focus()
    return
  }
  await sendAnswers(sessionId, callId, batch.answers, buttons, activeButton, pendingText, t('已提交回答'))
}

async function skipAllAnswers(sessionId, callId, inputs, buttons, activeButton) {
  if (state.questionSubmitting) return
  const drafts = draftsOf(inputs)
  const answered = drafts.filter((draft) => isAnswered(draft)).length
  // Skipping everything discards drafted answers; make that a deliberate choice.
  if (answered > 0) {
    const confirmed = await showDialog({
      title: t('全部跳过'),
      message: t('已回答的 {count} 题将被丢弃，确定全部跳过？', { count: answered }),
      danger: true,
      confirmText: t('全部跳过'),
    })
    if (confirmed !== true) return
  }
  const questions = inputs.map((input) => input.question)
  const batch = buildAnswerBatch(questions, drafts.map((draft) => ({ ...draft, skipped: true })))
  await sendAnswers(sessionId, callId, batch.answers, buttons, activeButton, t('全部跳过中…'), t('已跳过'))
}

async function sendAnswers(sessionId, callId, answers, buttons, activeButton, pendingText, doneText) {
  const idleText = activeButton.textContent
  state.questionSubmitting = true
  for (const button of buttons) button.disabled = true
  activeButton.textContent = pendingText
  try {
    await post(API.answer, { sessionId, callId, answers })
    state.answeredCalls.add(callId)
    if (state.session?.id === sessionId) {
      state.session.questions = (Array.isArray(state.session.questions) ? state.session.questions : [])
        .filter((call) => call.callId !== callId)
      state.session.waiting = state.session.questions.length > 0
        || (Array.isArray(state.session.approval) && state.session.approval.length > 0)
    }
    state.questionSignature = ''
    renderSession()
    showBanner(doneText, false, 'ok')
    if (state.sessionId === sessionId) {
      await loadSession()
      schedulePoll(800)
    } else {
      await loadBootstrap(true)
    }
  } catch (error) {
    handleError(error)
    if (error instanceof ApiError && error.code === 'lite/question-not-answerable') {
      state.questionSignature = ''
      if (state.sessionId === sessionId) await loadSession()
    }
  } finally {
    state.questionSubmitting = false
    for (const button of buttons) button.disabled = false
    activeButton.textContent = idleText
  }
}

function renderGoal(session) {
  const goal = session.goal
  if (goal === null || goal === undefined || typeof goal.objective !== 'string') {
    el.goalBar.hidden = true
    el.goalSummary.textContent = ''
    el.goalPhase.hidden = true
    el.goalEditor.hidden = true
    state.goalEditing = false
    return
  }
  el.goalBar.hidden = false
  if (el.goalSummary.textContent !== goal.objective) el.goalSummary.textContent = goal.objective
  const phase = goalPhaseLabel(goal.phase)
  const rounds = typeof goal.roundsStarted === 'number'
    ? typeof goal.maxGoalRounds === 'number'
      ? t('{rounds}/{max} 轮', { rounds: goal.roundsStarted, max: goal.maxGoalRounds })
      : t('{rounds} 轮', { rounds: goal.roundsStarted })
    : ''
  const phaseText = [phase, rounds].filter((part) => part.length > 0).join(' · ')
  el.goalPhase.hidden = phaseText.length === 0
  if (el.goalPhase.textContent !== phaseText) el.goalPhase.textContent = phaseText
  if (el.goalPhase.dataset.phase !== (goal.phase ?? '')) el.goalPhase.dataset.phase = goal.phase ?? ''
  const resumable = goal.phase === 'paused' || goal.phase === 'blocked'
  el.goalPause.textContent = resumable ? t('继续') : t('暂停')
  el.goalPause.hidden = goal.phase === 'complete'
  el.goalSummary.title = typeof goal.blockedReason === 'string' ? t('阻塞：{reason}', { reason: goal.blockedReason }) : ''
  el.goalEditor.hidden = !state.goalEditing
}

function formatTokens(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '?'
  if (value >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`
  if (value >= 1_000) return `${Math.round(value / 100) / 10}k`
  return String(Math.round(value))
}

function renderPlan(plan) {
  const active = plan?.active === true
  const pending = plan?.pending === true
  el.planChip.hidden = !(active || pending)
  if (el.planChip.hidden) return
  el.planChip.textContent = pending ? 'Plan…' : 'Plan'
  el.planChip.disabled = pending
  el.planChip.title = pending ? t('计划模式切换中') : t('计划模式已开启，点按关闭')
  el.planChip.setAttribute('aria-pressed', String(active))
}

function renderContext(context) {
  if (context === null || typeof context !== 'object' || typeof context.percent !== 'number') {
    el.contextMeter.hidden = true
    return
  }
  const percent = Math.max(0, Math.min(100, Math.round(context.percent)))
  el.contextMeter.hidden = false
  el.contextMeter.textContent = t('上下文 {percent}%', { percent })
  el.contextMeter.dataset.level = percent >= 85 ? 'danger' : percent >= 65 ? 'warn' : 'ok'
  el.contextMeter.title = t('上下文已用 {percent}%（{used} / {window}）', {
    percent,
    used: formatTokens(context.used),
    window: formatTokens(context.window),
  })
}

async function changePermissions(session) {
  try {
    const data = await api(`${API.permissions}?id=${encodeURIComponent(session.id)}`)
    const options = Array.isArray(data.options) ? data.options : []
    if (options.length === 0) {
      showBanner(t('此宿主没有可切换的权限预设'))
      return
    }
    const current = typeof data.current === 'string' ? data.current : ''
    const currentName = options.find((option) => option.value === current)?.name ?? current
    const lines = [t('当前：{name}', { name: currentName || t('未知') })]
    for (const option of options) {
      if (typeof option.description === 'string' && option.description.length > 0) {
        lines.push(t('{name}：{description}', { name: option.name, description: option.description }))
      }
    }
    const actions = options.map((option) => ({
      label: `${option.name}${option.value === current ? t('（当前）') : ''}`,
      value: option.value,
      primary: option.value === current,
    }))
    actions.push({ label: t('取消'), value: null, cancel: true })
    const choice = await showDialog({
      title: t('权限模式'),
      message: lines.join('\n'),
      detail: true,
      vertical: true,
      actions,
    })
    if (choice === null || choice === current) return
    const result = await post(API.permissions, { sessionId: session.id, preset: choice })
    const name = result.options?.find((option) => option.value === result.current)?.name ?? result.current ?? choice
    showBanner(t('已切换为 {name}', { name }), false, 'ok')
    if (state.sessionId === session.id) void loadSession()
  } catch (error) {
    handleError(error)
  }
}

async function showInsights(id = state.sessionId) {
  if (id === null) return
  try {
    const data = await api(`${API.insights}?id=${encodeURIComponent(id)}`)
    const insights = data.insights ?? {}
    const lines = []
    const context = insights.context
    if (context !== null && typeof context === 'object') {
      const percent = Math.max(0, Math.min(100, Math.round(context.percent)))
      lines.push(t('上下文：{percent}%（{used} / {window}）', {
        percent,
        used: formatTokens(context.used),
        window: formatTokens(context.window),
      }))
    }
    const usage = insights.usage
    if (usage !== null && typeof usage === 'object') {
      lines.push(t('累计输入：{value}', { value: formatTokens(usage.input) }))
      lines.push(t('累计输出：{value}', { value: formatTokens(usage.output) }))
      lines.push(t('缓存：读 {read} · 写 {write}', {
        read: formatTokens(usage.cacheRead),
        write: formatTokens(usage.cacheWrite),
      }))
    }
    const breakdown = insights.breakdown
    if (breakdown !== null && typeof breakdown === 'object') {
      lines.push(t('上下文构成：系统 {system} · 工具 {tools} · 消息 {messages}', {
        system: formatTokens(breakdown.system),
        tools: formatTokens(breakdown.tools),
        messages: formatTokens(breakdown.messages),
      }))
    }
    const plan = insights.plan
    if (plan !== null && typeof plan === 'object') {
      lines.push(t('计划模式：{state}', {
        state: plan.pending === true ? t('切换中') : plan.active === true ? t('已开启') : t('已关闭'),
      }))
    }
    if (lines.length === 0) lines.push(t('暂无可用的用量数据。'))
    await showDialog({
      title: t('运行信息'),
      message: lines.join('\n'),
      detail: true,
      vertical: true,
      actions: [{ label: t('关闭'), value: null, cancel: true, primary: true }],
    })
  } catch (error) {
    handleError(error)
  }
}

function mergeMessages(...lists) {
  const merged = new Map()
  for (const list of lists) {
    for (const message of Array.isArray(list) ? list : []) {
      const key = typeof message.seq === 'number'
        ? `seq:${message.seq}`
        : `${message.role}:${message.time ?? ''}:${message.text}`
      if (!merged.has(key)) merged.set(key, message)
    }
  }
  return [...merged.values()].sort((left, right) => (left.seq ?? 0) - (right.seq ?? 0))
}

function conversationMessages(session) {
  return mergeMessages(state.history, session.messages)
}

function updateHistoryBar() {
  const show = state.historyHasMore === true && typeof state.historyCursor === 'number' && state.historyCursor > 0
  el.historyBar.hidden = !show
  el.loadEarlier.disabled = state.historyLoading
  el.loadEarlier.textContent = state.historyLoading ? t('加载中…') : t('加载上一段')
}

function renderMessages(session, messages) {
  const scroller = el.messages.parentElement
  const nearBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80
  el.messages.replaceChildren()
  if (messages.length === 0) {
    el.empty.hidden = false
    el.emptyText.textContent = session.running ? t('等待第一条消息…') : t('这个会话还没有消息。')
  } else {
    el.empty.hidden = true
    let gapNoteShown = false
    for (const message of messages) {
      el.messages.append(bubble(message.role, message.text))
      if (!gapNoteShown && session.gap && state.history.length === 0 && message.role === 'user') {
        const note = document.createElement('div')
        note.className = 'gap-note'
        note.textContent = t('中间还有更多消息，点「加载上一段」补齐')
        el.messages.append(note)
        gapNoteShown = true
      }
    }
  }
  if (nearBottom) requestAnimationFrame(() => {
    scroller.scrollTop = scroller.scrollHeight
  })
  updateScrollButton()
}

function updateScrollButton() {
  const scroller = el.messages.parentElement
  if (scroller === null) return
  const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight
  el.scrollWrap.hidden = distance < 260
}

function bubble(role, text) {
  const node = document.createElement('div')
  node.className = `bubble ${role}`
  if (role === 'assistant') node.innerHTML = renderMarkdown(text)
  else node.textContent = text
  return node
}

function renderMarkdown(text) {
  const lines = String(text).replaceAll('\r\n', '\n').split('\n')
  let html = ''
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (/^\s*$/.test(line)) {
      index += 1
      continue
    }
    if (/^```/.test(line)) {
      const language = /^```([A-Za-z0-9+#._-]*)/.exec(line)?.[1] ?? ''
      index += 1
      const code = []
      while (index < lines.length && !/^```\s*$/.test(lines[index])) {
        code.push(lines[index])
        index += 1
      }
      index += 1
      const label = language.length > 0
        ? `<span class="code-lang">${escapeHtml(language)}</span>`
        : ''
      html += `<div class="code-block">${label}<button class="code-copy" type="button" aria-label="${escapeHtml(t('复制代码'))}">${escapeHtml(t('复制'))}</button><pre><code>${escapeHtml(code.join('\n'))}</code></pre></div>`
      continue
    }
    const heading = /^(#{1,4})\s+(.*?)\s*#*\s*$/.exec(line)
    if (heading !== null) {
      const level = Math.min(6, heading[1].length + 2)
      html += `<h${level}>${renderInline(heading[2])}</h${level}>`
      index += 1
      continue
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      html += '<hr>'
      index += 1
      continue
    }
    if (isTableStart(lines, index)) {
      const header = splitTableRow(line)
      index += 2
      const body = []
      while (index < lines.length && lines[index].includes('|') && !/^\s*$/.test(lines[index]) && !/^```/.test(lines[index])) {
        body.push(splitTableRow(lines[index]))
        index += 1
      }
      const headHtml = header.map((cell) => `<th>${renderInline(cell)}</th>`).join('')
      const bodyHtml = body.map((cells) => `<tr>${cells.map((cell) => `<td>${renderInline(cell)}</td>`).join('')}</tr>`).join('')
      html += `<div class="table-wrap"><table><thead><tr>${headHtml}</tr></thead>${bodyHtml.length > 0 ? `<tbody>${bodyHtml}</tbody>` : ''}</table></div>`
      continue
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = []
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
        items.push(`<li>${renderInline(lines[index].replace(/^\s*[-*+]\s+/, ''))}</li>`)
        index += 1
      }
      html += `<ul>${items.join('')}</ul>`
      continue
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items = []
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index])) {
        items.push(`<li>${renderInline(lines[index].replace(/^\s*\d+[.)]\s+/, ''))}</li>`)
        index += 1
      }
      html += `<ol>${items.join('')}</ol>`
      continue
    }
    if (/^\s*>\s?/.test(line)) {
      const quote = []
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*>\s?/, ''))
        index += 1
      }
      html += `<blockquote>${renderInline(quote.join('\n'))}</blockquote>`
      continue
    }
    const paragraph = []
    while (index < lines.length && !/^\s*$/.test(lines[index]) && !blockStart(lines[index]) && !isTableStart(lines, index)) {
      paragraph.push(lines[index])
      index += 1
    }
    if (paragraph.length === 0) {
      paragraph.push(lines[index])
      index += 1
    }
    html += `<p>${renderInline(paragraph.join('\n'))}</p>`
  }
  return html
}

function isTableStart(lines, index) {
  if (index + 1 >= lines.length) return false
  const header = lines[index]
  const separator = lines[index + 1]
  if (!header.includes('|') || !separator.includes('|')) return false
  return /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(separator)
}

function splitTableRow(line) {
  let text = line.trim()
  if (text.startsWith('|')) text = text.slice(1)
  if (text.endsWith('|')) text = text.slice(0, -1)
  return text.split('|').map((cell) => cell.trim())
}

function blockStart(line) {
  return /^(?:```|#{1,4}\s|>\s?|\s*[-*+]\s+|\s*\d+[.)]\s+|\s*(?:-{3,}|\*{3,}|_{3,})\s*$)/.test(line)
}

function renderInline(text) {
  const codes = []
  return escapeHtml(text)
    .replace(/`([^`\n]+)`/g, (_match, code) => {
      const token = `\u0000CODE${codes.length}\u0000`
      codes.push(`<code>${code}</code>`)
      return token
    })
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
    .replace(/\n/g, '<br>')
    .replace(/\u0000CODE(\d+)\u0000/g, (_match, index) => codes[Number(index)] ?? '')
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText !== undefined) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Clipboard API needs a secure context; fall through to the legacy path.
  }
  const area = document.createElement('textarea')
  area.className = 'copy-area'
  area.value = text
  area.setAttribute('readonly', '')
  document.body.append(area)
  area.select()
  area.setSelectionRange(0, text.length)
  let copied = false
  try {
    copied = document.execCommand('copy')
  } catch {
    copied = false
  }
  area.remove()
  return copied
}

function archivedCount() {
  if (state.archivedLoadedAt > 0 && Number.isInteger(state.archivedTotal)) return state.archivedTotal
  const value = state.bootstrap?.archivedCount
  return Number.isInteger(value) && value >= 0 ? value : state.archived.length
}

function sessionTone(id) {
  let hash = 0
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) | 0
  return Math.abs(hash) % 6
}

function firstGlyph(title) {
  const value = String(title ?? '').trim()
  return Array.from(value)[0] ?? '·'
}

function mergeSessionRows(...lists) {
  const merged = new Map()
  for (const list of lists) {
    for (const row of Array.isArray(list) ? list : []) {
      if (row !== null && typeof row === 'object' && typeof row.id === 'string') merged.set(row.id, row)
    }
  }
  return [...merged.values()]
}

function activeSessions() {
  return mergeSessionRows(state.bootstrap?.sessions ?? [], state.activeExtra)
}

function normalizeWorkspacePath(value) {
  const path = String(value ?? '').trim().replace(/\/+$/, '')
  return path.length === 0 && String(value ?? '').startsWith('/') ? '/' : path
}

let workspaceIndexCache = { source: null, byId: new Map(), byPath: new Map() }

function workspaceIndex() {
  const source = state.bootstrap
  if (workspaceIndexCache.source === source) return workspaceIndexCache
  const byId = new Map()
  const byPath = new Map()
  const list = Array.isArray(source?.workspaces) ? source.workspaces : []
  for (const [index, workspace] of list.entries()) {
    if (workspace === null || typeof workspace !== 'object' || typeof workspace.id !== 'string') continue
    const entry = {
      id: workspace.id,
      title: typeof workspace.title === 'string' && workspace.title.length > 0
        ? workspace.title
        : String(workspace.path ?? workspace.id),
      path: typeof workspace.path === 'string' ? workspace.path : '',
      order: index,
    }
    byId.set(entry.id, entry)
    if (entry.path.length > 0) byPath.set(normalizeWorkspacePath(entry.path), entry)
  }
  workspaceIndexCache = { source, byId, byPath }
  return workspaceIndexCache
}

/**
 * Resolve the Workspace for one row. A payload carrying `workspaceId` (even
 * null) is authoritative. Older hosts omit the field entirely; those rows fall
 * back to an exact canonical-cwd match, which mirrors the registry's own
 * header validation and avoids an all-ungrouped list before a restart.
 */
function sessionWorkspace(session, index = workspaceIndex()) {
  if (Object.hasOwn(session, 'workspaceId')) {
    const id = session.workspaceId
    if (typeof id !== 'string' || id.length === 0) return null
    return index.byId.get(id) ?? {
      id,
      title: typeof session.workspaceTitle === 'string' && session.workspaceTitle.length > 0
        ? session.workspaceTitle
        : id,
      path: '',
      order: 10_000,
    }
  }
  const cwd = normalizeWorkspacePath(session.cwd)
  return cwd.length > 0 ? index.byPath.get(cwd) ?? null : null
}

function filterQuery() {
  return state.sessionFilter.trim()
}

function searching() {
  return filterQuery().length > 0
}

function archivedOnly() {
  return state.archivedFilter === 'only'
}

function archivedVisible() {
  return state.archivedFilter !== 'hide'
}

function searchScopes() {
  if (archivedOnly()) return ['archived']
  if (archivedVisible()) return ['active', 'archived']
  return ['active']
}

function listSessions() {
  if (searching()) return state.searchRows
  if (archivedOnly()) return state.archived
  const active = activeSessions()
  return archivedVisible() ? mergeSessionRows(active, state.archived) : active
}

function listTotal() {
  if (searching()) return state.searchTotal || state.searchRows.length
  const activeTotal = Number.isInteger(state.bootstrap?.activeTotal)
    ? state.bootstrap.activeTotal
    : activeSessions().length
  if (archivedOnly()) {
    return Number.isInteger(state.archivedTotal) ? state.archivedTotal : state.archived.length
  }
  if (archivedVisible()) {
    const archivedTotal = Number.isInteger(state.archivedTotal) ? state.archivedTotal : state.archived.length
    return activeTotal + archivedTotal
  }
  return activeTotal
}

function listHasMore() {
  if (searching()) return state.searchHasMore
  if (archivedOnly()) return state.archivedHasMore
  if (archivedVisible()) return state.activeHasMore || state.archivedHasMore
  return state.activeHasMore
}

function listLoading() {
  if (searching()) return state.searchLoading && state.searchRows.length === 0
  if (archivedOnly()) return state.archivedLoading && state.archived.length === 0
  return false
}

function listLoadingMore() {
  if (searching()) return state.searchLoading
  if (archivedOnly()) return state.archivedLoading
  if (archivedVisible()) return state.activeLoadingMore || state.archivedLoading
  return state.activeLoadingMore
}

function updateListMore() {
  const show = listHasMore() && !listLoading()
  el.listMore.hidden = !show
  if (!show) return
  el.loadMoreButton.disabled = listLoadingMore()
  el.loadMoreButton.textContent = listLoadingMore() ? t('加载中…') : t('加载更多')
  el.listMoreHint.textContent = t('已加载 {shown} / {total}', {
    shown: listSessions().length,
    total: listTotal(),
  })
}

function compareSessionRows(left, right) {
  const pinned = Number(right.pinned === true) - Number(left.pinned === true)
  if (pinned !== 0) return pinned
  if (state.listSort === 'title') {
    const byTitle = String(left.title ?? '').localeCompare(
      String(right.title ?? ''),
      currentLanguage() === 'zh' ? 'zh-CN' : 'en-US',
      { sensitivity: 'base', numeric: true },
    )
    if (byTitle !== 0) return byTitle
  } else if (state.listSort === 'created') {
    const byCreation = (right.createdAt ?? right.updatedAt ?? 0) - (left.createdAt ?? left.updatedAt ?? 0)
    if (byCreation !== 0) return byCreation
  }
  return (right.updatedAt ?? 0) - (left.updatedAt ?? 0)
    || String(left.id).localeCompare(String(right.id))
}

function sessionGroups(sessions) {
  const index = workspaceIndex()
  const groups = new Map()
  for (const session of sessions) {
    const workspace = sessionWorkspace(session, index)
    const key = workspace?.id ?? ''
    let group = groups.get(key)
    if (group === undefined) {
      group = {
        key,
        title: workspace?.title ?? t('未分组'),
        order: workspace?.order ?? 10_001,
        sessions: [],
      }
      groups.set(key, group)
    }
    group.sessions.push(session)
  }
  const result = [...groups.values()]
  for (const group of result) group.sessions.sort(compareSessionRows)
  result.sort((left, right) => left.order - right.order
    || left.title.localeCompare(right.title, currentLanguage() === 'zh' ? 'zh-CN' : 'en-US'))
  return result
}

function groupBaseline(group) {
  let required = GROUP_WATERLINE
  group.sessions.forEach((session, index) => {
    if ((session.running === true || Boolean(session.attention)) && index < 50) required = Math.max(required, index + 1)
  })
  return required
}

function groupWatermark(group) {
  return Math.max(groupBaseline(group), state.groupWatermarks.get(group.key) ?? 0)
}

function expandGroupWatermark(group) {
  const watermark = Math.min(group.sessions.length, groupWatermark(group) + GROUP_WATERLINE)
  if (watermark > groupBaseline(group)) state.groupWatermarks.set(group.key, watermark)
  else state.groupWatermarks.delete(group.key)
  rerenderListPreservingScroll()
}

function collapseGroupWatermark(group) {
  state.groupWatermarks.delete(group.key)
  rerenderListPreservingScroll()
}

function listViewSummary() {
  const group = state.listView === 'grouped' ? t('工作区') : t('平铺')
  const sort = state.listSort === 'title'
    ? t('标题')
    : state.listSort === 'created'
      ? t('创建时间')
      : t('最近更新')
  let value = `${group} · ${sort}`
  if (archivedOnly()) value += ` · ${t('仅归档')}`
  else if (archivedVisible()) value += ` · ${t('含归档')}`
  return value
}

function updateViewMenuState() {
  for (const button of el.viewMenu.querySelectorAll('[data-view-group]')) {
    const selected = button.dataset.viewGroup === state.listView
    button.classList.toggle('is-selected', selected)
    button.setAttribute('aria-checked', String(selected))
  }
  for (const button of el.viewMenu.querySelectorAll('[data-view-sort]')) {
    const selected = button.dataset.viewSort === state.listSort
    button.classList.toggle('is-selected', selected)
    button.setAttribute('aria-checked', String(selected))
  }
  for (const button of el.viewMenu.querySelectorAll('[data-view-archived]')) {
    const selected = button.dataset.viewArchived === state.archivedFilter
    button.classList.toggle('is-selected', selected)
    button.setAttribute('aria-checked', String(selected))
  }
  const archivedTotal = el.viewArchivedCount
  if (archivedTotal !== null) archivedTotal.textContent = archivedCount() > 0 ? String(archivedCount()) : ''
}

function openViewMenu() {
  if (state.appearanceOpen) closeAppearancePanel()
  state.viewMenuOpen = true
  updateViewMenuState()
  el.viewMenu.hidden = false
  el.viewMenuButton.setAttribute('aria-expanded', 'true')
}

function closeViewMenu() {
  if (!state.viewMenuOpen) return
  const hadFocus = el.viewMenu.contains(document.activeElement)
  state.viewMenuOpen = false
  el.viewMenu.hidden = true
  el.viewMenuButton.setAttribute('aria-expanded', 'false')
  if (hadFocus) el.viewMenuButton.focus()
}

function toggleViewMenu() {
  if (state.viewMenuOpen) closeViewMenu()
  else openViewMenu()
}

function updateListToolbar() {
  const show = searching() || (!listLoading() && (listTotal() > 0 || archivedCount() > 0))
  el.listToolbar.hidden = !show
  el.sessionSearchBar.hidden = !show
  if (!show) {
    closeViewMenu()
    return
  }
  const summary = listViewSummary()
  el.viewSummary.textContent = summary
  el.viewMenuButton.setAttribute('aria-label', t('列表视图选项：{value}', { value: summary }))
  el.viewMenuButton.title = t('列表视图选项：{value}', { value: summary })
  updateViewMenuState()
}

function rerenderListPreservingScroll() {
  const top = el.sessionList.scrollTop
  renderSessionList()
  el.sessionList.scrollTop = top
}

function toggleSessionGroup(key) {
  if (state.collapsedGroups.has(key)) state.collapsedGroups.delete(key)
  else state.collapsedGroups.add(key)
  saveCollapsedGroups()
  rerenderListPreservingScroll()
}

function setListView(view) {
  if (view !== 'grouped' && view !== 'flat') return
  if (state.listView !== view) {
    state.listView = view
    saveListView(view)
    el.sessionList.scrollTop = 0
    renderSessionList()
  }
  closeViewMenu()
}

function setListSort(sort) {
  if (sort !== 'recent' && sort !== 'created' && sort !== 'title') return
  if (state.listSort !== sort) {
    state.listSort = sort
    saveListSort(sort)
    el.sessionList.scrollTop = 0
    renderSessionList()
  }
  closeViewMenu()
}

function setArchivedFilter(filter) {
  if (filter !== 'hide' && filter !== 'show' && filter !== 'only') return
  closeViewMenu()
  if (state.archivedFilter === filter) return
  state.archivedFilter = filter
  saveArchivedFilter(filter)
  resetSearch()
  el.sessionList.scrollTop = 0
  renderSessionList()
  if (filter !== 'hide') void loadArchivedSessions(true)
}

function attentionLabel(kind) {
  if (kind === 'approval') return t('待审批')
  if (kind === 'question') return t('待回答')
  if (kind === 'blocked') return t('已阻塞')
  return ''
}

function sessionGroupHeader(group) {
  const collapsed = state.collapsedGroups.has(group.key)
  const containsCurrent = group.sessions.some((session) => session.id === state.sessionId)
  const row = document.createElement('div')
  row.className = `session-group-row${containsCurrent ? ' is-current' : ''}${collapsed ? ' is-collapsed' : ''}`
  const header = document.createElement('button')
  header.type = 'button'
  header.className = `session-group-header${containsCurrent ? ' is-current' : ''}${collapsed ? ' is-collapsed' : ''}`
  header.dataset.groupKey = group.key
  header.setAttribute('aria-expanded', String(!collapsed))
  header.setAttribute('aria-label', collapsed
    ? t('展开 {title}', { title: group.title })
    : t('折叠 {title}', { title: group.title }))
  header.addEventListener('click', () => toggleSessionGroup(group.key))
  const icon = document.createElement('span')
  icon.className = 'group-icon'
  icon.setAttribute('aria-hidden', 'true')
  const title = document.createElement('span')
  title.className = 'group-title'
  title.textContent = group.title
  const count = document.createElement('span')
  count.className = 'group-count'
  count.textContent = String(group.sessions.length)
  const chevron = document.createElement('span')
  chevron.className = 'group-chevron'
  chevron.setAttribute('aria-hidden', 'true')
  header.append(icon, title, count, chevron)
  row.append(header)
  if (group.key.length > 0 && !archivedOnly()) {
    const add = document.createElement('button')
    add.type = 'button'
    add.className = 'group-new'
    const label = t('在 {title} 中新建会话', { title: group.title })
    add.setAttribute('aria-label', label)
    add.title = label
    add.innerHTML = '<svg class="ui-icon ui-icon-sm" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
    add.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      void newSession({ workspaceId: group.key })
    })
    row.append(add)
  }
  return row
}

function groupMoreButton(group) {
  const watermark = groupWatermark(group)
  const remaining = group.sessions.length - watermark
  const baseline = groupBaseline(group)
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'group-more'
  button.textContent = remaining > 0
    ? t('展开其余 {count}', { count: remaining })
    : t('收起')
  button.setAttribute('aria-expanded', String(remaining === 0))
  button.addEventListener('click', () => {
    if (remaining > 0) expandGroupWatermark(group)
    else if (watermark > baseline) collapseGroupWatermark(group)
  })
  return button
}

function renderAttentionSection(sessions) {
  const section = document.createElement('div')
  section.className = 'attention-section'
  const head = document.createElement('div')
  head.className = 'attention-section-header'
  const dot = document.createElement('span')
  dot.className = 'attention-section-dot'
  dot.setAttribute('aria-hidden', 'true')
  const label = document.createElement('span')
  label.className = 'attention-section-title'
  label.textContent = t('需要处理')
  const count = document.createElement('span')
  count.className = 'group-count'
  count.textContent = String(sessions.length)
  head.append(dot, label, count)
  section.append(head)
  for (const session of sessions) {
    section.append(sessionRow(session, { showWorkspace: true }))
  }
  return section
}

function renderSessionList() {
  updateListToolbar()
  const sessions = listSessions()
  const total = listTotal()
  const query = filterQuery()
  const loading = listLoading()
  const grouped = state.listView === 'grouped' && query.length === 0
  el.sessionList.classList.toggle('is-grouped', grouped)
  el.sessionList.replaceChildren()
  if (loading) {
    el.sheetSubtitle.textContent = query.length > 0 ? t('搜索中…') : t('加载已归档会话…')
    for (let index = 0; index < 4; index += 1) {
      const row = document.createElement('div')
      row.className = 'session-skeleton'
      const avatar = document.createElement('span')
      avatar.className = 'skeleton-avatar'
      const lines = document.createElement('span')
      lines.className = 'skeleton-lines'
      lines.append(document.createElement('span'), document.createElement('span'))
      row.append(avatar, lines)
      el.sessionList.append(row)
    }
    updateListMore()
    return
  }
  if (query.length > 0) {
    el.sheetSubtitle.textContent = state.searchLoading ? t('搜索中…') : t('匹配 {total} 个', { total })
  } else if (archivedOnly()) {
    el.sheetSubtitle.textContent = t('{total} 个已归档会话', { total })
  } else if (archivedVisible()) {
    el.sheetSubtitle.textContent = t('{total} 个会话 · 含归档', { total })
  } else {
    el.sheetSubtitle.textContent = total === 0
      ? t('暂无会话')
      : total > sessions.length
        ? t('共 {total} 个 · 已显示 {shown}', { total, shown: sessions.length })
        : t('最近 {total} 个', { total })
  }
  if (sessions.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'session-empty'
    empty.textContent = query.length > 0
      ? t('没有匹配的会话。')
      : archivedOnly()
        ? t('还没有归档的会话。')
        : archivedCount() > 0
          ? t('没有活跃会话。打开视图选项查看归档。')
          : t('还没有会话。点「新建」开始。')
    el.sessionList.append(empty)
    updateListMore()
    return
  }
  if (query.length === 0 && !archivedOnly()) {
    const attentionRows = sessions
      .filter((session) => typeof session.attention === 'string' && session.attention.length > 0)
      .sort(compareSessionRows)
    if (attentionRows.length > 0) {
      el.sessionList.append(renderAttentionSection(attentionRows))
    }
  }
  if (grouped) {
    for (const group of sessionGroups(sessions)) {
      el.sessionList.append(sessionGroupHeader(group))
      if (state.collapsedGroups.has(group.key)) continue
      const watermark = groupWatermark(group)
      const visible = group.sessions.slice(0, watermark)
      for (const session of visible) el.sessionList.append(sessionRow(session, { showWorkspace: false }))
      if (group.sessions.length > watermark || watermark > groupBaseline(group)) {
        el.sessionList.append(groupMoreButton(group))
      }
    }
    if (!archivedOnly() && Number.isInteger(state.bootstrap?.archivedCount)) {
      const addWs = document.createElement('button')
      addWs.type = 'button'
      addWs.className = 'workspace-add-button'
      addWs.innerHTML = '<svg class="ui-icon ui-icon-sm" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
      const label = document.createElement('span')
      label.textContent = t('添加工作区')
      addWs.append(label)
      addWs.addEventListener('click', () => void createWorkspace())
      el.sessionList.append(addWs)
    }
  } else {
    for (const session of [...sessions].sort(compareSessionRows)) {
      el.sessionList.append(sessionRow(session, { showWorkspace: true }))
    }
  }
  updateListMore()
}

function sessionRow(session, options = {}) {
  const archived = session.archived === true || archivedOnly()
  const attention = typeof session.attention === 'string' && session.attention.length > 0 ? session.attention : ''
  const displayTitle = sessionDisplayTitle(session)
  const row = document.createElement('div')
  row.className = `session-row${session.id === state.sessionId ? ' active' : ''}${session.pinned === true ? ' pinned' : ''}${archived ? ' archived' : ''}${attention ? ' needs-attention' : ''}`
  row.dataset.id = session.id

  const open = document.createElement('button')
  open.type = 'button'
  open.className = 'session-open'
  open.setAttribute('aria-label', t('打开会话 {title}', { title: displayTitle }))
  open.addEventListener('click', () => openSession(session.id))

  const indicator = document.createElement('span')
  indicator.className = `session-indicator${session.running ? ' running' : attention ? ' attention' : ''}`
  indicator.setAttribute('aria-hidden', 'true')

  const body = document.createElement('span')
  body.className = 'session-body'
  const titleRow = document.createElement('span')
  titleRow.className = 'session-title-row'
  const name = document.createElement('span')
  name.className = 'session-name'
  name.textContent = displayTitle
  name.title = displayTitle
  titleRow.append(name)
  if (attention) {
    const badge = document.createElement('span')
    badge.className = 'session-attention-badge'
    badge.dataset.attention = attention
    badge.textContent = attentionLabel(attention)
    titleRow.append(badge)
  }
  const time = document.createElement('span')
  time.className = 'session-time'
  time.textContent = relativeTime(session.updatedAt)
  titleRow.append(time)

  const meta = document.createElement('span')
  meta.className = 'session-meta'
  const bits = []
  const workspace = sessionWorkspace(session)
  if (options.showWorkspace === true) {
    if (workspace !== null) bits.push(workspace.title)
    else if (session.cwd) bits.push(shortPath(session.cwd))
    else bits.push(t('未分组'))
  } else if (workspace === null && session.cwd) {
    bits.push(shortPath(session.cwd))
  }
  if (session.pinned === true) bits.push(t('置顶'))
  if (archived) bits.push(t('已归档'))
  else if (session.running) bits.push(t('运行中'))
  meta.textContent = bits.join(' · ')
  body.append(titleRow, meta)
  open.append(indicator, body)

  const more = document.createElement('button')
  more.type = 'button'
  more.className = 'session-more'
  more.textContent = '⋯'
  more.setAttribute('aria-label', t('会话设置'))
  more.setAttribute('aria-haspopup', 'dialog')
  more.addEventListener('click', (event) => {
    event.preventDefault()
    event.stopPropagation()
    void openSessionActions(session)
  })

  row.append(open)
  if (Number.isInteger(state.bootstrap?.archivedCount)) row.append(more)
  return row
}

function resetSearch() {
  if (state.searchTimer !== null) {
    clearTimeout(state.searchTimer)
    state.searchTimer = null
  }
  state.searchToken += 1
  state.sessionFilter = ''
  el.sessionSearch.value = ''
  state.searchRows = []
  state.searchTotal = 0
  state.searchHasMore = false
  state.searchLoading = false
  state.searchQuery = ''
  state.searchScope = ''
  state.searchOffsets = { active: 0, archived: 0 }
}

function searchHaystack(row) {
  const workspace = sessionWorkspace(row)
  return `${row.title ?? ''}\n${row.cwd ?? ''}\n${workspace?.title ?? ''}`.toLowerCase()
}

function searchSource() {
  if (archivedOnly()) return state.archived
  const active = activeSessions()
  return archivedVisible() ? mergeSessionRows(active, state.archived) : active
}

function onSearchInput() {
  const value = el.sessionSearch.value
  state.sessionFilter = value
  const query = value.trim()
  if (state.searchTimer !== null) {
    clearTimeout(state.searchTimer)
    state.searchTimer = null
  }
  state.searchToken += 1
  if (query.length === 0) {
    state.searchRows = []
    state.searchTotal = 0
    state.searchHasMore = false
    state.searchLoading = false
    state.searchQuery = ''
    state.searchScope = ''
    state.searchOffsets = { active: 0, archived: 0 }
    renderSessionList()
    return
  }
  state.searchQuery = query
  state.searchScope = searchScopes().join('+')
  state.searchOffsets = { active: 0, archived: 0 }
  state.searchRows = []
  state.searchTotal = 0
  state.searchHasMore = false
  state.searchLoading = true
  renderSessionList()
  state.searchTimer = setTimeout(() => {
    state.searchTimer = null
    void runSearch(false)
  }, 280)
}

async function runSearch(append) {
  const query = filterQuery()
  if (query.length === 0) return
  if (!state.pagedSearch) {
    const lowered = query.toLowerCase()
    state.searchRows = searchSource().filter((row) => searchHaystack(row).includes(lowered))
    state.searchTotal = state.searchRows.length
    state.searchHasMore = false
    state.searchLoading = false
    renderSessionList()
    return
  }
  if (append && (!state.searchHasMore || state.searchLoading)) return
  const scopes = searchScopes()
  const token = ++state.searchToken
  state.searchLoading = true
  state.searchQuery = query
  state.searchScope = scopes.join('+')
  if (!append) {
    state.searchRows = []
    state.searchTotal = 0
    state.searchHasMore = false
    state.searchOffsets = { active: 0, archived: 0 }
  }
  renderSessionList()
  const offsets = { ...state.searchOffsets }
  try {
    const pages = await Promise.all(scopes.map((scope) =>
      api(`${API.sessions}?scope=${scope}&offset=${offsets[scope] ?? 0}&q=${encodeURIComponent(query)}`)))
    if (token !== state.searchToken) return
    const rows = []
    let total = 0
    let hasMore = false
    let archivedCount = null
    for (const [index, data] of pages.entries()) {
      const scope = scopes[index]
      const page = Array.isArray(data.sessions) ? data.sessions : []
      rows.push(...page)
      state.searchOffsets[scope] = (offsets[scope] ?? 0) + page.length
      total += Number.isInteger(data.total) ? data.total : page.length
      hasMore = hasMore || data.hasMore === true
      if (Number.isInteger(data.archivedCount)) archivedCount = data.archivedCount
    }
    // Hosts released before Workspace-aware search only match title/cwd.
    // Supplement the page with rows this view already knows whose folder
    // label matches, so folder search still works before a restart.
    const lowered = query.toLowerCase()
    const localMatches = searchSource().filter((row) => searchHaystack(row).includes(lowered))
    state.searchRows = mergeSessionRows(append ? state.searchRows : [], rows, localMatches)
    state.searchTotal = Math.max(total, state.searchRows.length)
    state.searchHasMore = hasMore
    if (archivedCount !== null && state.bootstrap !== null) {
      state.bootstrap.archivedCount = archivedCount
    }
  } catch (error) {
    if (token !== state.searchToken) return
    if (error instanceof ApiError && error.code === 'http-404') {
      // Older backends lack the paged endpoint; keep search useful over the rows
      // this view has already loaded instead of failing outright.
      const lowered = query.toLowerCase()
      state.searchRows = searchSource().filter((row) => searchHaystack(row).includes(lowered))
      state.searchTotal = state.searchRows.length
      state.searchHasMore = false
    } else {
      handleError(error)
    }
  } finally {
    if (token === state.searchToken) {
      state.searchLoading = false
      renderSessionList()
    }
  }
}

async function loadArchivedSessions(force = false, options = {}) {
  const append = options.append === true
  if (state.archivedLoading) return
  if (append && !state.archivedHasMore) return
  if (!append && !force && state.archivedLoadedAt > 0 && Date.now() - state.archivedLoadedAt < 30_000) return
  state.archivedLoading = true
  const token = ++state.archivedToken
  if (!append) state.archivedLoadedAt = 0
  renderSessionList()
  try {
    const offset = append ? state.archived.length : 0
    const data = await api(`${API.archived}?offset=${offset}`)
    if (token !== state.archivedToken) return
    const rows = Array.isArray(data.sessions) ? data.sessions : []
    state.archived = append ? mergeSessionRows(state.archived, rows) : rows
    state.archivedTotal = Number.isInteger(data.total) ? data.total : state.archived.length
    state.archivedHasMore = data.hasMore === true
    if (Number.isInteger(data.archivedCount) && state.bootstrap !== null) {
      state.bootstrap.archivedCount = data.archivedCount
    }
    state.archivedLoadedAt = Date.now()
  } catch (error) {
    if (token === state.archivedToken) handleError(error)
  } finally {
    if (token === state.archivedToken) {
      state.archivedLoading = false
      renderSessionList()
    }
  }
}

async function loadActiveMore() {
  if (state.activeLoadingMore || !state.activeHasMore) return
  state.activeLoadingMore = true
  const token = ++state.activeToken
  renderSessionList()
  try {
    const offset = activeSessions().length
    const data = await api(`${API.sessions}?scope=active&offset=${offset}`)
    if (token !== state.activeToken) return
    const rows = Array.isArray(data.sessions) ? data.sessions : []
    state.activeExtra = mergeSessionRows(state.activeExtra, rows)
    state.activeTotal = Number.isInteger(data.total) ? data.total : offset + rows.length
    state.activeHasMore = data.hasMore === true
  } catch (error) {
    if (token === state.activeToken) handleError(error)
  } finally {
    if (token === state.activeToken) {
      state.activeLoadingMore = false
      renderSessionList()
    }
  }
}

function loadMoreSessions() {
  if (searching()) void runSearch(true)
  else if (archivedOnly()) void loadArchivedSessions(true, { append: true })
  else if (archivedVisible()) {
    if (state.activeHasMore) void loadActiveMore()
    else void loadArchivedSessions(true, { append: true })
  } else void loadActiveMore()
}

async function openSessionActions(session) {
  const archived = session.archived === true || archivedOnly()
  const action = await showDialog({
    title: t('会话设置'),
    message: session.title,
    vertical: true,
    actions: [
      { label: t('运行信息'), value: 'insights' },
      { label: t('权限模式'), value: 'permissions' },
      { label: t('重命名'), value: 'rename' },
      { label: t('分叉会话'), value: 'fork' },
      { label: t('复制 Markdown'), value: 'copy' },
      { label: t('导出 ZIP'), value: 'export' },
      ...archived
        ? []
        : [{ label: session.pinned === true ? t('取消置顶') : t('置顶会话'), value: 'pin' }],
      archived
        ? { label: t('恢复到活跃会话'), value: 'unarchive' }
        : { label: t('归档会话'), value: 'archive', danger: true },
      { label: t('取消'), value: null, cancel: true },
    ],
  })
  if (action === 'insights') await showInsights(session.id)
  else if (action === 'permissions') await changePermissions(session)
  else if (action === 'rename') await renameSession(session)
  else if (action === 'fork') await forkSession(session)
  else if (action === 'copy') await copyMarkdown(session)
  else if (action === 'export') downloadExport(session)
  else if (action === 'pin') await togglePin(session)
  else if (action === 'archive') await archiveSession(session)
  else if (action === 'unarchive') await unarchiveSession(session)
}

async function renameSession(session) {
  const value = await showDialog({
    title: t('重命名会话'),
    message: t('标题会立即同步到完整页面。'),
    input: true,
    value: session.title,
    placeholder: t('输入新的会话标题'),
    confirmText: t('保存'),
    cancelText: t('取消'),
  })
  if (value === null) return
  const title = value.trim()
  if (title.length === 0 || title === session.title) return
  try {
    const data = await post(API.rename, { sessionId: session.id, title })
    const accepted = typeof data.title === 'string' ? data.title : title
    session.title = accepted
    const active = state.bootstrap?.sessions.find((row) => row.id === session.id)
    if (active !== undefined) active.title = accepted
    const archived = state.archived.find((row) => row.id === session.id)
    if (archived !== undefined) archived.title = accepted
    if (state.session?.id === session.id) {
      state.session.title = accepted
      el.title.textContent = accepted
      updateTitlePopover(state.session)
    }
    if (state.bootstrap !== null) cacheBootstrap(state.bootstrap)
    renderSessionList()
    showBanner(t('已重命名'), false, 'ok')
  } catch (error) {
    handleError(error)
  }
}

async function forkSession(session) {
  showBanner(t('正在分叉会话…'), true)
  try {
    const data = await post(API.fork, { sessionId: session.id })
    await loadBootstrap(true)
    if (typeof data.sessionId === 'string' && data.sessionId.length > 0) openSession(data.sessionId)
    clearBanner()
    showBanner(t('已分叉为新会话'), false, 'ok')
  } catch (error) {
    clearBanner()
    handleError(error)
  }
}

async function copyMarkdown(session) {
  showBanner(t('正在准备 Markdown…'), true)
  try {
    const response = await fetch(`/api/session.markdown?sessionId=${encodeURIComponent(session.id)}`, {
      headers: { accept: 'text/markdown' },
    })
    if (!response.ok) {
      throw new Error(response.status === 404 ? t('会话不存在') : t('宿主未启用 Markdown 导出'))
    }
    const copied = await copyText(await response.text())
    clearBanner()
    showBanner(copied ? t('已复制 Markdown') : t('复制失败'), false, copied ? 'ok' : undefined)
  } catch (error) {
    clearBanner()
    handleError(error)
  }
}

function downloadExport(session) {
  const url = `/api/session.export?sessionId=${encodeURIComponent(session.id)}&includeDescendants=true`
  const link = document.createElement('a')
  link.href = url
  link.download = `dsh-session-${session.id}.zip`
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  showBanner(t('已开始导出会话'), false, 'ok')
}

function compareSessions(left, right) {
  return Number(right.pinned === true) - Number(left.pinned === true) ||
    (right.updatedAt ?? 0) - (left.updatedAt ?? 0)
}

async function togglePin(session) {
  const pinned = session.pinned !== true
  try {
    await post(API.pin, { sessionId: session.id, pinned })
    session.pinned = pinned
    const active = state.bootstrap?.sessions.find((row) => row.id === session.id)
    if (active !== undefined) active.pinned = pinned
    if (state.session?.id === session.id) state.session.pinned = pinned
    if (state.bootstrap !== null) {
      state.bootstrap.sessions.sort(compareSessions)
      cacheBootstrap(state.bootstrap)
    }
    renderSessionList()
    showBanner(pinned ? t('已置顶') : t('已取消置顶'), false, 'ok')
  } catch (error) {
    handleError(error)
  }
}

async function archiveSession(session) {
  const confirmed = await showDialog({
    title: t('归档会话'),
    message: session.running
      ? t('该会话正在运行。归档会先停止当前回合，之后可在「仅归档」中恢复。')
      : t('归档后可在「仅归档」中随时恢复。'),
    confirmText: t('归档'),
    cancelText: t('取消'),
    danger: true,
  })
  if (confirmed !== true) return
  try {
    await post(API.archive, {
      sessionId: session.id,
      ...session.running === true ? { stopActivity: true } : {},
    })
    await afterArchiveChange(session.id)
    showBanner(t('已归档'), false, 'ok')
  } catch (error) {
    if (error instanceof ApiError && error.code === 'workspace/session-active') {
      const stop = await showDialog({
        title: t('会话正在运行'),
        message: t('归档会停止当前回合和它启动的后台任务。继续吗？'),
        confirmText: t('停止并归档'),
        cancelText: t('取消'),
        danger: true,
      })
      if (stop !== true) return
      try {
        await post(API.archive, { sessionId: session.id, stopActivity: true })
        await afterArchiveChange(session.id)
        showBanner(t('已归档'), false, 'ok')
      } catch (next) {
        handleError(next)
      }
      return
    }
    handleError(error)
  }
}

async function unarchiveSession(session) {
  try {
    await post(API.unarchive, { sessionId: session.id })
    state.archived = state.archived.filter((row) => row.id !== session.id)
    state.archivedTotal = Math.max(0, state.archivedTotal - 1)
    state.archivedLoadedAt = Date.now()
    await loadBootstrap(true)
    if (archivedVisible()) {
      if (searching()) await runSearch(false)
      else if (archivedOnly()) {
        if (state.archived.length === 0) setArchivedFilter('hide')
        else await loadArchivedSessions(true)
      }
    }
    if (state.sessionId === session.id) void loadSession()
    renderSessionList()
    showBanner(t('已恢复'), false, 'ok')
  } catch (error) {
    handleError(error)
  }
}

async function afterArchiveChange(archivedId) {
  state.archivedLoadedAt = 0
  state.archived = state.archived.filter((row) => row.id !== archivedId)
  state.archivedTotal += 1
  state.searchRows = state.searchRows.filter((row) => row.id !== archivedId)
  state.searchHasMore = false
  const currentRemoved = state.sessionId === archivedId
  const refreshed = await loadBootstrap(true)
  if (currentRemoved && state.bootstrap !== null) {
    // Even if the refresh failed, do not reopen the session we just archived.
    state.bootstrap.sessions = state.bootstrap.sessions.filter((row) => row.id !== archivedId)
    if (refreshed === null) {
      state.bootstrap.archivedCount = (Number.isInteger(state.bootstrap.archivedCount) ? state.bootstrap.archivedCount : 0) + 1
    }
  }
  if (archivedVisible()) {
    if (searching()) await runSearch(false)
    else await loadArchivedSessions(true)
  }
  if (currentRemoved) {
    saveCurrentDraft()
    clearSession()
    const next = state.bootstrap?.sessions?.[0]
    if (next !== undefined) openSession(next.id)
    else renderEmpty(t('没有活跃会话。打开视图选项查看已归档会话。'))
  }
  renderSessionList()
}

function clearSession() {
  state.pollToken += 1
  if (state.timer !== null) {
    clearTimeout(state.timer)
    state.timer = null
  }
  closeTitlePopover()
  state.sessionId = null
  state.session = null
  state.sessionCursor = null
  state.history = []
  state.historyCursor = null
  state.historyHasMore = true
  state.historyInitialized = false
  state.queueEditingId = null
  state.queueDraft = ''
  state.queueSignature = ''
  state.queueExpanded = false
  resetActivityTrail()
  state.commands = null
  state.commandsSessionId = null
  state.messageSignature = ''
  try {
    localStorage.removeItem(STORAGE.session)
  } catch {
    // Non-fatal.
  }
  restoreDraft()
  renderIdle()
}

function showDialog(options) {
  return new Promise((resolve) => {
    if (state.dialogResolve !== null) closeDialog(null)
    state.dialogResolve = resolve
    state.dialogLastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    el.dialogTitle.textContent = options.title ?? ''
    const message = options.message ?? ''
    el.dialogMessage.textContent = message
    el.dialogMessage.dataset.kind = options.detail === true ? 'details' : 'text'
    el.dialogMessage.hidden = message.length === 0
    const hasInput = options.input === true
    el.dialogInput.hidden = !hasInput
    el.dialogInput.value = hasInput ? String(options.value ?? '') : ''
    el.dialogInput.placeholder = options.placeholder ?? ''
    el.dialogActions.replaceChildren()
    const actions = Array.isArray(options.actions) ? options.actions : [
      { label: options.cancelText ?? t('取消'), value: null, cancel: true },
      { label: options.confirmText ?? t('确定'), value: true, primary: true, danger: options.danger === true },
    ]
    const vertical = Array.isArray(options.actions) || options.vertical === true
    el.dialogActions.dataset.layout = vertical ? 'stack' : 'row'
    for (const action of actions) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = `dialog-action${action.primary ? ' primary' : ''}${action.danger ? ' danger' : ''}${action.cancel ? ' cancel' : ''}`
      button.textContent = action.label
      button.addEventListener('click', () => {
        const value = action.cancel === true || action.value === null
          ? null
          : hasInput
            ? el.dialogInput.value
            : action.value
        closeDialog(value)
      })
      el.dialogActions.append(button)
    }
    el.dialog.hidden = false
    document.body.classList.add('dialog-open')
    requestAnimationFrame(() => {
      if (hasInput) {
        el.dialogInput.focus()
        el.dialogInput.select()
      } else {
        el.dialogActions.querySelector('button')?.focus()
      }
    })
  })
}

function closeDialog(value) {
  if (state.dialogResolve === null) return
  const resolve = state.dialogResolve
  state.dialogResolve = null
  el.dialog.hidden = true
  document.body.classList.remove('dialog-open')
  const previous = state.dialogLastFocus
  state.dialogLastFocus = null
  if (previous !== null) previous.focus({ preventScroll: true })
  resolve(value)
}


function renderModelOptions() {
  const models = state.bootstrap?.models
  if (!models || !Array.isArray(models.groups)) return
  const signature = models.groups.map((group) => `${group.id}:${group.models.map((model) => model.id).join(',')}`).join('|')
  if (signature === state.modelSignature) return
  state.modelSignature = signature
  el.modelSelect.replaceChildren()
  for (const group of models.groups) {
    const optgroup = document.createElement('optgroup')
    optgroup.label = group.name || group.id
    for (const model of group.models) {
      const option = document.createElement('option')
      option.value = `${group.id}\u0000${model.id}`
      option.textContent = model.name || model.id
      optgroup.append(option)
    }
    if (optgroup.children.length > 0) el.modelSelect.append(optgroup)
  }
  if (el.modelSelect.children.length === 0) {
    const option = document.createElement('option')
    option.value = ''
    option.textContent = t('无可用模型')
    el.modelSelect.append(option)
  }
}

function syncNewOptionsToggle() {
  const hasOptions = !el.presetBar.hidden || !el.workspaceBar.hidden
  if (el.newOptionsToggle !== null) el.newOptionsToggle.hidden = !hasOptions
  if (!hasOptions && el.newSessionOptions !== null) {
    el.newSessionOptions.hidden = true
    el.newOptionsToggle?.setAttribute('aria-expanded', 'false')
  }
}

function renderPresets() {
  const presets = Array.isArray(state.bootstrap?.presets) ? state.bootstrap.presets : []
  const usable = presets.filter((preset) => typeof preset.id === 'string' && preset.id.length > 0)
  if (usable.length <= 1) {
    el.presetBar.hidden = true
    el.presetSelect.replaceChildren()
    el.presetSelect.dataset.signature = ''
    syncNewOptionsToggle()
    return
  }
  el.presetBar.hidden = false
  syncNewOptionsToggle()
  const signature = usable.map((preset) => `${preset.id}:${preset.name ?? ''}:${preset.broken ?? ''}`).join('|')
  if (el.presetSelect.dataset.signature !== signature) {
    el.presetSelect.dataset.signature = signature
    el.presetSelect.replaceChildren()
    for (const preset of usable) {
      const option = document.createElement('option')
      option.value = preset.id
      const broken = typeof preset.broken === 'string' && preset.broken.length > 0
      const name = preset.name || preset.id
      option.textContent = `${preset.isDefault ? t('{name}（默认）', { name }) : name}${broken ? t('（不可用）') : ''}`
      option.disabled = broken
      el.presetSelect.append(option)
    }
  }
  const saved = savedPresetId()
  const fallback = usable.find((preset) => preset.isDefault === true)?.id ?? usable[0].id
  const selected = usable.some((preset) => preset.id === saved) ? saved : fallback
  if (el.presetSelect.value !== selected) el.presetSelect.value = selected
}

function renderWorkspaces() {
  const workspaces = Array.isArray(state.bootstrap?.workspaces) ? state.bootstrap.workspaces : []
  const usable = workspaces.filter((workspace) => typeof workspace.id === 'string' && workspace.id.length > 0)
  if (usable.length === 0) {
    el.workspaceBar.hidden = true
    el.workspaceSelect.replaceChildren()
    el.workspaceSelect.dataset.signature = ''
    syncNewOptionsToggle()
    return
  }
  el.workspaceBar.hidden = false
  syncNewOptionsToggle()
  const signature = usable.map((workspace) => `${workspace.id}:${workspace.title ?? ''}:${workspace.path ?? ''}`).join('|')
  const previous = el.workspaceSelect.value
  if (el.workspaceSelect.dataset.signature !== signature) {
    el.workspaceSelect.dataset.signature = signature
    el.workspaceSelect.replaceChildren()
    const auto = document.createElement('option')
    auto.value = ''
    auto.textContent = t('自动（默认位置）')
    el.workspaceSelect.append(auto)
    for (const workspace of usable) {
      const option = document.createElement('option')
      option.value = workspace.id
      option.textContent = workspace.title || workspace.path || workspace.id
      if (typeof workspace.path === 'string') option.title = workspace.path
      el.workspaceSelect.append(option)
    }
    const custom = document.createElement('option')
    custom.value = '__custom__'
    custom.textContent = t('自定义目录…')
    el.workspaceSelect.append(custom)
  }
  const selected = usable.some((workspace) => workspace.id === previous) ? previous : ''
  if (el.workspaceSelect.value !== selected) el.workspaceSelect.value = selected
}

function syncModelSelect(model) {
  if (!model || typeof model.provider !== 'string' || typeof model.model !== 'string') return
  const value = `${model.provider}\u0000${model.model}`
  const existing = [...el.modelSelect.options].some((option) => option.value === value)
  if (!existing) {
    const option = document.createElement('option')
    option.value = value
    option.textContent = `${model.provider}/${model.model}`
    el.modelSelect.append(option)
  }
  if (el.modelSelect.value !== value) el.modelSelect.value = value
}

function catalogModel(provider, model) {
  const groups = state.bootstrap?.models?.groups
  if (!Array.isArray(groups)) return null
  for (const group of groups) {
    if (group.id !== provider) continue
    for (const item of Array.isArray(group.models) ? group.models : []) {
      if (item.id === model) return item
    }
  }
  return null
}

function syncEffort(model) {
  const descriptor = model ? catalogModel(model.provider, model.model) : null
  const reasoning = descriptor?.reasoning
  const efforts = Array.isArray(reasoning?.efforts) ? reasoning.efforts : []
  if (efforts.length === 0) {
    el.effortSelect.hidden = true
    if (el.effortSelect.dataset.signature !== '') {
      el.effortSelect.replaceChildren()
      el.effortSelect.dataset.signature = ''
    }
    return
  }
  el.effortSelect.hidden = false
  el.effortSelect.title = t('思考强度')
  const signature = efforts.map((effort) => `${effort.id}:${effort.name}`).join('|')
  if (el.effortSelect.dataset.signature !== signature) {
    el.effortSelect.dataset.signature = signature
    el.effortSelect.replaceChildren()
    for (const effort of efforts) {
      const option = document.createElement('option')
      option.value = effort.id
      option.textContent = effort.name || effort.id
      el.effortSelect.append(option)
    }
  }
  const current = typeof model?.reasoningEffort === 'string'
    ? model.reasoningEffort
    : typeof reasoning.defaultEffort === 'string'
      ? reasoning.defaultEffort
      : efforts[0].id
  if (el.effortSelect.value !== current) el.effortSelect.value = current
}

async function selectModel() {
  const session = state.session
  const value = el.modelSelect.value
  if (session === null || value === '') return
  const [provider, model] = value.split('\u0000')
  if (!provider || !model) return
  const effort = el.effortSelect.hidden ? undefined : el.effortSelect.value || undefined
  const unchanged = session.model &&
    session.model.provider === provider &&
    session.model.model === model &&
    (session.model.reasoningEffort ?? undefined) === effort
  if (unchanged) return
  el.modelStatus.textContent = t('切换中…')
  try {
    const data = await post(API.model, {
      sessionId: session.id,
      provider,
      model,
      ...(effort === undefined ? {} : { reasoningEffort: effort }),
    })
    session.model = data.selected ?? { provider, model, ...(effort === undefined ? {} : { reasoningEffort: effort }) }
    renderSession()
    el.modelStatus.textContent = t('已切换')
    setTimeout(() => {
      if (el.modelStatus.textContent === t('已切换')) el.modelStatus.textContent = ''
    }, 2500)
  } catch (error) {
    el.modelStatus.textContent = ''
    showBanner(error instanceof Error ? error.message : String(error))
    if (session.model) {
      syncModelSelect(session.model)
      syncEffort(session.model)
    }
  }
}

async function refreshModels() {
  if (state.modelRefreshing) return
  state.modelRefreshing = true
  el.modelRefresh.disabled = true
  el.modelStatus.textContent = t('刷新中…')
  try {
    const data = await loadBootstrap(true)
    if (data === null) {
      el.modelStatus.textContent = ''
      return
    }
    el.modelStatus.textContent = t('已刷新')
    setTimeout(() => {
      if (el.modelStatus.textContent === t('已刷新')) el.modelStatus.textContent = ''
    }, 2200)
  } finally {
    state.modelRefreshing = false
    el.modelRefresh.disabled = false
  }
}

function hideCommandMenu() {
  state.commandMenuToken += 1
  el.commandMenu.hidden = true
  el.commandMenuList.replaceChildren()
}

function showCommandMenu(commands) {
  el.commandMenuList.replaceChildren()
  if (commands.length === 0) {
    el.commandMenu.hidden = true
    return
  }
  for (const command of commands) {
    const row = document.createElement('button')
    row.type = 'button'
    row.className = 'command-item'
    const name = document.createElement('span')
    name.className = 'command-name'
    name.textContent = `/${command.name}`
    const detail = document.createElement('span')
    detail.className = 'command-desc'
    detail.textContent = command.description || command.hint || ''
    row.append(name, detail)
    row.addEventListener('pointerdown', (event) => {
      event.preventDefault()
      el.prompt.value = `/${command.name} `
      el.prompt.focus()
      resizePrompt()
      hideCommandMenu()
    })
    el.commandMenuList.append(row)
  }
  el.commandMenu.hidden = false
}

async function ensureCommands(force = false) {
  const id = state.sessionId
  if (id === null) return []
  if (
    !force &&
    state.commands !== null &&
    state.commandsSessionId === id &&
    Date.now() - state.commandsAt < 60_000
  ) return state.commands
  try {
    const data = await api(`${API.commands}?id=${encodeURIComponent(id)}${force ? '&refresh=1' : ''}`)
    if (state.sessionId !== id) return []
    state.commands = Array.isArray(data.commands) ? data.commands : []
    state.commandsSessionId = id
    state.commandsAt = Date.now()
    return state.commands
  } catch (error) {
    if (isAuthError(error)) handleError(error)
    return []
  }
}

async function updateCommandMenu() {
  const match = /^\/([a-z0-9-]*)$/.exec(el.prompt.value)
  if (match === null) {
    hideCommandMenu()
    return
  }
  const token = ++state.commandMenuToken
  const commands = await ensureCommands()
  if (token !== state.commandMenuToken) return
  const prefix = match[1]
  showCommandMenu(commands.filter((command) => command.name.startsWith(prefix)).slice(0, 8))
}

async function runCommandLine(line) {
  const result = await post(API.command, { sessionId: state.sessionId, line })
  if (result.executed !== true) {
    // The command roster may have changed under us (preset switch, new plugin);
    // drop the cache and refetch so the next `/` menu is current.
    state.commands = null
    void ensureCommands(true)
    return { ok: false, unknown: true }
  }
  if (result.result?.kind === 'error') return { ok: false, text: result.result.text || t('指令执行失败') }
  return { ok: true }
}

async function sendPrompt() {
  if (state.sending) return
  const text = el.prompt.value.trim()
  const images = state.pendingImages.map((image) => ({
    mediaType: image.mediaType,
    data: image.data,
    ...image.name ? { name: image.name } : {},
  }))
  if (text.length === 0 && images.length === 0) return
  if (images.length > 0 && text.startsWith('/')) {
    showBanner(t('图片不能随斜杠命令发送；请先移除图片或改为普通消息。'))
    return
  }
  if (state.sessionId === null) {
    await newSession()
    if (state.sessionId === null) return
  }
  state.sending = true
  el.send.disabled = true
  hideCommandMenu()
  try {
    if (text.startsWith('/')) {
      const name = text.split(/\s+/)[0]
      showBanner(t('正在执行 {name}…', { name }), true)
      const outcome = await runCommandLine(text)
      clearBanner()
      if (outcome.unknown) {
        showBanner(t('未知或不完整的指令：{name}', { name }))
        return
      }
      if (!outcome.ok) {
        showBanner(outcome.text || t('指令执行失败'))
        return
      }
      el.prompt.value = ''
      resizePrompt()
      clearDraft(state.sessionId)
      await loadSession()
      schedulePoll(600)
      return
    }
    await post(API.prompt, {
      sessionId: state.sessionId,
      text,
      ...images.length > 0 ? { images } : {},
    })
    el.prompt.value = ''
    resizePrompt()
    clearDraft(state.sessionId)
    clearPendingImages()
    if (state.session) state.session.running = true
    renderSession()
    await loadSession()
    schedulePoll(600)
  } catch (error) {
    handleError(error)
  } finally {
    state.sending = false
    el.send.disabled = state.sessionId === null
  }
}

async function stopTurn() {
  if (state.sessionId === null) return
  try {
    await post(API.cancel, { sessionId: state.sessionId })
    el.runningText.textContent = t('正在停止…')
    schedulePoll(600)
  } catch (error) {
    handleError(error)
  }
}

async function loadEarlier() {
  const session = state.session
  if (session === null || state.historyLoading) return
  const messages = conversationMessages(session)
  const oldest = messages.find((message) => typeof message.seq === 'number')
  const beforeSeq = state.historyCursor ?? oldest?.seq ?? null
  if (beforeSeq === null) return
  state.historyLoading = true
  updateHistoryBar()
  const scroller = el.messages.parentElement
  const previousHeight = scroller.scrollHeight
  const previousTop = scroller.scrollTop
  try {
    const data = await api(`${API.history}?id=${encodeURIComponent(session.id)}&beforeSeq=${beforeSeq}`)
    if (state.sessionId !== session.id) return
    const incoming = Array.isArray(data.messages) ? data.messages : []
    const known = new Set(messages.map((message) => message.seq).filter((seq) => typeof seq === 'number'))
    const fresh = incoming.filter((message) => typeof message.seq !== 'number' || !known.has(message.seq))
    state.history = [...fresh, ...state.history]
    state.historyCursor = typeof data.nextBeforeSeq === 'number' ? data.nextBeforeSeq : null
    state.historyHasMore = data.hasMore === true && fresh.length > 0 && state.historyCursor !== null
    state.messageSignature = ''
    renderSession()
    requestAnimationFrame(() => {
      scroller.scrollTop = previousTop + (scroller.scrollHeight - previousHeight)
    })
  } catch (error) {
    handleError(error)
  } finally {
    state.historyLoading = false
    renderSession()
  }
}

async function newSession(override = {}) {
  if (state.creatingSession) return
  state.creatingSession = true
  try {
    const preset = el.presetBar.hidden ? undefined : el.presetSelect.value || undefined
    let workspaceId = typeof override?.workspaceId === 'string' && override.workspaceId.length > 0
      ? override.workspaceId
      : (el.workspaceBar.hidden ? undefined : el.workspaceSelect.value || undefined)
    let cwd
    if (workspaceId === '__custom__') {
      const value = await showDialog({
        title: t('自定义新会话目录'),
        message: t('输入一个已存在的绝对路径。'),
        input: true,
        placeholder: '/Users/you/project',
        confirmText: t('使用此目录'),
        cancelText: t('取消'),
      })
      if (value === null) return
      cwd = value.trim()
      if (cwd.length === 0) return
      workspaceId = undefined
    }
    if (workspaceId !== undefined && state.collapsedGroups.has(workspaceId)) {
      state.collapsedGroups.delete(workspaceId)
      saveCollapsedGroups()
    }
    const draft = el.prompt.value
    const images = state.pendingImages
    const options = {}
    if (preset !== undefined) options.agentPreset = preset
    if (workspaceId !== undefined) options.workspaceId = workspaceId
    if (cwd !== undefined) options.cwd = cwd
    const data = await post(API.new, options)
    await loadBootstrap(true)
    if (data.sessionId === state.sessionId) {
      renderSessionList()
      el.prompt.focus()
      return
    }
    openSession(data.sessionId)
    if (draft.trim().length > 0) {
      state.drafts[data.sessionId] = draft.slice(0, MAX_DRAFT_CHARS)
      delete state.drafts.__new__
      writeDrafts()
      el.prompt.value = draft
      resizePrompt()
    }
    if (images.length > 0) {
      state.pendingImages = images
      renderImageTray()
    }
    el.prompt.focus()
  } catch (error) {
    handleError(error)
  } finally {
    state.creatingSession = false
  }
}

async function createWorkspace() {
  const value = await showDialog({
    title: t('添加工作区'),
    message: t('输入宿主机上已存在的目录绝对路径。'),
    input: true,
    placeholder: '/Users/you/project',
    confirmText: t('添加'),
    cancelText: t('取消'),
  })
  if (value === null) return
  const path = value.trim()
  if (path.length === 0) return
  try {
    const data = await post(API.workspace, { path })
    await loadBootstrap(true)
    showBanner(data.created === true ? t('已添加工作区') : t('工作区已存在，已切换'), false, 'ok')
    const wsId = data.workspace?.id
    if (typeof wsId === 'string' && wsId.length > 0) {
      await newSession({ workspaceId: wsId })
    }
  } catch (error) {
    handleError(error)
  }
}

function queueButton(label, action) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'queue-action'
  button.textContent = label
  button.addEventListener('click', action)
  return button
}

function queueSummaryLabel(queued) {
  let steered = 0
  let turn = 0
  for (const item of queued) {
    if (item.target === 'next-step') steered += 1
    else turn += 1
  }
  if (steered > 0 && turn > 0) return t('队列 · {steered} 插话 · {queued} 排队', { steered, queued: turn })
  if (steered > 0) return t('队列 · {count} 插话', { count: steered })
  return t('队列 · {count} 排队', { count: turn })
}

function renderQueue(session) {
  const queued = Array.isArray(session.queued) ? session.queued : []
  if (queued.length === 0) {
    state.queueEditingId = null
    state.queueDraft = ''
    state.queueExpanded = false
    state.queueSignature = ''
    el.queueBar.replaceChildren()
    el.queueBar.hidden = true
    return
  }
  if (state.queueEditingId !== null && !queued.some((item) => item.id === state.queueEditingId)) {
    state.queueEditingId = null
    state.queueDraft = ''
  }
  if (state.queueEditingId !== null) state.queueExpanded = true
  const collapsible = queued.length > 1
  const expanded = !collapsible || state.queueExpanded
  const signature = `${queued.map((item) => `${item.id}:${item.text.length}:${item.target}:${item.steerable}:${item.editable}`).join('|')}|${state.queueEditingId}|${expanded ? '1' : '0'}`
  if (signature === state.queueSignature) {
    el.queueBar.hidden = false
    return
  }
  state.queueSignature = signature
  el.queueBar.replaceChildren()
  el.queueBar.hidden = false

  if (collapsible) {
    const summary = document.createElement('button')
    summary.type = 'button'
    summary.className = 'queue-summary'
    summary.setAttribute('aria-expanded', String(expanded))
    const count = document.createElement('span')
    count.className = 'queue-summary-count'
    count.textContent = queueSummaryLabel(queued)
    const preview = document.createElement('span')
    preview.className = 'queue-summary-preview'
    preview.textContent = String(queued[0]?.text ?? '').replace(/\s+/g, ' ').trim()
    const chevron = document.createElement('span')
    chevron.className = 'queue-chevron'
    chevron.setAttribute('aria-hidden', 'true')
    summary.append(count, preview, chevron)
    summary.addEventListener('click', () => {
      state.queueExpanded = !state.queueExpanded
      if (!state.queueExpanded) {
        state.queueEditingId = null
        state.queueDraft = ''
      }
      state.queueSignature = ''
      renderQueue(state.session)
    })
    el.queueBar.append(summary)
    if (!expanded) return
  }

  const container = collapsible ? document.createElement('div') : el.queueBar
  if (collapsible) container.className = 'queue-list'
  for (const item of queued) {
    const isEditing = state.queueEditingId === item.id
    const row = document.createElement('div')
    row.className = `queue-item${isEditing ? ' editing' : ''}${!collapsible ? ' is-single' : ''}`
    if (isEditing) {
      const input = document.createElement('textarea')
      input.rows = 2
      input.value = state.queueDraft
      input.addEventListener('input', () => {
        state.queueDraft = input.value
      })
      const actions = document.createElement('div')
      actions.className = 'queue-actions'
      actions.append(
        queueButton(t('保存'), () => void queueAction(item, 'edit', state.queueDraft.trim())),
        queueButton(t('取消'), () => {
          state.queueEditingId = null
          state.queueDraft = ''
          state.queueSignature = ''
          renderQueue(state.session)
        }),
      )
      row.append(input, actions)
    } else {
      const badge = document.createElement('span')
      badge.className = 'queue-badge'
      badge.dataset.target = item.target === 'next-step' ? 'next-step' : 'next-turn'
      badge.textContent = item.target === 'next-step' ? t('插话') : t('排队')
      const text = document.createElement('div')
      text.className = 'queue-text'
      text.textContent = item.text
      text.title = item.text
      text.addEventListener('click', () => row.classList.toggle('is-expanded'))
      const actions = document.createElement('div')
      actions.className = 'queue-actions'
      if (item.steerable) actions.append(queueButton(t('插话'), () => void queueAction(item, 'steer')))
      if (item.editable !== false) {
        actions.append(queueButton(t('编辑'), () => {
          state.queueEditingId = item.id
          state.queueDraft = item.text
          state.queueExpanded = true
          state.queueSignature = ''
          renderQueue(state.session)
          const editor = el.queueBar.querySelector('.queue-item.editing textarea')
          editor?.focus()
        }))
      }
      actions.append(queueButton(t('删除'), () => void queueAction(item, 'remove')))
      row.append(badge, text, actions)
    }
    container.append(row)
  }
  if (collapsible) el.queueBar.append(container)
}

async function queueAction(item, action, text) {
  if (state.sessionId === null) return
  if (action === 'edit' && (typeof text !== 'string' || text.length === 0)) return
  try {
    await post(API.queue, {
      sessionId: state.sessionId,
      itemId: item.id,
      action,
      ...(action === 'edit' ? { text } : {}),
    })
    state.queueEditingId = null
    state.queueDraft = ''
    state.queueSignature = ''
    await loadSession()
  } catch (error) {
    handleError(error)
  }
}

async function goalCommand(line) {
  if (state.sessionId === null) return false
  const name = line.split(/\s+/)[0]
  let ok = false
  try {
    const outcome = await runCommandLine(line)
    if (outcome.unknown) showBanner(t('未知或不完整的指令：{name}', { name }))
    else if (!outcome.ok) showBanner(outcome.text || t('指令执行失败'))
    else ok = true
  } catch (error) {
    handleError(error)
  }
  if (ok) {
    state.goalEditing = false
    el.goalEditor.hidden = true
  }
  await loadSession()
  return ok
}

async function exitPlanMode() {
  const plan = state.session?.plan
  if (state.sessionId === null || plan?.active !== true || plan?.pending === true) return
  try {
    const outcome = await runCommandLine('/plan off')
    if (!outcome.ok) {
      showBanner(outcome.text || t('无法关闭计划模式'))
      return
    }
    await loadSession()
    showBanner(t('已关闭计划模式'), false, 'ok')
  } catch (error) {
    handleError(error)
  }
}

function startGoalEdit() {
  const goal = state.session?.goal
  if (!goal) return
  el.goalBar.classList.add('expanded')
  el.goalToggle.setAttribute('aria-expanded', 'true')
  state.goalEditing = true
  el.goalInput.value = goal.objective
  el.goalEditor.hidden = false
  el.goalInput.focus()
}

function cancelGoalEdit() {
  state.goalEditing = false
  el.goalEditor.hidden = true
}

async function saveGoalEdit() {
  const objective = el.goalInput.value.trim()
  if (objective.length === 0) return
  const goal = state.session?.goal
  await goalCommand(goal ? `/goal edit ${objective}` : `/goal ${objective}`)
}

// From tablet width up the session list is a persistent sidebar, so it starts
// open; below that it is an overlay and stays closed until asked for. A user who
// closes it on a wide screen keeps it closed for the visit; a viewport that grows
// wide again re-opens it unless they did.
const SHEET_SIDEBAR_MIN_WIDTH = 720
const sheetSidebarQuery = () => window.matchMedia('(min-width: ' + SHEET_SIDEBAR_MIN_WIDTH + 'px)')
let sheetClosedByUser = false
let sheetOpenedByDefault = false

function openSheet() {
  closeTitlePopover()
  el.sheet.hidden = false
  document.body.classList.add('sheet-open')
  renderSessionList()
  if (archivedVisible()) void loadArchivedSessions()
  requestAnimationFrame(() => {
    const active = el.sessionList.querySelector('.session-row.active')
    active?.scrollIntoView({ block: 'nearest' })
  })
}

function closeSheet(byUser = false) {
  closeViewMenu()
  closeAppearancePanel()
  el.sheet.hidden = true
  document.body.classList.remove('sheet-open')
  if (byUser) sheetClosedByUser = true
  sheetOpenedByDefault = false
}

function syncSheetForViewport() {
  if (sheetSidebarQuery().matches) {
    if (el.sheet.hidden && !sheetClosedByUser) {
      openSheet()
      sheetOpenedByDefault = true
    }
  } else if (!el.sheet.hidden && sheetOpenedByDefault) {
    closeSheet()
  }
}

function resizePrompt() {
  el.prompt.style.height = 'auto'
  el.prompt.style.height = `${Math.min(el.prompt.scrollHeight, 200)}px`
}

function shortPath(path) {
  if (typeof path !== 'string') return ''
  const parts = path.split('/').filter(Boolean)
  if (parts.length <= 2) return path
  return `…/${parts.slice(-2).join('/')}`
}

function basenameOf(path) {
  if (typeof path !== 'string') return ''
  const trimmed = path.replace(/\/+$/, '')
  const index = trimmed.lastIndexOf('/')
  return index < 0 ? trimmed : trimmed.slice(index + 1)
}

function relativeTime(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  const seconds = Math.round((Date.now() - value) / 1000)
  if (seconds < 45) return t('刚刚')
  if (seconds < 3600) return t('{count} 分钟前', { count: Math.round(seconds / 60) })
  if (seconds < 86400) return t('{count} 小时前', { count: Math.round(seconds / 3600) })
  if (seconds < 86400 * 7) return t('{count} 天前', { count: Math.round(seconds / 86400) })
  return new Intl.DateTimeFormat(currentLanguage() === 'zh' ? 'zh-CN' : 'en-US', {
    month: 'numeric',
    day: 'numeric',
  }).format(new Date(value))
}

function wireEvents() {
  el.sessionsButton.addEventListener('click', openSheet)
  el.titleTrigger.addEventListener('click', (event) => {
    event.stopPropagation()
    toggleTitlePopover()
  })
  el.refreshButton.addEventListener('click', () => {
    void loadBootstrap(true)
    if (state.sessionId !== null) void loadSession()
  })
  el.send.addEventListener('click', () => void sendPrompt())
  el.runningToggle.addEventListener('click', toggleActivityTrail)
  el.stop.addEventListener('click', () => void stopTurn())
  el.newSessionButton.addEventListener('click', () => void newSession())
  el.newOptionsToggle?.addEventListener('click', () => {
    if (el.newSessionOptions === null) return
    const nextOpen = el.newSessionOptions.hidden
    el.newSessionOptions.hidden = !nextOpen
    el.newOptionsToggle.setAttribute('aria-expanded', String(nextOpen))
  })
  el.themeToggle.addEventListener('click', () => {
    toggleColorMode()
  })
  el.appearanceButton.addEventListener('click', (event) => {
    event.stopPropagation()
    toggleAppearancePanel()
  })
  el.appearanceClose.addEventListener('click', closeAppearancePanel)
  wireRadioGroup(el.themeFamilyOptions, '.appearance-option')
  wireRadioGroup(el.themeModeOptions, '.appearance-mode')
  document.addEventListener(THEME_CHANGE_EVENT, () => {
    renderThemeToggle()
    if (state.appearanceOpen) renderAppearanceOptions()
  })
  el.langToggle.addEventListener('click', toggleLanguage)
  el.fullPageButton.addEventListener('click', openFullPage)
  el.fullPageHeaderButton.addEventListener('click', openFullPage)
  el.notifyToggle.addEventListener('click', () => void toggleNotifications())
  el.contextMeter.addEventListener('click', () => void showInsights())
  el.planChip.addEventListener('click', () => void exitPlanMode())
  el.viewMenuButton.addEventListener('click', (event) => {
    event.stopPropagation()
    toggleViewMenu()
  })
  for (const button of el.viewMenu.querySelectorAll('[data-view-group]')) {
    button.addEventListener('click', () => setListView(button.dataset.viewGroup))
  }
  for (const button of el.viewMenu.querySelectorAll('[data-view-sort]')) {
    button.addEventListener('click', () => setListSort(button.dataset.viewSort))
  }
  for (const button of el.viewMenu.querySelectorAll('[data-view-archived]')) {
    button.addEventListener('click', () => setArchivedFilter(button.dataset.viewArchived))
  }
  document.addEventListener('pointerdown', (event) => {
    if (state.titlePopoverOpen
      && !el.titlePopover.contains(event.target)
      && !el.titleTrigger.contains(event.target)) closeTitlePopover()
    if (state.viewMenuOpen
      && !el.viewMenu.contains(event.target)
      && !el.viewMenuButton.contains(event.target)) closeViewMenu()
    if (state.appearanceOpen
      && !el.appearancePanel.contains(event.target)
      && !el.appearanceButton.contains(event.target)) closeAppearancePanel()
  })
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    if (state.titlePopoverOpen) {
      closeTitlePopover()
      el.titleTrigger.focus()
    }
    if (state.viewMenuOpen) {
      closeViewMenu()
      el.viewMenuButton.focus()
    }
    if (state.appearanceOpen) closeAppearancePanel()
  })
  el.modelSelect.addEventListener('change', () => {
    const [provider, model] = el.modelSelect.value.split('\u0000')
    if (provider && model) syncEffort({ provider, model })
    void selectModel()
  })
  el.effortSelect.addEventListener('change', () => void selectModel())
  el.presetSelect.addEventListener('change', () => savePresetId(el.presetSelect.value))
  el.sessionSearch.addEventListener('input', onSearchInput)
  el.loadMoreButton.addEventListener('click', loadMoreSessions)
  el.modelRefresh.addEventListener('click', () => void refreshModels())
  el.loadEarlier.addEventListener('click', () => void loadEarlier())
  el.goalToggle.addEventListener('click', () => {
    const expanded = el.goalBar.classList.toggle('expanded')
    el.goalToggle.setAttribute('aria-expanded', expanded ? 'true' : 'false')
  })
  el.goalPause.addEventListener('click', () => {
    const phase = state.session?.goal?.phase
    void goalCommand(phase === 'paused' || phase === 'blocked' ? '/goal resume' : '/goal pause')
  })
  el.goalEdit.addEventListener('click', startGoalEdit)
  el.goalDelete.addEventListener('click', () => {
    void (async () => {
      const confirmed = await showDialog({
        title: t('删除目标'),
        message: t('删除后当前目标会从会话中移除。'),
        confirmText: t('删除'),
        cancelText: t('取消'),
        danger: true,
      })
      if (confirmed === true) void goalCommand('/goal clear')
    })()
  })
  el.goalSave.addEventListener('click', () => void saveGoalEdit())
  el.goalCancel.addEventListener('click', cancelGoalEdit)
  el.sheet.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-sheet]')) closeSheet(true)
  })
  el.dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-dialog-cancel]')) closeDialog(null)
  })
  el.dialogInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    el.dialogActions.querySelector('.dialog-action.primary, .dialog-action.danger')?.click()
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !el.dialog.hidden) {
      event.preventDefault()
      closeDialog(null)
    }
  })
  el.messages.addEventListener('click', (event) => {
    const button = event.target.closest('.code-copy')
    if (!(button instanceof HTMLElement)) return
    const code = button.closest('.code-block')?.querySelector('code')
    if (!(code instanceof HTMLElement)) return
    void (async () => {
      const copied = await copyText(code.textContent ?? '')
      button.textContent = copied ? t('已复制') : t('复制失败')
      setTimeout(() => {
        button.textContent = t('复制')
      }, 1400)
    })()
  })
  el.prompt.addEventListener('input', () => {
    resizePrompt()
    saveCurrentDraft()
    void updateCommandMenu()
  })
  el.imageButton.addEventListener('click', () => el.imageInput.click())
  el.imageInput.addEventListener('change', () => {
    const files = el.imageInput.files === null ? [] : [...el.imageInput.files]
    el.imageInput.value = ''
    if (files.length > 0) void addImages(files)
  })
  el.prompt.addEventListener('blur', () => {
    setTimeout(hideCommandMenu, 120)
  })
  el.prompt.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hideCommandMenu()
  })
  const scroller = el.messages.parentElement
  if (scroller !== null) {
    scroller.addEventListener('scroll', updateScrollButton, { passive: true })
  }
  el.scrollBottom.addEventListener('click', () => {
    if (scroller === null) return
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' })
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      setUnread(false)
      if (state.sessionId !== null) void loadSession()
    } else {
      if (completionNotificationsEnabled() && state.session?.running === true) schedulePoll(HIDDEN_POLL_MS)
      else if (state.timer !== null) {
        clearTimeout(state.timer)
        state.timer = null
      }
      saveCurrentDraft()
      writeDrafts()
    }
  })
  window.addEventListener('beforeunload', () => {
    saveCurrentDraft()
    writeDrafts()
  })
  window.addEventListener('online', () => {
    void loadBootstrap()
    if (state.sessionId !== null) void loadSession()
  })
  window.addEventListener('resize', updateScrollButton)
  window.visualViewport?.addEventListener('resize', updateScrollButton)
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    state.installPrompt = event
  })
}

async function boot() {
  initLanguage()
  applyStaticTranslations()
  initTheme()
  renderLanguageToggle()
  renderThemeToggle()
  renderAppearanceOptions()
  wireEvents()
  state.linkedSessionId = linkedSessionId()
  if (state.linkedSessionId !== null) {
    try { history.replaceState(null, '', location.pathname) } catch { /* non-fatal */ }
  }
  state.notifyEnabled = completionNotifyPreference()
  renderNotifyToggle()
  state.listView = readListView()
  state.listSort = readListSort()
  state.archivedFilter = readArchivedFilter()
  state.collapsedGroups = readCollapsedGroups()
  state.drafts = readDrafts()
  restoreDraft()
  const cached = cachedBootstrap()
  if (cached !== null) {
    state.bootstrap = cached
    state.activeTotal = Number.isInteger(cached.activeTotal) ? cached.activeTotal : cached.sessions.length
    state.activeHasMore = cached.activeHasMore === true
    state.pagedSearch = Number.isInteger(cached.activeTotal)
    renderSessionList()
    renderModelOptions()
    const candidate = state.linkedSessionId ?? savedSessionId()
    const linkedKnown = state.linkedSessionId === null
      ? undefined
      : cached.sessions.find((session) => session.id === state.linkedSessionId)
    const first = linkedKnown
      ?? cached.sessions.find((session) => session.id === candidate)
      ?? (state.linkedSessionId === null ? cached.sessions[0] : undefined)
    if (first) {
      state.sessionId = first.id
      if (first.id === state.linkedSessionId) state.linkedSessionId = null
      renderHeader(first)
      renderEmpty(t('加载中…'))
      restoreDraft()
    }
  }
  await loadBootstrap()
  if (archivedVisible()) void loadArchivedSessions(true)
  if (state.session === null && state.sessionId !== null && state.loadingSession === 0) void loadSession()
  syncSheetForViewport()
  sheetSidebarQuery().addEventListener?.('change', syncSheetForViewport)
  resizePrompt()
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event.data
      if (data?.type === 'dsh-lite:open-session' && typeof data.sessionId === 'string' && data.sessionId.length > 0) {
        openSession(data.sessionId)
      }
    })
    navigator.serviceWorker.register('/lite/sw.js', { scope: '/lite/' }).catch(() => {})
  }
}

void boot()
