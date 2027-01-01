# Changelog

## Unreleased

## 0.7.3 — 2027-01-01

### Changed

- **兼容 DSH 0.4.0（基于 `0.4.0-rc.2` 实测）**：放宽 `engines.dsh` 至 `>=0.2.2-0 <0.4.1-0`（覆盖 `0.4.0-rc.2` 及 `0.4.0` 正式版，在未验证的 `0.4.1-alpha.1` 前安全截断）；在隔离 DSH `0.4.0-rc.2` 宿主中通过语法检查、**131/131** 单元测试与 **6/6** E2E 场景（`single` / `multi` / `skip`）。/ Added DSH `0.4.0` compatibility (verified on `0.4.0-rc.2`): widened `engines.dsh` to `>=0.2.2-0 <0.4.1-0` (covering `0.4.0-rc.2` through `0.4.0` final while capping before `0.4.1-alpha.1`); syntax checks, all **131/131** unit tests, and **6/6** isolated DSH `0.4.0-rc.2` E2E scenarios (`single` / `multi` / `skip`) pass cleanly.

## 0.7.2 — 2026-12-14

### Fixed

- **兼容 DSH 0.3（0.2.x / 0.3.x 双兼容）**：放宽 `engines.dsh` 至 `>=0.2.2-0 <0.4.0-0`；模型目录读取新增对 DSH 0.3 `modelController.catalog()` 的优先调用（保留对 0.2 `sessionController.modelCatalog()` 的回退）；会话列表、会话状态与洞察读取新增 `readProjectionHints()`，优先使用 DSH 0.3 的 `sessionProjections.getProjections()` 与 `sessionProjections.getProjectionsFromCache()`（含低版本格式标题回退），并保留对 0.2 `cachedSnapshot()` 的回退，修复 DSH 0.3 下 `/api/lite/session`、`bootstrap`、模型切换及问答卡片报错问题。/ Added dual DSH `0.2.x` / `0.3.x` compatibility: widened `engines.dsh` to `>=0.2.2-0 <0.4.0-0`, updated model catalog loading to prefer `modelController.catalog()` with fallback to `sessionController.modelCatalog()`, and added `readProjectionHints()` to prefer `sessionProjections.getProjections()` / `getProjectionsFromCache()` (including `acceptLowerFormatVersion` title fallback) while keeping `cachedSnapshot()` fallbacks for DSH 0.2.

## 0.7.1 — 2026-12-08

### Added

- **主顶栏完整标题速览浮层**：点击主界面顶栏会话标题（`#titleTrigger`）即可展开轻量气泡浮层（`#titlePopover`），完整展示未截断的会话标题、工作区路径与当前状态，点击空白处、再次点击标题或按 `Esc` 立即收起（刻意不加复制按钮，保持轻量）；打开左侧会话抽屉时自动将当前选中会话滚动至可视区（`scrollIntoView`）。/ Added a lightweight topbar title popover (`#titleTrigger` → `#titlePopover`) to peek at the full unbroken session title, workspace path, and status without cluttering the header, plus automatic `scrollIntoView` for the active session row when opening the sidebar drawer.
- **按需展开的实时运行步骤轨迹（`GET /api/lite/activity`）**：常规 1.5 秒 `/api/lite/session` 轮询保持零额外流量开销；新增纯内存接口 `/api/lite/activity?id=...` 返回最近最多 15 条按时间排列的精简工具步骤（单条目标 ≤ 80 字符，不含完整参数与原始输出）。点击运行中状态条左侧（`#runningToggle`，与右侧停止按钮分离）即可在下方展开实时步骤抽屉（`#activityTrail`），展开期间随活动签名变化自动刷新，回合结束或切换会话时自动收起清空。/ Added an on-demand in-memory `/api/lite/activity?id=...` endpoint (zero extra bytes on normal 1.5s polling, up to 15 compact steps, no raw arguments or outputs) wired to a tappable `#runningToggle` and inline `#activityTrail` drawer below the running bar.

### Changed

