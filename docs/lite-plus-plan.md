# Lite+ 计划（2026-11-25 起）

> 目标：在 dsh-lite 的“宿主内轻页面”架构上，只补 4 个会卡住手机日用的洞。
> 原则：不引入运行时、不做三端原生、不建插件平台；所有新增能力都可降级，接口缺失时退回完整页。
> 依据：2026-11-25 的 dsh-lite × dsh-Go 内部调研（不随仓库发布）。

## 范围

| 阶段 | 内容 | 状态 |
|:--|:--|:--|
| P0-1 | 权限审批卡：`approval/request` waterfall、Lite 持有/让位、`/api/lite/approval`、卡片 UI | 已完成（单测 + 真实宿主：workspace-write 下工作区外 bash 触发审批，允许一次后执行） |
| P0-2 | 图片输入：拍照/相册、前端压缩、prompt content image、大小/数量上限 | 已完成（单测 + 真实宿主：红色测试图发送并被模型识别） |
| P0-3 | 当前工具活动行：工具名/目标/用时/步骤数，不加载完整轨迹 | 已完成（单测 + 真实宿主：`bash · sleep 3; printf…` 与用时） |
| P0-4 | 完成感知：未读标题点、页内横幅、页面存活时的 Notification API | 已完成（单测 + 真实宿主：前台横幅、后台慢轮询、未读标题、Service Worker 通知、深链） |
| P1 | plan 徽标、token/上下文明细、导出/分叉/删除、工作区切换、英文 UI | 已完成：plan 徽标、运行信息、分叉、复制 Markdown、导出 ZIP、Workspace/自定义目录、权限预设切换、中英文界面；删除受宿主 API 限制暂缓 |
| P1.5 | 会话列表对齐 DSH Web：文件夹分组/平铺、置顶优先、最近/标题排序、折叠与水位线；窄屏/横屏/折叠屏布局 | 已完成（单测 + Playwright 交互与多视口截图）；待 DSH 重启后用真实 Workspace 回归 |
| P1.6 | 视觉层与主题：Claude / Codex / macOS × 浅色 / 深色 / 跟随系统；`theme.js` 标准 API、`theme.css` 令牌与 `.ds-*` 原语、外观面板 | 已完成（100 项单测 + Playwright 六套组合、键盘操作、持久化、系统跟随、320px 无溢出、无控制台错误） |
| P2 | 薄壳（Android 优先）或宿主侧 webhook，仅在“关掉 App 也要通知”成为硬需求时做 | 不做 |

明确不做：手机内嵌 DSH 运行时、三端原生宿主、原生插件协议/SDK/市场、终端/文件/jobs/schedule/设置/插件管理、酒馆/宠物/分享 Worker、公网穿透/托管中继/第三方远程网关。

## 网络边界（2026-11-25 决定）

- 官方支持范围：局域网，或用户自建的私有网络（WireGuard 推荐，Tailscale 等 overlay 可用）。
- Lite 不新增网络入口：不监听新端口、不启动隧道/中继、不引入第二套认证。
- 公网直接暴露、Cloudflare Quick Tunnel、第三方托管网关不在支持范围；Cloudflare Named Tunnel + Access 仅作为实验性自建方案记录，不进入 P0/P1 验收。
- 理由：Lite 是高权限面板；DSH 浏览器会话是单一共享身份，没有设备级撤销；PWA 需要稳定 origin。详见 [networking.md](networking.md)。

## 硬约束

- 代码 ≤ 10–12k 行；首屏 JS+CSS ≤ 75 KB gzip（P1.6 主题层加入后由 50 KB 调整；当前约 65.5 KB，六套色板共用一份文件）；无新运行时依赖。
- 不新增认证；所有 API 继续走 `connection.fetch`；CSP 不变。
- 不新增网络入口：不监听新端口、不启动隧道/中继；仅沿用 DSH 现有 Web 入口。
- 不修改 DSH 引擎，不打补丁；宿主接口缺失时自动降级。
- 每个能力单独提交、单独测试；不把“已提交能编译”说成“可工作”。

