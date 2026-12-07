// Chinese source strings are the lookup keys. Keep this file dependency-free so
// the browser can load it as a plain ES module and tests can import it in Node.
export const EN_TRANSLATIONS = Object.freeze({
  // Shell
  '会话列表': 'Sessions',
  '连接中…': 'Connecting…',
  '刷新': 'Refresh',
  '目标': 'Goal',
  '暂停': 'Pause',
  '编辑': 'Edit',
  '删除': 'Delete',
  '输入目标': 'Enter a goal',
  '保存': 'Save',
  '取消': 'Cancel',
  '加载上一段': 'Load earlier',
  '选择一个会话，或者新建一个。': 'Select a session or create one.',
  '模型正在等待你的回答或确认。可回答的提问与审批会显示为下方卡片；更复杂的操作请在': 'The model is waiting for your answer or approval. Answerable questions and approvals appear below; use the ',
  '完整页面': 'full page',
  '完整版': 'Full',
  '打开完整页面（打开当前会话）': 'Open the full page (with the current session)',
  '⌘/Ctrl + Enter 发送': '⌘/Ctrl + Enter to send',
  '处理。': ' for more complex operations.',
  '运行中…': 'Running…',
  '停止': 'Stop',
  '回到最新': 'Back to latest',
  '最新': 'Latest',
  '添加图片': 'Add image',
  '图': 'IMG',
  '发消息…（回车换行）': 'Message… (Enter for newline)',
  '发送': 'Send',
  '模型': 'Model',
  '思考强度': 'Reasoning effort',
  '刷新模型列表': 'Refresh model list',
  '通知开': 'Alerts on',
  '通知关': 'Alerts off',
  '切换明暗主题': 'Toggle theme',
  '新建': 'New',
  '新建会话': 'New session',
  '新建选项': 'New session options',
  '关闭': 'Close',
  '文件夹': 'Folders',
  '平铺': 'Flat',
  '列表视图': 'List view',
  '列表视图选项': 'View options',
  '列表视图选项：{value}': 'View options: {value}',
  '分组': 'Group by',
  '工作区': 'Workspace',
  '按工作区': 'Workspace',
  '排序': 'Sort by',
  '最近更新': 'Recent',
  '创建时间': 'Created',
  '标题': 'Title',
  '排序方式': 'Sort by',
  '切换排序': 'Change sort',
  '排序：{value}': 'Sort: {value}',
  '归档': 'Archived',
  '隐藏': 'Hide',
  '显示': 'Show',
  '仅归档': 'Only archived',
  '含归档': 'incl. archived',
  '{total} 个会话 · 含归档': '{total} sessions · with archived',
  '没有活跃会话。打开视图选项查看归档。': 'No active sessions. Open view options to see archived.',
  '未分组': 'Ungrouped',
  '展开 {title}': 'Expand {title}',
  '折叠 {title}': 'Collapse {title}',
  '展开其余 {count}': 'Show {count} more',
  '收起': 'Collapse',
  '新会话预设': 'New session preset',
  '新会话位置': 'New session location',
  '会话范围': 'Session scope',
  '活跃': 'Active',
  '已归档': 'Archived',
  '搜索标题、目录或文件夹': 'Search titles, directories, or folders',
  '加载更多': 'Load more',
  'DSH Lite · 低流量模式': 'DSH Lite · Low-data mode',
  '外观': 'Appearance',
  '主题': 'Theme',
  '模式': 'Mode',
  '浅色': 'Light',
  '深色': 'Dark',
  '跟随系统': 'Auto',

  // Transport and images
  '未登录或 cookie 已过期': 'Not signed in or cookie expired',
  '请求失败': 'Request failed',
  '未登录或 cookie 已过期：先在手机浏览器打开一次 DSH 完整页面（启动时打印的带 token 链接），再回来刷新。': 'Not signed in or cookie expired. Open the full DSH page once in this browser (the token URL printed at startup), then refresh.',
  '移除图片 {name}': 'Remove image {name}',
  '最多发送 {max} 张图片': 'You can send up to {max} images',
  '正在处理图片…': 'Processing images…',
  '图片处理失败': 'Image processing failed',
  '最多发送 {max} 张图片，已取前 {count} 张': 'Up to {max} images; using the first {count}',
  '只支持图片文件': 'Only image files are supported',
  '原图超过 20 MB，请先缩小': 'The original is over 20 MB; shrink it first',
  '浏览器无法读取这张图片': 'The browser could not read this image',
  '图片尺寸无效': 'Invalid image dimensions',
  '图片压缩失败': 'Image compression failed',
  '压缩后仍超过 2 MB，请选择更小的图片': 'Still over 2 MB after compression; choose a smaller image',
  '图片读取失败': 'Failed to read the image',

  // Session shell and notifications
  '还没有会话。点左上角 ☰ → 新建。': 'No sessions yet. Tap ☰ at top left → New.',
  '加载中…': 'Loading…',
  '本轮结束时提醒；页面关闭后不保证提醒': 'Alert when the turn ends; not guaranteed after closing the page',
  '本轮已结束': 'Turn finished',
  '模型正在等待你的回答或确认': 'The model is waiting for your answer or approval',
  '已关闭完成提醒': 'Completion alerts turned off',
  '浏览器不支持通知授权': 'This browser does not support notification permission',
  '浏览器没有授予通知权限': 'Notification permission was not granted',
  '已开启完成提醒：页面在后台时可用，关闭页面后不保证': 'Completion alerts on: works while the page is in the background; not guaranteed after closing it',
  '选择或新建一个会话': 'Select or create a session',
  '运行中': 'Running',
  '空闲': 'Idle',
  '冷会话': 'Cold session',
  '正在生成回复… · {elapsed}': 'Generating reply… · {elapsed}',
  '正在生成回复…': 'Generating reply…',
  '会话': 'Session',

  // Approvals
  '需要确认': 'Needs approval',
  '只批准这一次，不改变权限设置': 'Approves once without changing permissions',
  '工具请求执行': 'Tool requests execution',
  '查看原始原因': 'View raw reason',
  '拒绝': 'Reject',
  '允许一次': 'Allow once',
  '允许中…': 'Allowing…',
  '拒绝中…': 'Rejecting…',
  '已允许一次': 'Allowed once',
  '已拒绝': 'Rejected',

  // Questions
  '待回答': 'Awaiting answer',
  '回答会作为新消息发给模型': 'The answer will be sent to the model as a new message',
  '回答会直接交给正在等待的模型': 'The answer will be handed to the waiting model',
  '另有 {count} 个问题等待完整页面': '{count} more questions await the full page',
  '查看详情': 'View details',
  '其他回答（可选）': 'Other answer (optional)',
  '输入回答': 'Type an answer',
  '提交回答': 'Submit answers',
  '全部跳过': 'Skip all',
  '跳过此题': 'Skip this question',
  '已跳过，点此撤销': 'Skipped — tap to undo',
  '请选择或输入回答，或跳过此题：{question}': 'Choose or type an answer, or skip this question: {question}',
  '请输入回答，或跳过此题：{question}': 'Type an answer, or skip this question: {question}',
  '已回答的 {count} 题将被丢弃，确定全部跳过？': '{count} answered question(s) will be discarded. Skip all of them?',
  '问题': 'question',
  '提交中…': 'Submitting…',
  '全部跳过中…': 'Skipping all…',
  '已跳过': 'Skipped',
  '已提交回答': 'Answers submitted',

  // Goal, plan, context
  '进行中': 'Active',
  '已暂停': 'Paused',
  '阻塞': 'Blocked',
  '已完成': 'Complete',
  '{rounds}/{max} 轮': 'Round {rounds}/{max}',
  '{rounds} 轮': 'Round {rounds}',
  '继续': 'Resume',
  '阻塞：{reason}': 'Blocked: {reason}',
  '计划模式切换中': 'Switching plan mode',
  '计划模式已开启，点按关闭': 'Plan mode is on; tap to turn it off',
  '上下文 {percent}%': 'Context {percent}%',
  '上下文已用 {percent}%（{used} / {window}）': 'Context used {percent}% ({used} / {window})',
  '此宿主没有可切换的权限预设': 'This host has no switchable permission presets',
  '当前：{name}': 'Current: {name}',
  '未知': 'Unknown',
  '{name}：{description}': '{name}: {description}',
  '（当前）': ' (current)',
  '权限模式': 'Permission mode',
  '已切换为 {name}': 'Switched to {name}',
  '上下文：{percent}%（{used} / {window}）': 'Context: {percent}% ({used} / {window})',
  '累计输入：{value}': 'Total input: {value}',
  '累计输出：{value}': 'Total output: {value}',
  '缓存：读 {read} · 写 {write}': 'Cache: read {read} · write {write}',
  '上下文构成：系统 {system} · 工具 {tools} · 消息 {messages}': 'Context composition: system {system} · tools {tools} · messages {messages}',
  '计划模式：{state}': 'Plan mode: {state}',
  '切换中': 'Switching',
  '已开启': 'On',
  '已关闭': 'Off',
  '暂无可用的用量数据。': 'No usage data available.',
  '运行信息': 'Runtime info',

  // Conversation
  '等待第一条消息…': 'Waiting for the first message…',
  '这个会话还没有消息。': 'This session has no messages yet.',
  '中间还有更多消息，点「加载上一段」补齐': 'More messages in between; tap “Load earlier” to fill the gap',
  '复制代码': 'Copy code',
  '复制': 'Copy',
  '已复制': 'Copied',
  '复制失败': 'Copy failed',

  // Session list
  '已显示 {shown} / {total}': 'Showing {shown} / {total}',
  '已加载 {shown} / {total}': 'Loaded {shown} / {total}',
  '搜索中…': 'Searching…',
  '加载已归档会话…': 'Loading archived sessions…',
  '匹配 {total} 个': '{total} matches',
  '{total} 个已归档会话': '{total} archived sessions',
  '暂无会话': 'No sessions',
  '共 {total} 个 · 已显示 {shown}': '{total} total · showing {shown}',
  '最近 {total} 个': 'Latest {total}',
  '没有匹配的会话。': 'No matching sessions.',
  '还没有归档的会话。': 'No archived sessions yet.',
  '没有活跃会话。切到「已归档」查看。': 'No active sessions. Switch to Archived to view them.',
  '还没有会话。点「新建」开始。': 'No sessions yet. Tap New to start.',
  '打开会话 {title}': 'Open session {title}',
  '置顶': 'Pinned',
  '会话设置': 'Session settings',
  '需要处理': 'Needs attention',
  '待审批': 'Needs approval',
  '已阻塞': 'Blocked',
  '在 {title} 中新建会话': 'New session in {title}',
  '新会话': 'New session',
  '添加工作区': 'Add workspace',
  '输入宿主机上已存在的目录绝对路径。': 'Enter an existing absolute directory path on the host.',
  '添加': 'Add',
  '已添加工作区': 'Workspace added',
  '工作区已存在，已切换': 'Workspace already exists; switched to it',

  // Session actions
  '重命名': 'Rename',
  '分叉会话': 'Fork session',
  '复制 Markdown': 'Copy Markdown',
  '导出 ZIP': 'Export ZIP',
  '取消置顶': 'Unpin',
  '置顶会话': 'Pin session',
  '恢复到活跃会话': 'Restore to active sessions',
  '归档会话': 'Archive session',
  '重命名会话': 'Rename session',
  '标题会立即同步到完整页面。': 'The title syncs to the full page immediately.',
  '输入新的会话标题': 'Enter a new session title',
  '已重命名': 'Renamed',
  '正在分叉会话…': 'Forking session…',
  '已分叉为新会话': 'Forked into a new session',
  '正在准备 Markdown…': 'Preparing Markdown…',
  '会话不存在': 'Session not found',
  '宿主未启用 Markdown 导出': 'The host does not expose Markdown export',
  '已复制 Markdown': 'Markdown copied',
  '已开始导出会话': 'Session export started',
  '已置顶': 'Pinned',
  '已取消置顶': 'Unpinned',
  '该会话正在运行。归档会先停止当前回合，之后可在「仅归档」中恢复。': 'This session is running. Archiving stops the current turn; restore it later from View options → Only archived.',
  '归档后可在「仅归档」中随时恢复。': 'You can restore it from View options → Only archived at any time.',
  '归档': 'Archive',
  '会话正在运行': 'Session is running',
  '归档会停止当前回合和它启动的后台任务。继续吗？': 'Archiving stops the current turn and any background tasks it started. Continue?',
  '停止并归档': 'Stop and archive',
  '已恢复': 'Restored',
  '没有活跃会话。打开视图选项查看已归档会话。': 'No active sessions. Open view options to see archived sessions.',

  // Dialogs, models, commands, queue
  '确定': 'OK',
  '无可用模型': 'No models available',
  '{name}（默认）': '{name} (default)',
  '（不可用）': ' (unavailable)',
  '自动（默认位置）': 'Automatic (default location)',
  '自定义目录…': 'Custom directory…',
  '切换中…': 'Switching…',
  '已切换': 'Switched',
  '刷新中…': 'Refreshing…',
  '已刷新': 'Refreshed',
  '指令执行失败': 'Command failed',
  '图片不能随斜杠命令发送；请先移除图片或改为普通消息。': 'Images cannot be sent with slash commands; remove them or send a normal message.',
  '正在执行 {name}…': 'Running {name}…',
  '未知或不完整的指令：{name}': 'Unknown or incomplete command: {name}',
  '正在停止…': 'Stopping…',
  '自定义新会话目录': 'Custom new-session directory',
  '输入一个已存在的绝对路径。': 'Enter an existing absolute path.',
  '使用此目录': 'Use this directory',
  '插话': 'Steer',
  '无法关闭计划模式': 'Could not turn off plan mode',
  '已关闭计划模式': 'Plan mode turned off',

  // Time and theme
  '刚刚': 'Just now',
  '{count} 分钟前': '{count} min ago',
  '{count} 小时前': '{count} h ago',
  '{count} 天前': '{count} d ago',
  '切换为浅色主题': 'Switch to light theme',
  '切换为深色主题': 'Switch to dark theme',

  // Goal deletion
  '删除目标': 'Delete goal',
  '删除后当前目标会从会话中移除。': 'The current goal will be removed from the session.',

  // Progressive disclosure: title peek, queue summary, activity trail
  '查看完整标题': 'View full title',
  '会话详情': 'Session details',
  '排队': 'Queued',
  '队列 · {steered} 插话 · {queued} 排队': 'Queue · {steered} steer · {queued} queued',
  '队列 · {count} 插话': 'Queue · {count} steer',
  '队列 · {count} 排队': 'Queue · {count} queued',
  '查看运行步骤': 'View activity steps',
  '加载运行步骤…': 'Loading steps…',
  '暂无工具调用步骤': 'No tool steps yet',
})