- **移动端与桌面端顶栏、目标栏、队列栏布局精修**：将主界面顶栏会话标题与工作区/状态合并为单行（桌面端完整展开、移动端紧凑省略，点击即可展开完整标题浮层）；目标栏（`#goalBar`）改为左右分栏布局（左侧标签与目标内容、右侧操作按钮，不再在下方单独占一整行——桌面端同行常驻操作按钮，移动端默认折叠为单行摘要、展开后左右分栏呈现）；待发送/插话队列（`#queueBar`）改为**仅 1 条时直接单行展示并保留操作按钮**（点击文本可展开多行），2 条及以上才折叠为单行摘要条；同步收紧移动端输入胶囊与 `52px` 图片缩略图，适配 `claude` / `codex` / `mac` 三套主题家族深浅色模式，PWA 静态壳层版本升至 `v37`。/ Refined topbar, goal bar, and queue layouts across mobile and desktop: merged session title and workspace/status onto one clean topbar row, converted `#goalBar` to a left-content / right-actions split (always inline on desktop; collapsed single-line on mobile expanding into left/right split with zero wasted button row), rendered single-item `#queueBar` directly inline without collapsing (collapsing into a summary toggle only for 2+ items), tightened mobile composer & `52px` image chips, and bumped PWA shell to `v37`.

### Fixed

- **修复待发送与插话队列显示顺序与实际执行顺序倒置的 BUG**：后端 `queueFromInbox` 现严格按 `['next-step', 'next-turn']` 顺序聚合，确保已插话（`next-step`）条目始终显示在普通排队（`next-turn`）条目上方，与实际执行优先级一致。/ Fixed `queueFromInbox` ordering to iterate `['next-step', 'next-turn']` so steered messages always appear above queued next-turn messages, matching actual execution order.

## 0.7.0 — 2026-12-07

### Added

- **完整网页版左侧栏常驻 Lite 入口**：在宿主 `sidebar.footer.action` 槽位（「设置/更多」正上方）新增常驻「Lite 精简模式 / Lite mode」切换按钮，无论是否已选中会话均一眼可见，点击自动携带当前会话 ID 跳转 `/lite/`；同时保留原有会话行与标题栏 `⋯` 菜单入口。/ Added an always-visible "Lite mode" entry in the full page's left sidebar footer (`sidebar.footer.action`, above Settings/More) that carries over the active session into `/lite/`, alongside the existing session context-menu items.
- **Lite 全端顶栏直达完整版入口**：取消顶栏「完整版」按钮的桌面端限制，手机端与桌面端顶栏均常驻带图标的切换按钮，随时一键返回完整网页版。/ Made the top-bar "Full" switcher visible across both mobile and desktop layouts for one-tap return to the full page.
- **Lite 侧栏直接添加工作区（`POST /api/lite/workspace`）**：工作区列表底部新增轻量「+ 添加工作区」入口，输入宿主机目录路径即可调用宿主 `workspaceController.create` 注册工作区并立即切换进入，无需再切回完整版添加项目目录。/ Added `POST /api/lite/workspace` and a subtle "+ Add workspace" button at the bottom of the grouped sidebar to register an existing host directory directly from Lite.

### Changed