## P0-1 验收

- Lite 无完整页在线、且当前会话正在被 Lite 轮询时，审批请求由 Lite 持有并在会话状态里返回。
- 有完整页在线且 Lite 不在看该会话时，请求交给完整页（`next()`）。
- Lite 页面隐藏/停止轮询超过空闲窗口：有完整页则交还，没有则以 `unavailable` 失败关闭。
- 用户可“拒绝”或“允许一次”；不提供“始终允许”；默认焦点在拒绝。
- 回答后 waterfall 返回 `'rejected'` / `'allowed-once'`；重复/过期回答返回 409。
- 请求被 `AbortSignal` 撤回时清理卡片，返回 `'cancelled'`。

## P0-2 验收

- 图片在浏览器端压缩后随 prompt 提交；单图、单条数量与服务端字节上限可验证。
- 超限/类型不支持时明确报错，不静默丢图；纯文本路径不变。
- 文件（PDF 等）不在本阶段，继续走完整页。

## P0-3 验收

- 会话状态返回一条紧凑活动信息；无工具时为空。
- 不加载工具参数/输出全文；目标字符串截断；事件 id 去重；轮询流量不增加额外请求。

## P0-4 验收

- 回合从 running 变为 idle 时，页面存活则显示未读点/横幅；Notification API 仅在用户授权后使用。
- 页面关闭/被系统杀掉不承诺通知；文案明确说明。

## P1 验收

- plan 徽标跟随 `plan` projection：active 时显示 `Plan`，pending 时显示 `Plan…` 并禁用；点按执行 `/plan off`。
- 运行信息按需请求 `/api/lite/insights`，显示上下文占用、累计输入/输出、缓存读写、上下文构成与 plan 状态；状态轮询只多一个紧凑 plan 字段。
- 360px 以下主界面隐藏上下文按钮时，仍可从会话设置进入运行信息。
- 会话设置可分叉已完成回合，成功后自动打开新会话；可分叉失败时显示宿主错误。
- 导出 ZIP 直接使用宿主 `/api/session.export`，不经过 Lite 后端中转；宿主未启用时由浏览器显示失败，不静默成功。
- 复制 Markdown 读取宿主 `/api/session.markdown`，走现有剪贴板 helper；失败时提示，不显示成功。
- 新会话位置支持 Workspace 或自定义绝对目录；自定义目录使用 `cwd` 创建，不注册新 Workspace。
- 已知 DSH 未暴露稳定的会话删除接口，P1 暂不实现删除，继续走完整页或手工清理。
- 新会话位置来自宿主 `workspaceRegistry.list()`；选择后通过 `sessionController.create({ workspaceId })` 创建，未选择时保持宿主默认。
- 权限模式来自宿主 `permissionPresets.catalog()/current()/set()`；只对可解析到 agent 的会话开放，宿主未挂载时返回 `lite/unsupported`。
- 英文 UI：静态壳通过 `data-i18n*` 标注，动态文案统一走 `public/i18n.js`；首次按 `navigator.languages` 选择，抽屉底部可切换，选择存入 `dsh-lite:lang`；单测校验静态/动态 key、占位符与遗留中文，Playwright 校验中英文切换、持久化与窄屏布局。
- 真实宿主回归（DSH 重启后）：`/lite/i18n.js` 200；`insights` / `permissions` 读取 200；权限切换与恢复成功；Markdown 复制、ZIP 导出、英文切换、Workspace 列表均通过；无控制台错误。分叉 / 新建会话会新增真实会话，未在真机执行。

## 会话列表与响应式（2026-11-26）

对齐 DSH Web 的 Workspace 浏览模型，不新增接口请求：

