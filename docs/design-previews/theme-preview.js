/**
 * Theme preview harness.
 *
 * Two modes, selected by the query string:
 *
 *   theme-preview.html                       → chrome page: family/mode/scene
 *                                              controls, one live 390×844 stage,
 *                                              plus a six-up grid of all families.
 *   theme-preview.html?embed=1&family=&mode=&scene=
 *                                            → the bare app stage, themed through
 *                                              theme.js. This is what the parent
 *                                              page frames and what screenshots
 *                                              are taken from.
 *
 * The stage reproduces the real app markup and class names (topbar, goal bar,
 * bubbles, approval/question cards, composer, session sheet, view menu, dialog)
 * so theme.css is exercised exactly the way it will be in production.
 * No inline scripts or styles: everything is built with DOM APIs here.
 */

const EMBED = new URLSearchParams(window.location.search).get('embed') === '1'

const FAMILIES = [
  { id: 'claude', label: 'Claude' },
  { id: 'codex', label: 'Codex' },
  { id: 'mac', label: 'macOS' },
]

const MODES = [
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
]

const SCENES = [
  { id: 'chat', label: '对话 · 气泡 · 表格代码' },
  { id: 'sheet', label: '会话抽屉 · 视图菜单' },
  { id: 'menu', label: '指令菜单' },
  { id: 'cards', label: '提问卡 · 审批卡' },
  { id: 'dialog', label: '对话框' },
]

/* ── small markup helpers ──────────────────────────────────── */

function topbar(title, subtitle, { plan = true } = {}) {
  return `
    <header class="topbar">
      <button class="icon-button" type="button" aria-label="会话列表">☰</button>
      <div class="title-block">
        <div class="session-title">${title}</div>
        <div class="session-subtitle" data-state="running">${subtitle}</div>
      </div>
      ${plan ? '<span class="plan-chip">Plan</span>' : ''}
      <button class="context-meter" type="button" data-level="ok" aria-label="上下文用量 42%">42%</button>
      <button class="icon-button" type="button" aria-label="刷新">↻</button>
    </header>`
}

function goalBar() {
  return `
    <div class="goal-bar expanded">
      <div class="goal-line">
        <button class="goal-toggle" type="button" aria-expanded="true">
          <span class="goal-label">目标</span>
          <span class="goal-phase" data-phase="running">进行中</span>
          <span class="goal-summary">三套主题家族 × 明暗，全部离线可用</span>
        </button>
        <div class="goal-actions">
          <button class="goal-action" type="button">暂停</button>
          <button class="goal-action" type="button">编辑</button>
          <button class="goal-action" type="button">删除</button>
        </div>
      </div>
    </div>`
}

function messages() {
  return `
    <main id="conversation" class="conversation">
      <div id="messages" class="messages">
        <div class="bubble user">把三套家族做成可切换的视觉层。</div>
        <div class="bubble command">/theme codex dark</div>
        <div class="bubble system">已切换到 石墨 · 深色。</div>
        <div class="bubble assistant">
          <h4>主题契约</h4>
          <p>语义令牌映射到现有变量，<strong>只新增文件</strong>，不碰 <code>style.css</code>。</p>
          <div class="table-wrap">
            <table>
              <thead><tr><th>令牌</th><th>用途</th></tr></thead>
              <tbody>
                <tr><td>--ds-surface</td><td>卡片与面板</td></tr>
                <tr><td>--ds-accent</td><td>强调与选中</td></tr>
              </tbody>
            </table>
          </div>
          <div class="code-block"><span class="code-lang">css</span><button class="code-copy" type="button">复制</button><pre><code>:root[data-theme-family="codex"][data-theme="dark"] {
  --ds-bg: #0b0c0e;
  --ds-accent: #2ec4a0;
}</code></pre></div>
        </div>
      </div>
    </main>`
}