- **产品定位与界面审美全面升级（高完成度 × 高信噪比 × 零持续流量开销）**：明确 DSH Lite 的双核心定位——静态前端壳一次缓存不产生持续流量，界面专注于剔除低价值工程噪声并提升日常对话与决策的阅读舒适度；同步更新 `package.json` 描述、`README.md`、`README.en.md` 与 `docs/parity.md`。/ Realigned product positioning and documentation around low ongoing traffic (one-time cached static shell) and high signal-to-noise focused UX.
- **对话阅读区与气泡体系去重重构**：将所有主题家族的助手回复改为无边框、无卡片阴影的文档流排布（消除“盒子套盒子”的视觉压迫感，代码块仍保持清晰独立卡片），并将 `mac` 主题刺眼的高饱和亮蓝用户气泡收敛为沉稳的浅灰蓝 / 深石板色系；全面去重顶栏/输入区装饰光带与多余边框，转为轻盈幽灵图标按钮。/ Converted assistant replies to borderless document-flow prose across all theme families, refined `mac` user bubbles to calm slate tones, and converted chrome controls to lightweight ghost buttons.
- **侧栏信息架构与桌面端（≥900px）全屏双栏工作台重构**：桌面端废除悬空圆角手机壳，改为全高全宽双栏工作台（左侧 310–336px 固定侧栏 + 右侧 100% 铺满主区，阅读流与输入胶囊居中 820px 黄金宽度）；侧栏顶部精简为全宽「新建会话」主操作按钮 + 默认折叠的新建选项抽屉（预设/工作区按需展开），会话列表用极简状态圆点替代花哨彩色字母方块，底部收敛为单行轻量工具栏。/ Replaced the floating desktop phone-shell with a full-bleed two-pane workspace, streamlined the sidebar with a primary New Session CTA, collapsible creation options, minimal status indicators, and a clean single-row footer utility bar.
- **侧栏前后端协同降噪与待处理分诊（Attention Triage）**：后端 `/api/lite/bootstrap` 与 `/api/lite/sessions` 在零额外磁盘 I/O 下为活跃会话附加 `attention`（`approval` / `question` / `blocked`）并在审批/提问变更时立即刷新缓存；前端新增侧栏顶部「需要处理」置顶分区与琥珀色状态徽标，自动将待处理会话抬升至折叠水位线之上；移除空闲会话的蓝点与“工作区+选中行”双重蓝框高亮，改为柔和无边框选中底色，桌面端悬停渐显 `⋯` 与工作区行内 `+` 一键新建按钮。/ Added zero-I/O backend `attention` state (`approval`/`question`/`blocked`) with immediate cache invalidation; added a top "Needs attention" sidebar section with amber badges, removed idle blue dots and double blue-box highlights in favor of soft borderless active pills, and added hover-revealed `⋯` and inline workspace `+` new-session actions.
- **现代统一输入胶囊与统一 SVG 图标系统**：将手机端与桌面端的输入框、图片托盘、加图按钮、模型/思考强度选择器、刷新按钮、桌面快捷键提示（`⌘/Ctrl + Enter 发送`）与发送按钮整合为统一的圆角输入胶囊（`.composer-shell`），并用统一描边的内联 SVG 图标替换生硬字符；全面适配所有主题家族深浅色模式并刷新截图，PWA 静态壳层版本升至 `v35`。/ Unified the composer into a modern rounded input shell (`.composer-shell`) with inline SVG icons, refreshed screenshots, and bumped PWA shell version to `v35`.

### Fixed

- **对齐官方空白会话复用逻辑与桌面端侧栏选中态同步**：后端 `/api/lite/new` 现与宿主 `createInWorkspace` 对齐，在目标工作区已有未归档空白会话时自动复用（传入 `sessionId` 并返回 `reused: true`），不再反复堆叠同名空白条目；列表行透出 `blank: true` 并在前端显示为「新会话 / New session」以区分真实对话；同时修复桌面端 `openSession` 未立即重绘侧栏列表导致切换会话时高亮不跟随的 BUG。/ Aligned `/api/lite/new` with host `createInWorkspace` blank-session reuse so repeated clicks on `+` reuse an existing unarchived blank session instead of stacking duplicates, labeled blank rows as "New session", and fixed desktop sidebar active-state refresh on session switch.

## 0.6.3 — 2026-12-07

### Changed

- `package.json` `description` 改为中文主句在前、英文副句在后，本次随 `0.6.3` 一并发布至 npm 与插件市场。/ `package.json` description now leads with Chinese followed by English and ships to npm with `0.6.3`.
- PWA 静态壳层版本升至 `v31`。/ Bumped PWA shell asset version to `v31`.

### Fixed