- 单列表，默认按 `workspaceRegistry.list()` 的顺序分组，未分组固定最后；视图菜单可切平铺。组内置顶优先，再按最近更新 / 创建时间 / 标题排序。
- 视图菜单统一管理：分组（按工作区 / 平铺）、排序（最近更新 / 创建时间 / 标题）、归档（隐藏 / 显示 / 仅归档）。活跃/归档标签页移除；搜索跟随归档过滤，并始终扁平显示文件夹标签。
- 每组水位线基础 5 行；运行中的会话会自动把水位线抬到其所在行（上限 50），「展开其余」每次增加 5 行，全部显示后变为「收起」。组头可折叠，折叠状态存 `localStorage`；当前会话所在组高亮。
- 搜索覆盖标题、目录与 Workspace 标题。新宿主由后端匹配；旧宿主没有 Workspace 字段时，前端用已加载行按文件夹标签补充匹配。
- 旧宿主兼容：行缺少 `workspaceId` 时，用 cwd 与 Workspace 规范路径做精确匹配（对应 registry 的 header 校验）；字段存在时（包括 null）以宿主为准。后端同时接受 registry 的 `id` 与 wire `workspaceId`。
- 响应式断点：≥900px 桌面控制台不变；720–899px 抽屉变固定侧栏、主界面移到右栏；≤899px 抽屉头部只留图标；≤360px 收紧标题与上下文按钮；横屏且高度 ≤560px 压缩预选/搜索的纵向间距，给列表留出至少 150px。

## 验证

- `npm test`（每个里程碑新增用例全绿）、`npm run check`。
- Playwright 交互（mock 新/旧 payload）：分组顺序与置顶、折叠/持久化、运行中自动抬升水位线、展开/收起、平铺与全部排序、归档隐藏/显示/仅归档、文件夹标题搜索、视图选项持久化、中英文切换、320px 单行头部与无横向溢出、800px 双栏网格、横屏列表高度、桌面抽屉宽度；无应用控制台错误。
- 真实宿主（重启前，旧 payload）：`/lite/` 已按 cwd 精确匹配显示 `cvec-Novel / rea-lab / ai / ruinforge / 未分组` 五组；`仅归档` 显示 327 个归档、首屏 30 条分页；证明全部未分组的问题已修复。
- 真实宿主（重启后）：确认 `/api/lite/bootstrap` 的行带 `workspaceId`/`workspaceTitle`/`createdAt`，分组与排序以宿主字段为准；再走一遍审批/图片/活动行。
- 桌面与手机各看一次布局；不破坏现有问答卡/队列/目标/命令。

## 提交策略

- 一个逻辑改动一个 commit，中文 message 写清“改了什么 + 怎么验收”。
- 版本号只在发布提交 `chore(release): vX.Y.Z` 里 bump，与 tag / Release 原子对齐；细则见 [CONTRIBUTING.md](../CONTRIBUTING.md)。
- 远端：私有仓 `T-splines/dsh-lite`，`main` 直接推送（线性历史，无 merge）。

## 开源前收口（2026-12-02 起）

> 定位：**极致精简、克制的 dsh-Go**——借它的功能地图和协议语义做规格，不借它的运行时、三端宿主、插件平台与 AGPL 代码。项目早于 dsh-Go 发布，目标是卡点清零后尽快开源。
> 顺序：A → B → C；D 的每一步都要用户明确批准。

### A. 卡点：Lite 页面必须能回答 `ask_user_question`