function approvalCard() {
  return `
    <section class="question-card approval-card" aria-live="polite">
      <div class="question-head approval-head">
        <span class="question-kicker approval-kicker">需要确认</span>
        <span class="question-note">只批准这一次，不改变权限设置</span>
      </div>
      <div class="question-call approval-call">
        <div class="approval-title">
          <span class="approval-title-label">工具请求执行</span>
          <code class="approval-tool">Bash</code>
        </div>
        <div class="question-text approval-reason">运行 pnpm test --filter theme 验证令牌映射</div>
        <div class="question-actions approval-actions">
          <button class="question-skip approval-reject" type="button">拒绝</button>
          <button class="question-submit approval-allow" type="button">允许一次</button>
        </div>
      </div>
    </section>`
}

function questionCard() {
  return `
    <section class="question-card" aria-live="polite">
      <div class="question-head">
        <span class="question-kicker">待回答</span>
        <span class="question-note">回答会直接交给正在等待的模型</span>
      </div>
      <div class="question-call">
        <div class="question-item">
          <div class="question-item-header">主题家族</div>
          <div class="question-text">浅色模式优先收敛到哪一套气质？</div>
          <div class="question-options">
            <button class="question-option selected" type="button" aria-pressed="true">
              <span class="question-option-label">暖纸</span>
              <span class="question-option-desc">赤陶强调，编辑式留白</span>
            </button>
            <button class="question-option" type="button" aria-pressed="false">
              <span class="question-option-label">石墨</span>
              <span class="question-option-desc">高对比、紧凑、青绿</span>
            </button>
            <button class="question-option" type="button" aria-pressed="false">
              <span class="question-option-label">系统</span>
              <span class="question-option-desc">蓝色强调，半透明层次</span>
            </button>
          </div>
          <input class="question-custom" type="text" placeholder="其他回答（可选）" autocomplete="off">
        </div>
        <div class="question-actions">
          <button class="question-submit" type="button">提交回答</button>
          <button class="question-skip" type="button">跳过</button>
        </div>
      </div>
    </section>`
}

function composer({ commandMenu = false, queue = false, banner = false, image = false } = {}) {
  return `
    <footer class="composer">
      ${commandMenu ? `
      <div id="commandMenu" class="command-menu">
        <div id="commandMenuList" class="command-menu-list">
          <button class="command-item" type="button"><span class="command-name">/theme</span><span class="command-desc">切换主题家族与明暗</span></button>
          <button class="command-item" type="button"><span class="command-name">/goal</span><span class="command-desc">查看或编辑当前目标</span></button>
        </div>
      </div>` : ''}
      ${queue ? `
      <div class="queue-bar">
        <div class="queue-item">
          <span class="queue-text">再补一版 320px 下的抽屉标题栏截图</span>
          <div class="queue-actions">
            <button class="queue-action" type="button">编辑</button>
            <button class="queue-action" type="button">删除</button>
          </div>
        </div>
      </div>` : ''}
      ${banner ? '<div class="banner" data-tone="ok" role="status">已复制到剪贴板</div>' : ''}
      ${image ? '<div class="image-tray" aria-live="polite"><span class="image-chip">theme-sheet.png</span></div>' : ''}
      <div class="composer-row">
        <button class="image-button" type="button" aria-label="添加图片">图</button>
        <textarea id="promptInput" rows="3" placeholder="发消息…（回车换行）" enterkeyhint="enter" autocomplete="off"></textarea>
        <button class="send-button" type="button" aria-label="发送">↑</button>
      </div>
      <div class="model-bar">
        <label class="model-label" for="modelSelect">模型</label>
        <select id="modelSelect" class="model-select">
          <option>claude-sonnet-4.6</option>
        </select>
        <button class="model-refresh" type="button" title="刷新模型列表" aria-label="刷新模型列表">↻</button>
        <span class="model-status">已连接</span>
      </div>
    </footer>`
}

/* ── session sheet ─────────────────────────────────────────── */

function groupHeader(title, count, current = false) {
  return `
    <button class="session-group-header${current ? ' is-current' : ''}" type="button" aria-expanded="true">
      <span class="group-icon" aria-hidden="true"></span>
      <span class="group-title">${title}</span>
      <span class="group-count">${count}</span>
      <span class="group-chevron" aria-hidden="true"></span>
    </button>`
}