const STORAGE_KEY = 'dsh-lite:lang'
const LANGUAGES = new Set(['zh', 'en'])
let activeLanguage = null

function readStoredLanguage() {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return LANGUAGES.has(value) ? value : null
  } catch {
    return null
  }
}

function browserLanguage() {
  if (typeof navigator === 'undefined') return 'en'
  const candidates = [
    ...Array.isArray(navigator.languages) ? navigator.languages : [],
    navigator.language,
  ].filter((value) => typeof value === 'string' && value.length > 0)
  for (const candidate of candidates) {
    const tag = candidate.toLowerCase()
    if (tag.startsWith('zh')) return 'zh'
    if (tag.startsWith('en')) return 'en'
  }
  return 'en'
}

export function detectLanguage() {
  return readStoredLanguage() ?? browserLanguage()
}

export function currentLanguage() {
  if (activeLanguage === null) activeLanguage = detectLanguage()
  return activeLanguage
}

function syncDocumentLanguage() {
  if (typeof document === 'undefined') return
  document.documentElement.lang = activeLanguage === 'zh' ? 'zh-CN' : 'en'
  document.documentElement.dataset.lang = activeLanguage
}

export function initLanguage() {
  activeLanguage = detectLanguage()
  syncDocumentLanguage()
  return activeLanguage
}