- **审批空闲超时窗口（45s）生效**：`relayApproval` 与 `createHeldApproval` 现正确传入 `APPROVAL_IDLE_MS`（45s）而非误用 `QUESTION_LITE_ACTIVE_MS`（30s），同时 `noteLiteActivity` 的活跃记录保留窗口提升至 `max(30s, 45s)`。/ Wired `APPROVAL_IDLE_MS` (45s) into `relayApproval` and `createHeldApproval` instead of falling back to the 30s question window, and aligned activity map eviction.
- **历史分页参数校验与空事件防御**：`/api/lite/history` 拒绝空串或非整数 `beforeSeq`（返回 400）；`segmentFromArray` 与 `collectIncremental` 遇到 `null` 日志项时安全跳过，避免空指针异常。/ `/api/lite/history` now strictly rejects empty or non-integer `beforeSeq` with 400; `segmentFromArray` and `collectIncremental` safely skip `null` entries.
- **纯图片用户消息可见性**：无文本的纯图片提示在会话分段、历史分页与排队列表中不再被静默过滤，改为以 `[图片]` / `[N 张图片]` 展示并保持不可文本编辑状态。/ Image-only user prompts are now rendered as `[图片]` / `[N 张图片]` in segments, history, and the queue instead of being dropped.
- **前端交互与渲染细节修复**：将顶栏 `#planChip` 从 `<span>` 改为 `<button type="button">` 使禁用状态与键盘可达性生效；`renderInline` 先保护行内代码片段再解析链接/粗体/删除线，避免污染 `` `code` `` 内容；`sendAnswers` 清理 `waiting` 状态时同时检查待处理审批；`copyMarkdown` 检查剪贴板返回值并在失败时提示；`sw.js` 仅缓存 `GET` 且 `response.ok` 的响应；移除 `el` 对象中重复的 `sessionSearchBar` 键。/ Fixed `#planChip` element semantics (`<button type="button">`), inline-code protection in `renderInline`, `sendAnswers` waiting state when approvals remain pending, `copyMarkdown` failure feedback, `sw.js` `GET` + `response.ok` caching guard, and duplicate `sessionSearchBar` key.

## 0.6.2 — 2026-12-05

### Changed

- Wide layouts (≥720px) open the session list by default, and the desktop console (≥900px) is now a two-column grid like the foldable range: the list is a persistent sidebar with no backdrop (clicking the chat never closes it) and the console card centres in the remaining width. A user who closes the sidebar keeps it closed for the visit; a viewport that grows wide re-opens it unless they did. Selecting a session no longer closes the sidebar on wide screens.
- The desktop console header gains a "完整页面 / full page" button, so a desktop shell (where the full page's "Open in Lite" replaces the window, because the Electron host denies `window.open`) always has a one-click way back.

### Added

- Install paths that need no npm: `dsh plugin --profile web add github:T-splines/dsh-lite` (any pnpm GitHub spec) and the prebuilt tarball attached to each GitHub Release (`dsh-lite-<version>.tgz`, plus the stable name `dsh-lite.tgz` for `releases/latest/download/`). Both verified in a throwaway profile. The publish workflow now attaches the tarballs; `screenshots.json` declares the six screenshots storefronts show.

## 0.6.1 — 2026-12-02

### Added

- `test/release.test.js`: the newest CHANGELOG release must equal the `package.json` version, releases must descend by semver, and an `Unreleased` block must stay on top.
- `.githooks/pre-commit`: privacy gate that scans staged additions for private home paths, secret-looking assignments, and common token shapes. Enable with `git config core.hooksPath .githooks`.
- `CONTRIBUTING.md` / `CONTRIBUTING.en.md`: commit conventions, 0.x version levels (incremental change = patch, new capability = minor), and the atomic release checklist.
- `e2e/`: real-host end-to-end harness (`npm run test:e2e`). It starts a throwaway `dsh web` in an isolated `DSH_HOME` on an OS-picked port, has a fake model call `ask_user_question`, and proves the whole chain — Lite card → Lite answer → the answer reaching the model — without touching a running instance or needing an API key. `npm run verify` chains check, unit tests, and this e2e.
- CI gains a Windows job and the e2e job; `.github/workflows/publish.yml` publishes to npm through OIDC trusted publishing on `v*` tags, enforces tag == `package.json` == newest CHANGELOG release, and creates the GitHub Release from the CHANGELOG section.
- `SECURITY.md` and issue templates (bug report, feature / scope question).
- `docs/parity.md`: every official web capability classified as Lite / full page / never, with reasons and a value-ordered candidate pool.
- README screenshots are now generated by `e2e/screenshots.mjs` from a throwaway host whose model replays the fictional conversations in `e2e/fake-scripts.mjs` (the fake model gains a `scripted` scenario). Earlier screenshots had been taken by hand from a real instance and showed real session titles and messages despite the README claiming mock data; the generator makes the claim true and reproducible. Unreferenced hand-taken images (theme `*-sheet` variants, the app shots under `docs/design-previews/`) are removed; the design harness and its two exports stay.
- Two-way navigation between the two pages. The full page's session header "More actions" menu gains "打开 Lite 页面 / Open in Lite" (client bundle `lib/client.js`, registered through the host's `contextMenus` like its own "Open In…" entry), which opens `/lite/?session=<id>`. Lite's session drawer footer gains a "完整页面" button that first writes the full page's session selection (`dsh.sessions.current`) so the full page reopens the same session. A desktop shell has no address bar; the menu item is how its users reach Lite at all. Verified in a real browser against a throwaway host (`e2e/browser-nav.mjs`, optional — needs Playwright).