function sessionRow({ title, meta, time, glyph, tone, state = '', active = false, pinned = false, archived = false, more = true }) {
  const rowClass = `session-row${active ? ' active' : ''}${pinned ? ' pinned' : ''}${archived ? ' archived' : ''}`
  const statusClass = `session-status${state === 'running' ? ' running' : state === 'live' ? ' live' : ''}`
  return `
    <div class="${rowClass}">
      <button class="session-open" type="button" aria-label="打开会话 ${title}">
        <span class="session-avatar" data-tone="${tone}" aria-hidden="true">${glyph}<span class="${statusClass}"></span></span>
        <span class="session-body">
          <span class="session-title-row">
            <span class="session-name">${title}</span>
            <span class="session-time">${time}</span>
          </span>
          <span class="session-meta">${meta}</span>
        </span>
      </button>
      ${more ? '<button class="session-more" type="button" aria-label="会话设置">⋯</button>' : ''}
    </div>`
}

function viewMenu() {
  const option = (label, selected = false) =>
    `<button class="view-menu-option${selected ? ' is-selected' : ''}" type="button" role="menuitemradio" aria-checked="${selected}">${label}</button>`
  return `
    <div class="view-menu" role="menu" aria-label="列表视图选项">
      <div class="view-menu-group" role="group" aria-label="分组">
        <div class="view-menu-label">分组</div>
        ${option('按工作区', true)}
        ${option('平铺')}
      </div>
      <div class="view-menu-group" role="group" aria-label="排序">
        <div class="view-menu-label">排序</div>
        ${option('最近更新', true)}
        ${option('创建时间')}
        ${option('标题')}
      </div>
      <div class="view-menu-group" role="group" aria-label="归档">
        <div class="view-menu-label">归档</div>
        ${option('隐藏', true)}
        ${option('显示')}
      </div>
    </div>`
}

function sheet() {
  return `
    <div id="sessionSheet" class="sheet">
      <div class="sheet-backdrop"></div>
      <section class="sheet-panel" role="dialog" aria-modal="true" aria-label="会话列表">
        <header class="sheet-header">
          <div class="sheet-heading">
            <div class="sheet-title">会话列表</div>
            <div class="sheet-subtitle">最近 6 个</div>
          </div>
          <div class="sheet-actions">
            <button class="text-button notify-toggle" type="button" aria-pressed="true" aria-label="通知开">
              <svg class="notify-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 8a4.5 4.5 0 0 1 9 0c0 3.2 1 4.2 1.5 4.8H4c.5-.6 1.5-1.6 1.5-4.8Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8.5 15a1.5 1.5 0 0 0 3 0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
              <span id="notifyLabel">通知开</span>
            </button>
            <button class="icon-button" type="button" aria-label="切换明暗主题">◐</button>
            <button class="text-button new-session-button" type="button" aria-label="新建会话"><span class="new-session-plus" aria-hidden="true">＋</span><span class="new-session-label">新建</span></button>
            <button class="icon-button" type="button" aria-label="关闭">×</button>
          </div>
        </header>
        <div class="list-toolbar">
          <div class="session-search-bar">
            <input class="session-search" type="search" placeholder="搜索标题、目录或文件夹" autocomplete="off">
          </div>
          <button class="view-menu-button" type="button" aria-haspopup="menu" aria-expanded="true" aria-label="列表视图选项">
            <svg class="view-menu-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M4 10h12M4 14h12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="7" cy="6" r="1.8" fill="var(--bg-elevated)" stroke="currentColor" stroke-width="1.3"/><circle cx="13" cy="10" r="1.8" fill="var(--bg-elevated)" stroke="currentColor" stroke-width="1.3"/><circle cx="9" cy="14" r="1.8" fill="var(--bg-elevated)" stroke="currentColor" stroke-width="1.3"/></svg>
            <span class="view-summary">按工作区 · 最近更新 · 隐藏归档</span>
            <span class="view-chevron" aria-hidden="true"></span>
          </button>
          ${viewMenu()}
        </div>
        <div class="session-list is-grouped">
          ${groupHeader('dsh-lite', 3, true)}
          ${sessionRow({ title: '主题系统 · 视觉层', meta: '运行中 · dsh-lite', time: '刚刚', glyph: '主', tone: 0, state: 'running', active: true })}
          ${sessionRow({ title: '移动端抽屉信息密度', meta: '置顶 · dsh-lite', time: '9 分钟', glyph: '移', tone: 1, pinned: true, state: 'live' })}
          ${sessionRow({ title: '对比度复核清单', meta: '已归档 · 2 小时', time: '2 小时', glyph: '对', tone: 2, archived: true })}
          <button class="group-more" type="button" aria-expanded="false">展开其余 2</button>
          ${groupHeader('mac-native-ai', 2)}
          ${sessionRow({ title: '离线 OCR 批量跑批', meta: '运行中 · mac-native-ai', time: '31 分钟', glyph: '离', tone: 3, state: 'running' })}
          ${sessionRow({ title: '语音转写语言包', meta: 'mac-native-ai', time: '昨天', glyph: '语', tone: 4 })}
          <button class="group-more" type="button" aria-expanded="false">展开其余 4</button>
        </div>
        <div class="list-more">
          <button class="load-more-button" type="button">加载更多</button>
          <span class="list-more-hint">共 12 个 · 已显示 6</span>
        </div>
        <div class="sheet-foot">
          <span>DSH Lite · 低流量模式</span>
          <button class="lang-toggle" type="button" aria-label="切换到英文">EN</button>
        </div>
      </section>
    </div>`
}