| # | 项 | 状态 |
|:--|:--|:--|
| A1 | legacy 阻塞模式（默认、无 `callId`）镜像为 Lite 问答卡：合成键 + 按「agent + 问题身份」结算宿主 pending 事件；建不了键的请求透传不饿死 | ✅ 193a89d，107/107 |
| A2 | 推送 A1 到 origin | ⏳ |
| A3 | 真实宿主回归 | ✅ **隔离 e2e 已验证**（`npm run test:e2e`：隔离 `DSH_HOME` 起临时 dsh web 0.2.2-rc.5，假模型调用 legacy `ask_user_question` → Lite 出卡 `legacy:<agent>:1` → `/api/lite/answer` accepted → 模型收到 `ANSWER-RECEIVED [Yes]`，4–6 秒）。生产实例已由测试会话在真实 Lite 页面作答成功（2026-12-02 01:44 报告） |
| A4 | 问答卡交互修正（来自测试会话报告）：每题独立「跳过此题」（协议级 `selected: []`，不再整组丢答案）；整组按钮改「全部跳过」且已答题时页内确认；单选 + custom 时 custom 替代单选（对齐宿主卡片与 dsh-tool-ask-user）；空题文案区分有无选项；答案拼装抽成纯模块 `public/question-answers.js`（8 条单测）；e2e 增加 `multi` / `skip` 两场景 | ✅ |
| A5 | 两页互通：完整页会话头部 "More actions" 菜单加「打开 Lite 页面」（client bundle `lib/client.js`，走宿主 `contextMenus`，带 `/lite/?session=`）；Lite 抽屉底部加「完整页面」按钮（写 `dsh.sessions.current` 后跳 `/`）。桌面版无地址栏，第一条即桌面用户到达 Lite 的方式 | ✅ 真浏览器验证（`e2e/browser-nav.mjs`） |

### B. 开源准备：对照三个已开源的 T-splines 插件

参考对象：`dsh-web-fallback-chain` / `dsh-llm-resilience` / `dsh-compaction-policy-engine`（均在 `~/ai/agent-tools/dsh/plugins/`，已发布 npm + GitHub Release + 市场条目）。

| # | 项 | 状态 |
|:--|:--|:--|
| B1 | 差距表 | ✅ 三者共性：scoped 包 `@magic6/*`、`engines.node>=20` + `engines.dsh`、`files` 白名单、`prepublishOnly`、CI 三 job（ubuntu 矩阵 + windows + 真实宿主 e2e）、`publish.yml`（OIDC 可信发布 + tag==package.json==CHANGELOG 校验 + GitHub Release）、`SECURITY.md`、issue 模板。dsh-lite 原有：CI 仅 ubuntu 单 job、无 publish、无 SECURITY/模板、`files` 携带 9.9 MB 截图 |
| B2 | 补齐 | ✅ CI 加 windows + e2e job；`publish.yml`（适配 `## X.Y.Z — 日期` 格式）；`SECURITY.md`；bug/feature issue 模板；`prepublishOnly`；`files` 收窄为 `docs/*.md`（包 143 kB / 21 文件）；`npm run verify` 串三层；跨平台 e2e 编排器 `e2e/run.mjs` |
| B2′ | CI 首次运行结果 | ⏳ 本机无 GitHub token 看不到 Actions；需人工看 https://github.com/T-splines/dsh-lite/actions （e2e job 首跑） |
| B3 | README「安装」段：改为 `dsh plugin --profile web add`（npm / 源码两种路径）、说明必须重启的原因、卸载命令；手工编辑 `package.json` 的旧写法删除（e2e 已证明 CLI 一步到位） | ✅ 5b67d99。待办：首次 publish 后检查 npm 页面上相对路径截图是否渲染（npm 会按 `repository` 改写相对链接；不渲染则改 raw.githubusercontent 绝对链接） |
| B4 | 开源前审计 Gate 1（干净检出 `5b67d99`）：`npm run check` ✓、`npm test` 107/107 ✓、全历史隐私扫描 `/Users/<name>` 0 / token 形态 0 / 非 noreply 邮箱 0 ✓、作者仅 `magic <magic@users.noreply.github.com>` ✓、`npm pack --dry-run` 143.7 kB / 21 文件 ✓、`package.json` == CHANGELOG 最新 == 远端 tag `v0.6.0` ✓、钩子与 CI/publish 工作流齐备 ✓ | ✅ 2026-12-02 |