export function setLanguage(language, options = {}) {
  const next = LANGUAGES.has(language) ? language : 'zh'
  activeLanguage = next
  syncDocumentLanguage()
  if (options.persist !== false) {
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Private mode or a refused storage write must not break the UI.
    }
  }
  return activeLanguage
}

function interpolate(template, params) {
  if (params === undefined || params === null) return template
  return String(template).replace(/\{([A-Za-z0-9_]+)\}/g, (match, name) => {
    const value = params[name]
    return value === undefined || value === null ? match : String(value)
  })
}

export function translateText(source, language, params) {
  const text = String(source)
  const template = language === 'en' ? EN_TRANSLATIONS[text] ?? text : text
  return interpolate(template, params)
}

export function t(source, params) {
  return translateText(source, currentLanguage(), params)
}

const GOAL_PHASE_KEYS = {
  active: '进行中',
  paused: '已暂停',
  blocked: '阻塞',
  complete: '已完成',
}

export function goalPhaseLabel(phase) {
  return t(GOAL_PHASE_KEYS[phase] ?? (typeof phase === 'string' ? phase : ''))
}

export function languageToggleText() {
  return currentLanguage() === 'zh' ? 'EN' : '中文'
}

export function languageToggleLabel() {
  return currentLanguage() === 'zh' ? 'Switch to English' : '切换到中文'
}

export function applyStaticTranslations(root = document) {
  for (const node of root.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n)
  }
  for (const node of root.querySelectorAll('[data-i18n-placeholder]')) {
    node.setAttribute('placeholder', t(node.dataset.i18nPlaceholder))
  }
  for (const node of root.querySelectorAll('[data-i18n-aria-label]')) {
    node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel))
  }
  for (const node of root.querySelectorAll('[data-i18n-title]')) {
    node.setAttribute('title', t(node.dataset.i18nTitle))
  }
}