function dialog() {
  return `
    <div id="dialog" class="dialog">
      <div class="dialog-backdrop"></div>
      <div class="dialog-card" role="dialog" aria-modal="true" aria-labelledby="dialogTitle">
        <div class="dialog-grip" aria-hidden="true"></div>
        <h2 id="dialogTitle" class="dialog-title">删除这个会话？</h2>
        <p class="dialog-message">「主题系统 · 视觉层」及其草稿会被移除，此操作不可撤销。</p>
        <div class="dialog-actions" data-layout="stack">
          <button class="dialog-action primary" type="button">取消</button>
          <button class="dialog-action danger" type="button">删除</button>
        </div>
      </div>
    </div>`
}

/* ── scenes ────────────────────────────────────────────────── */

const SCENE_BUILDERS = {
  chat: () => `
    <div id="app">
      ${topbar('主题系统 · 视觉层', '运行中 · 已加载 theme.css')}
      ${goalBar()}
      ${messages()}
      ${composer()}
    </div>`,
  menu: () => `
    <div id="app">
      ${topbar('主题系统 · 视觉层', '运行中 · 输入 / 查看指令')}
      <main id="conversation" class="conversation">
        <div id="messages" class="messages">
          <div class="bubble user">还有哪些指令可用？</div>
          <div class="bubble assistant">
            <p>输入 <code>/</code> 会列出当前模型支持的指令，方向键选择，回车补全。</p>
          </div>
        </div>
      </main>
      ${composer({ commandMenu: true })}
    </div>`,
  sheet: () => `
    <div id="app">
      ${topbar('主题系统 · 视觉层', '运行中 · 3 个文件已改')}
      ${goalBar()}
      ${messages()}
      ${composer()}
    </div>
    ${sheet()}`,
  dialog: () => `
    <div id="app">
      ${topbar('主题系统 · 视觉层', '运行中 · 已加载 theme.css')}
      ${messages()}
      ${approvalCard()}
      ${composer({ banner: true, image: true })}
    </div>
    ${dialog()}`,
  cards: () => `
    <div id="app">
      ${topbar('主题系统 · 视觉层', '等待你的回答')}
      <main id="conversation" class="conversation"></main>
      ${approvalCard()}
      ${questionCard()}
      ${composer({ queue: true })}
    </div>`,
}

/* ── embed mode: render the stage and theme it ─────────────── */

function readParam(name, allowed) {
  const value = new URLSearchParams(window.location.search).get(name)
  return allowed.includes(value) ? value : null
}