### C. 参考 dsh-Go：精简克制的功能边界

| # | 项 | 状态 |
|:--|:--|:--|
| C1 | 产出 [docs/parity.md](parity.md)：按官方网页端六个功能区逐项标注「Lite 已做 / Lite 候选 / 完整页 / 永不做」并给理由；dsh-Go 的 `official-parity.md` 只作完整性检查表（AGPL，不抄文本与实现） | ✅ |
| C2 | 候选池（按监督价值）：① 待办条 ② 列表的"待回答 / 待审批"标记 ③ 新建会话选 Agent 预设 ④ 语音输入。每条进开发前须能回答"宿主接口缺失时怎么降级" | ✅ 已写入 parity.md 与 README 路线图；开发排期待用户定 |

### D. 开源动作（逐个确认，不自主执行）

| # | 项 | 状态 |
|:--|:--|:--|
| D1 | 仓库转公开（2026-12-02 完成）：公开仓库 `T-splines/dsh-lite` 从 `release/v0.6.1` 生成无父种子提交（`96c9dd7`，tag `v0.6.1`），私有完整历史归档在 `T-splines/dsh-lite-dev`；description / topics 已设；`main` 保护 = 必需检查 `test (22)` / `test (24)` / `test-windows` / `e2e` + 线性历史；GitHub Release `v0.6.1` 已建（旧 tag 只存在于私有历史） | ✅ |
| D2 | ✅ **npm 已发布（2026-12-05）**。首发由用户在终端手工完成（`npm login --auth-type=web` + `cd /tmp/public-dsh-lite && npm publish --access public`，隔离 npmrc 不碰 `~/.npmrc` 的 `@magic6` token）：`dsh-lite@0.6.1` 于 14:01Z 上线，tarball 与 tag `v0.6.1` 树逐字节一致。用户随后在 npm 网页配好 trusted publisher（GitHub Actions · `T-splines` · `dsh-lite` · Workflow `publish.yml` · Environment 留空），`v0.6.2` 由 OIDC 全自动发布成功（exchange HTTP 201，带 Sigstore provenance，无任何长期 token）。npm 上另有一个建包时自动生成的 `0.0.0-stage` 占位版本（2 文件 / 330 字节，不带 latest 标签，无害；网页 Manage versions 无可删入口） |  |
| D3 | 市场目录 PR：条目 `data/plugins/T-splines__dsh-lite.yml` 已在 fork 分支 `add-dsh-lite`（category `ui`，双语描述，`tarball:` 指向 `releases/latest/download/dsh-lite.tgz`）；**定时：2026-12-03 04:00 自动开 PR**（PR 不依赖 npm；用户 12-02 晚确认不等 npm，尽快提）；条目与 PR 正文已备好，恢复定时或手动执行都可以（目录硬门槛「仓库满 1 天」已于 12-03 03:22 满足）。`screenshots.json` 已随仓库声明 6 张展示图 | ✅ **PR #20717 已于 2026-12-03 16:38 合并**，条目 `data/plugins/T-splines__dsh-lite.yml` 已在上游 main（raw 200），目录上架完成。（注：API 建 PR 需经典 public_repo token，细粒度 PAT 不够，所以当时由用户点提交） |
| D4 | 三端实机测试（2026-12-05）：macOS（Node 26）121/121 + 隔离宿主 e2e + Playwright 1440/800/390 含运行中拉伸；Windows 桌面版内实测（v0.6.1）；**Debian 10 实机**（VM，glibc 2.28）在 Node 22/24 下 121/121，并用真实 Chromium 对 mock 后端验证宽屏布局：1440 侧栏常驻 360px、卡片让到 x=388 宽 1024；800 折叠屏网格；390 全宽不变。Node 18 下 3 项失败（`MockTimers.enable({apis})` 为 Node 20+ API），低于 `engines.node >=22` 的声明，非缺陷 |  |