### Changed

- README (Chinese and English) documents the answer-card behaviour for both request shapes and links the contributing guide.
- Empty-answer prompts on the card now say "choose or type an answer, or skip this question" (or "type an answer, or skip this question" for free text) instead of "answer or skip first", which promised a per-question skip that did not exist.
- The e2e run covers three scenarios — a single question; three questions with a "(Recommended)" label, a multi-select, and free text; and a middle question skipped — against the same throwaway dsh web.

### Fixed

- `ask_user_question` in the default `legacy` blocking mode (no `callId`) is now mirrored on Lite as an answerable card, exactly like timed questions. Lite keys that card by a synthetic id and settles the gateway's pending event by agent plus question identity, so the full-page card still receives its normal cancel frame — and a question can now be answered from Lite even when no full page is connected. Before, Lite only forwarded such requests, which left a phone-only user with nothing but the running-activity line while the card sat on the full page.
- A question request Lite cannot key (no live agent or session) is forwarded untouched to the full page instead of being rejected with `NO_PROVIDER`.
- Answer card: every question has its own "Skip this question" toggle, which sends the protocol's explicit `selected: []` for that question only — the host card's semantics. Before, the only way past an unanswered question was the card-level "Skip", which silently discarded every answer already drafted. The card-level button is now "Skip all" and asks for confirmation in-page when any question has been answered.
- Answer card: when a single-select question has both a chosen option and custom text, Lite now sends `selected: []` with the `custom` (custom replaces the choice, as the host card and `dsh-tool-ask-user` document); multi-select questions still send both. Before, the model received a contradictory choice and free text.

## 0.6.0 — 2026-11-26

### Added

- Three visual families — Claude, Codex, and macOS — each with light and dark palettes. The appearance panel in the session drawer footer switches family and mode; Auto follows `prefers-color-scheme` and reacts to OS changes without a reload. The existing header ◐ button still flips light/dark and now records an explicit mode.
- Theme runtime (`public/theme.js`): `initTheme`, `setThemeFamily`, `setColorMode`, `toggleColorMode`, `getTheme`, and `THEME_FAMILIES` / `COLOR_MODES` metadata. It owns `<html data-theme-family data-theme data-theme-mode>`, the `dsh-lite:themechange` event, `theme-color` / `color-scheme` meta sync, and best-effort persistence under `dsh-lite:theme-family` / `dsh-lite:theme`.
- Theme layer (`public/theme.css`): semantic `--ds-*` scales (type, spacing, radii, motion, shadows), six palettes, a one-to-one contract that remaps the existing `--bg` … `--desk-shadow` variables, component refinements, and `.ds-*` primitives. Features can use the standard tokens/primitives without knowing the active family.
- `docs/design-system.md`: DOM contract, API, token inventory, primitive catalogue, family personalities, WCAG contrast results, and a checklist for new features.
- Theme screenshots for all six combinations and the appearance panel under `docs/themes/`; the design harness and six-up previews live under `docs/design-previews/`.

### Changed

- PWA shell bumped to v27; `theme.css` and `theme.js` are served from the plugin whitelist and precached by the service worker. `npm run check` now validates `theme.js`, and tests enforce asset routes plus theme version alignment across `index.html`, `app.js`, and `sw.js`.
- `npm test` grew theme metadata, setter, palette-contract, asset-route, and version-alignment checks; all 100 tests pass.
- Source assets now total ~65.5 KB gzip (app, i18n, style, theme, sw), still precached once and no new runtime dependencies.
- README (Chinese and English) documents the theme layer and links the design system.

## 0.5.1 — 2026-11-26

### Added