function renderEmbed() {
  document.body.classList.add('is-embed')
  const chrome = document.getElementById('previewChrome')
  if (chrome !== null) chrome.hidden = true
  const stage = document.getElementById('stage')
  if (stage === null) return

  const family = readParam('family', FAMILIES.map((entry) => entry.id))
  const mode = readParam('mode', ['light', 'dark', 'auto'])
  const scene = readParam('scene', SCENES.map((entry) => entry.id)) ?? 'chat'

  stage.hidden = false
  stage.innerHTML = SCENE_BUILDERS[scene]()

  void import('../../public/theme.js').then((theme) => {
    // Only override what the URL asks for; everything else keeps whatever
    // theme.js resolved from storage / OS / defaults.
    if (family !== null) theme.setThemeFamily(family, { persist: false })
    if (mode !== null) theme.setColorMode(mode, { persist: false })
    document.documentElement.dataset.previewScene = scene
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.__previewReady = true
    }))
  })
}

/* ── chrome mode: controls, live frame, six-up grid ────────── */

function renderChrome() {
  const liveFrame = document.getElementById('liveFrame')
  const gridPane = document.getElementById('gridPane')
  const livePane = document.getElementById('livePane')
  const gridToggle = document.getElementById('gridToggle')
  const status = document.getElementById('previewStatus')
  const familyControl = document.getElementById('familyControl')
  const modeControl = document.getElementById('modeControl')
  const sceneSelect = document.getElementById('sceneSelect')
  if (!liveFrame || !gridPane || !livePane || !gridToggle || !status || !familyControl || !modeControl || !sceneSelect) return

  const state = { family: 'claude', mode: 'light', scene: 'chat', grid: false }

  const frameUrl = (family, mode, scene) =>
    `./theme-preview.html?embed=1&family=${family}&mode=${mode}&scene=${scene}`

  const sync = () => {
    const family = FAMILIES.find((entry) => entry.id === state.family)
    const mode = MODES.find((entry) => entry.id === state.mode)
    const scene = SCENES.find((entry) => entry.id === state.scene)
    liveFrame.src = frameUrl(state.family, state.mode, state.scene)
    status.textContent = `${family.label} · ${mode.label} · ${scene.label}`
    for (const button of familyControl.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.family === state.family))
    }
    for (const button of modeControl.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode))
    }
    livePane.hidden = state.grid
    gridPane.hidden = !state.grid
    gridToggle.setAttribute('aria-pressed', String(state.grid))
    if (state.grid) buildGrid()
  }

  const buildGrid = () => {
    if (gridPane.childElementCount > 0 && gridPane.dataset.scene === state.scene) return
    gridPane.dataset.scene = state.scene
    gridPane.replaceChildren()
    for (const family of FAMILIES) {
      for (const mode of MODES) {
        const cell = document.createElement('figure')
        cell.className = 'preview-cell'
        const frameWrap = document.createElement('div')
        frameWrap.className = 'preview-cell-frame'
        const frame = document.createElement('iframe')
        frame.title = `${family.label} · ${mode.label}`
        frame.src = frameUrl(family.id, mode.id, state.scene)
        frame.loading = 'lazy'
        frameWrap.append(frame)
        const caption = document.createElement('figcaption')
        caption.textContent = family.label
        const meta = document.createElement('span')
        meta.textContent = `${mode.label} · ${family.id}/${mode.id}`
        caption.append(meta)
        cell.append(frameWrap, caption)
        gridPane.append(cell)
      }
    }
  }

  familyControl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-family]')
    if (button === null) return
    state.family = button.dataset.family
    sync()
  })
  modeControl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-mode]')
    if (button === null) return
    state.mode = button.dataset.mode
    sync()
  })
  sceneSelect.addEventListener('change', () => {
    state.scene = sceneSelect.value
    buildGrid()
    sync()
  })
  gridToggle.addEventListener('click', () => {
    state.grid = !state.grid
    sync()
  })

  sync()
}

if (EMBED) renderEmbed()
else renderChrome()