- The session drawer is now one list grouped by Workspace, with a view menu for Workspace / Flat grouping, Recent / Created / Title sorting, and Hide / Show / Only-archived filtering. Pinned sessions lead every group, groups follow the host's workspace order, ungrouped sessions come last, collapsed groups persist locally, and the current session's group is highlighted.
- Group waterlines start at 5 rows but automatically rise to cover running sessions (up to 50); “show more” advances in 5-row steps and the last step becomes “collapse”.
- Search always falls back to a flat result list and labels each row with its folder. Server-side search matches Workspace titles; older hosts are supplemented from already-loaded rows so folder search works before a restart.
- Bootstrap and paged rows carry `workspaceId` / `workspaceTitle` / `createdAt`, so grouping and creation sorting need no extra request and no full projection load. The registry entity may expose `id` or the wire `workspaceId`; both are accepted.
- Older hosts that omit `workspaceId` fall back to an exact canonical-cwd match against Workspace paths. This mirrors the registry's own header validation and keeps real Workspaces grouped before the host is restarted; once the field is present (including null) it is authoritative.
- Responsive pass: a one-row drawer header down to 320px, a real two-pane layout at 720–899px (foldables and small tablets; the drawer becomes a sticky sidebar), compact phone landscape chrome, and unchanged desktop console.

### Changed

- Documented the LAN-first network boundary: official support is a LAN or a user-managed private network (WireGuard recommended); Lite ships no public tunnel, relay, or second auth. Cloudflare Named Tunnel + Access is recorded as an experimental, user-managed option only. See `docs/networking.md`.
- The drawer header shows icon-only notification / new-session actions below 900px, shortens the subtitle, and keeps actions on one line. The view button is icon-only so search keeps the full row at 320px.
- PWA shell version bumped to v26; refreshed the session drawer, archive, workspace, English, flat, foldable, and landscape screenshots.

## 0.5.0 — 2026-11-25

### Added

- Permission approvals now appear as a Lite card while that session is being polled by the phone. Reject or allow exactly once; there is no always-allow. An idle page hands the request back after 45 seconds, and a 5-minute cap fails closed.
- Image messages: pick or shoot a photo, compress it in the browser to a 1600px long edge in WebP/JPEG (≤ 2 MB each, ≤ 4 per message), and send it with or without text. Image-only messages are accepted; unsent images are memory-only.
- A running turn now shows one activity line: the latest pending tool name, display target, elapsed time, and parallel count, or “generating a reply” between tools. It reads boundary events only, never full arguments or results.
- Plan mode now has a header badge: `Plan` while active (tap to run `/plan off`) and `Plan…` while switching.
- Run insights: tap the context pill, or choose Session settings → Run insights, for context occupancy, cumulative input/output/cache read/write tokens, prompt composition, and plan state. The detail route is fetched on demand and stays out of status polling.
- Session settings can fork the completed-turn prefix and open the new Session, copy the complete transcript as Markdown (`/api/session.markdown`), or download the host-exported session ZIP (`/api/session.export`). The dialog scrolls on short screens.
- The session drawer lists the host's Workspaces, accepts a custom directory, and can create the next Session there; Automatic keeps the default location.
- Session settings can read and switch the host's permission presets. The dialog lists each preset's effect and marks the current one; the switch applies to the current Session immediately.
- Completion awareness: a live page shows an in-page banner when a turn goes idle. An opt-in Notifications toggle in the session drawer grants a slow hidden-page poll, a browser notification (service worker first, page constructor fallback), an unread title dot, and a `?session=` deep link when the notification is tapped. No push service; a closed or killed page is not guaranteed to notify.
- Full English UI: the first visit follows the browser language, a one-tap switch in the session drawer persists the choice, and dynamic cards, dialogs, banners, placeholders, and ARIA labels are localized. A completeness test fails if a source string or translation is missing.
- PWA shell version bumped to v24 and `i18n.js` added to the precache list.
- Refreshed every README screenshot at v24 and added approval, image input, run insights, new-session location, permission mode, and English UI shots.

## 0.4.5 — 2026-11-25

### Fixed

- `ask_user_question` no longer fails with `no answer surface can hold this question` on every call. The blocking tool (mode `legacy`, the default) sends a request without `wait.callId`; Lite treated that as a holdable card, failed to key it, and rejected with `NO_PROVIDER` before the full page ever saw it. Requests without a call id now pass straight through to the full-page answerer, and only call-id-keyed (timed) requests are mirrored.

## 0.4.4 — 2026-11-07

### Changed

- Desktop (≥900px) now uses a centered console panel: a floating 1024px frame with an 800px reading column, rounded corners, shadow, dotted backdrop, desktop-sized side drawer and dialogs, hover states, and thin scrollbars.
- Mobile polish: header subtitle now reads `目录 · 状态`, bubbles cap at 92%, the send target is 44px, conversation spacing is tighter, and the goal row wraps cleanly at 320px.
- Refreshed all README screenshots and added a 1440×900 desktop shot.
- Documented the DSH `0.2.2-rc.1` baseline to match `engines.dsh`.
- PWA shell version bumped to v12.

## 0.4.3 — 2026-11-07

### Changed

- The answer card now mirrors on both the full page and Lite instead of being owned by one side. Lite settles the same Remote pending event a full-page tab would, so whichever side answers first makes the gateway cancel the other card. No more switching to the full page to answer a blocking question.
- A blocking question answered locally after the Remote bridge reports `NO_PROVIDER` still works, and the pending-event lookup retries briefly while the gateway opens the event.
- On a DSH build without the gateway's pending-event table, the previous one-surface arbitration remains as a runtime feature-detected fallback.

## 0.4.2 — 2026-11-06

### Changed

- Declare `engines.dsh: ">=0.2.2-0 <0.3.0-0"` (verified on dsh 0.2.2-rc.1; 64 tests pass).

## 0.4.1 — 2026-11-05

### Fixed

- A blocking `ask_user_question` no longer hangs forever when no full page is connected. Lite registers ahead of the host's Remote bridge, claims the question while that session is being polled in Lite, otherwise delegates to a live full page, and holds it as a Lite answer card when neither surface is available (ten-minute limit, cancellation cleanup).
- If the phone stops polling before answering and a full page is connected, the untouched request is handed to the full page instead of being stranded on a silent phone.
- Answers to a held question are validated against the exact question IDs before the tool call is resumed.

### Changed

- The answer card accepts the new `live` state; its note distinguishes "sent back to the waiting model" from "becomes a new user message".
- PWA shell version bumped to v11.

## 0.4.0 — 2026-11-04

### Added

- Server-side paging and search for active and archived sessions (`/api/lite/sessions`), with totals, load-more, and archive-tab search across the full archive.
- Answer card for timed-out but still-answerable `ask_user_question` calls: single-select, multi-select, optional detail, custom text, and explicit skip (`/api/lite/answer`).
- Per-session composer drafts stored in localStorage; restored after switching sessions or reloading.
- Markdown tables (horizontally scrollable) and strikethrough.
- A "打开完整页面" link in the waiting bar for questions still held by the full-page answerer.

### Changed

- Archive, unarchive, and pin responses no longer echo the full `archivedSessionIds` / `pinnedSessionIds` arrays; they return only the outcome and counts.
- The active list now reports `activeTotal` / `activeHasMore` and exposes a load-more row.
- PWA shell version bumped to v10.
- New `::selection`, focus-visible, question-card, and paging styles.

## 0.3.0 — 2026-11-04

### Added

- Session rename, pin/unpin, archive, and restore, with a lazy-loaded archived tab.
- Archived count and archived state in the session header.
- Light theme (system-following) plus a manual dark/light toggle.
- Session avatars, status dots, tabs, skeletons, and an in-page action dialog.
- Per-code-block copy button and a richer empty state.
- `npm run check` for syntax validation.

### Changed

- PWA shell version bumped to v7.
- Session list rows are now structured for touch targets and per-session actions.
- Success notices use a green banner tone instead of the error style.

## 0.2.0 — 2026-11-03

### Added

- Context-pressure meter, goal phase/rounds, reasoning-effort selection.
- New-session preset picker, session search, jump-to-latest, richer Markdown.
- Preset-scoped slash commands (fixes missing `/compact`, `/goal`, `/plan`).
- Manual model catalog refresh and command cache refresh.

## 0.1.0 — 2026-11-02

- Initial low-traffic mobile surface: compact session list, last-segment loading,
  incremental polling, queue controls, goal controls, model selection, and PWA shell.
