# DSH Lite

[English](README.en.md)

[![test](https://github.com/T-splines/dsh-lite/actions/workflows/ci.yml/badge.svg)](https://github.com/T-splines/dsh-lite/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D22-brightgreen.svg)](https://nodejs.org/)

为 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 设计的**低流量、高专注** Web / PWA 界面。

DSH Lite 存在有两个核心原因：

1. **最小化使用过程中的持续流量消耗**：当你在外通过手机、平板或笔记本经 WireGuard 等私网远程连接家里的 DSH 时，避免拉取庞大的全量投影、工具轨迹与历史附件而烧掉移动流量。前端静态壳只在首次加载并由 Service Worker 缓存，后续使用不再重复下载，因此界面完全不需要为了省流而做得简陋。
2. **过滤无效信息，保护有限的注意力**：人的注意力很稀缺。完整 Web UI 面向重度工程排障与全量控制，而 Lite 主动把低价值的工程噪声从日常对话视图中拿掉，只保留真正推动问题解决的高信噪比信息与交互，让手机、平板与桌面端都能获得更清爽、顺手的专注体验。

核心能力：

- 会话标题、运行状态、搜索、重命名、置顶、归档 / 恢复、按 Workspace 分组与折叠；
- 当前模型与思考强度、上下文占用、当前目标；
- 只加载最后一段对话，按需向前翻页；
- 队列编辑 / 删除 / 插话、斜杠命令；
- `ask_user_question` 与完整页面同步显示——默认的 legacy 阻塞模式和带 `callId` 的 timed 模式都支持；任一边先答、另一边自动收起；超时后的补答同样支持；
- 未发送草稿按会话保存，切换或刷新不丢失；
- Claude / Codex / macOS 三套视觉家族，各支持浅色 / 深色 / 跟随系统；主题是独立标准层，功能只调用 `--ds-*` 令牌与 `.ds-*` 原语；
- PWA 离线壳、代码块一键复制、Markdown 表格；
- 中文 / English 界面自动跟随浏览器语言，可一键切换并记住选择；
- 全端响应式布局：手机全屏、折叠屏 / 小平板双栏、手机横屏紧凑模式、桌面端全屏双栏工作台（左侧常驻会话栏 + 右侧居中黄金阅读宽度），同一套一次缓存的静态资源。

页面本身不含会话数据；所有数据都通过 DSH 现有的 `connection.fetch` 通道读取，沿用 DSH 的 Host / Origin 校验与 cookie 登录，不引入第二套认证。

> **网络边界**：Lite 不内置公网穿透、隧道、中继或第二套认证。官方只支持局域网或用户自建的私有网络（推荐 WireGuard，也兼容 Tailscale 等 overlay）；公网直接暴露和 Cloudflare Tunnel 不属于官方支持范围。原因、WireGuard 配置与验收见 [docs/networking.md](docs/networking.md)。

> 非官方插件。它使用 DSH 的公开服务缝隙（`sessionQuery`、`sessionController`、`sessionProjections`、`commands`、`workspaceController`、`typertGateway.hasLiveClient`），问答卡通过 `typertGateway` 的 Remote pending 事件与完整页面共享同一归属；这部分带运行时能力探测，接口变化时会自动退回单边仲裁。不需要修改上游代码。

| 深色 | 浅色 |
| --- | --- |
| ![深色主页](docs/screenshots/main-dark.png) | ![浅色主页](docs/screenshots/main-light.png) |
| ![深色会话列表](docs/screenshots/sheet-dark.png) | ![浅色会话列表](docs/screenshots/sheet-light.png) |

| 平铺视图（带文件夹标签） | 折叠屏双栏（800px） | 手机横屏 |
| --- | --- | --- |
| ![平铺视图](docs/screenshots/sheet-flat-dark.png) | ![折叠屏双栏](docs/screenshots/foldable-dark.png) | ![手机横屏](docs/screenshots/landscape-dark.png) |

| 审批卡 | 图片输入 | 运行信息 |
| --- | --- | --- |
| ![审批卡](docs/screenshots/approval-dark.png) | ![图片输入](docs/screenshots/images-dark.png) | ![运行信息](docs/screenshots/insights-dark.png) |

| 新会话位置 | 权限模式 | English UI |
| --- | --- | --- |
| ![新会话位置](docs/screenshots/workspace-dark.png) | ![权限模式](docs/screenshots/permissions-dark.png) | ![English UI](docs/screenshots/i18n-en-dark.png) |

| 会话设置 | 已归档 | 问答卡 |
| --- | --- | --- |
| ![会话设置](docs/screenshots/dialog-dark.png) | ![已归档](docs/screenshots/archive-dark.png) | ![问答卡](docs/screenshots/question-dark.png) |

桌面端会切换为全屏双栏工作台（1440×900）：

![桌面端](docs/screenshots/desktop-dark.png)

截图由 [`e2e/screenshots.mjs`](e2e/screenshots.mjs) 从一个一次性 dsh 实例自动生成，模型是本地假模型；画面里的工作区、会话标题、提问与回复全部来自虚构脚本 [`e2e/fake-scripts.mjs`](e2e/fake-scripts.mjs)，不含任何真实会话内容。界面同时提供中文和英文。

## 主题

三套视觉家族不是三份 CSS 分支，而是同一个标准层里的六套色板。`theme.js` 只负责“选哪个家族、哪种明暗”，`theme.css` 把 `style.css` 已有的组件变量重映射到语义令牌；新功能只需要使用 `--ds-*` 与 `.ds-*`，不需要知道当前主题。切换即时生效，选择保存在本地，也可以跟随系统 Appearance。契约、令牌表、原语与对比度见 [docs/design-system.md](docs/design-system.md)。

| Claude | Codex | macOS |
| --- | --- | --- |
| ![Claude 浅色](docs/themes/claude-light.png) | ![Codex 浅色](docs/themes/codex-light.png) | ![macOS 浅色](docs/themes/mac-light.png) |
| ![Claude 深色](docs/themes/claude-dark.png) | ![Codex 深色](docs/themes/codex-dark.png) | ![macOS 深色](docs/themes/mac-dark.png) |

会话抽屉底部的外观面板负责家族与模式切换：

![外观面板](docs/themes/appearance-panel.png)

## 为什么需要它

完整 Web UI 为全量工程能力设计：打开会话要拉取完整投影基线，列表刷新会触碰所有会话的投影，工具调用详情、附件与旧回合都会进入页面。但在日常使用中，你往往需要同时满足两件事：**远程连接省流量**（比如手机/平板通过 WireGuard 回家），以及**界面信息高信噪比**（不被满屏工具轨迹和工程细节分散注意力）。

“精简”指的是**通信协议与信息架构的克制**，而不是把前端界面做得简陋——静态壳只加载一次就进本地缓存，把界面打磨得清爽、现代、顺手不会增加任何持续流量。DSH Lite 的数据取舍很直接：

- **列表**只取最近的会话标题与轻量元数据，每页 30 条，需要时再加载下一页；
- **搜索**在服务端覆盖全部会话与全部归档，不只搜索已加载的那一页；
- **打开会话**只取最后 12 条可见消息，单条最多 12,000 字符；
- **轮询**带上 `after=cursor`；没有新事件时服务端返回空的 `messages`，只更新状态字段；
- **不加载**工具调用、附件、trace、旧回合与全量投影；
- 静态资源一次性缓存，后续导航不再请求 JS / CSS / 图标。

## 功能

### 会话

- 单列表按 Workspace 分组（可切换平铺）、标题 / 目录 / 文件夹搜索、运行 / 空闲 / 冷会话状态；
- 视图菜单统一管理列表：按工作区 / 平铺；最近更新 / 创建时间 / 标题排序；隐藏 / 显示 / 仅归档。置顶优先，分组可折叠，每组水位线 5 行且运行中会话会自动抬升，可「展开其余」或收起；未分组会话排在最后；
- 搜索时自动切换为扁平结果，并标出每条会话所属的文件夹；新宿主服务端按 Workspace 标题匹配，旧宿主用已加载行做同样的补充匹配；
- 旧宿主没有 `workspaceId` 时，按会话 cwd 与 Workspace 规范路径精确匹配归组；升级重启后以宿主返回的 `workspaceId` 为准；
- 新建会话，可选 agent preset；
- 重命名会话（同步回完整页面）；
- 置顶 / 取消置顶，置顶会话排在列表前部；
- 归档会话（运行中的会话会先确认是否停止当前回合）；
- 「已归档」标签页按需加载，每页 30 条，可继续加载；搜索覆盖全部归档；
- 活跃与归档列表都显示总数与已加载数量。

### 对话

- 默认只显示最后一段；「加载上一段」按需回溯；
- `after` 增量轮询，避免重复传输；
- Markdown：标题、列表、引用、分隔线、链接、行内代码、代码块、表格、删除线；
- 代码块复制按钮（Clipboard API，失败时回退到旧式复制）；
- 模型失败、指令失败、上下文压缩失败会显示为错误气泡；
- 贴底「↓ 最新」按钮，长会话滚动后一键回到底部；
- 多行输入，回车只换行，发送必须点按钮；
- 未发送的输入按会话保存到 localStorage，切换会话、刷新页面都不会丢；
- 图片：拍照 / 相册选择，浏览器端压到长边 1600px 的 WebP/JPEG，单图 ≤ 2 MB、单条 ≤ 4 张；可只发图片；未发送的图片只存在内存，切换会话会清空；
- `ask_user_question` 会显示为问答卡，支持单选、多选、自定义回答和跳过；
- 问答卡同时出现在完整页面和 Lite；Lite 的回答会结算同一个 Remote pending 事件，完整页面的卡片收到正常的 cancel 帧后自动收起，不需要切换页面；
- 不带 `callId` 的默认 `legacy` 阻塞模式同样镜像：Lite 按「同一 agent + 同一组问题」认出宿主的 pending 事件并结算，完整页面的卡片照常收起；完整页面没打开时，问题也能在 Lite 直接回答；
- `approval`（权限审批）会显示为审批卡：只在 Lite 正在轮询该会话时由手机持有，可“拒绝”或“允许一次”，不提供“始终允许”；页面隐藏或停止轮询 45 秒后交还完整页，5 分钟兜底。

### 控制

- 队列消息编辑、删除、插话；
- 斜杠命令补全与执行（包括 `/compact`、`/goal`、`/plan` 等 preset 命令）；
- 目标暂停 / 继续 / 编辑 / 删除；
- 模型选择、思考强度、模型目录手动刷新；
- 运行中显示当前活动行：最后一条待完成工具的名称、目标、用时和并行数；没有工具时显示“正在生成回复”；不加载工具参数/输出全文；
- 完成感知：回合从运行中变为结束时，页面存活会显示页内横幅；在会话抽屉里主动开启「通知」并授权后，页面在后台时用慢轮询检测结束，发出浏览器通知并在标题加未读点；不使用推送服务，关闭页面或被系统杀掉不保证提醒；
- 计划模式徽标：处于 plan 模式时标题栏显示 `Plan`，点按执行 `/plan off`；切换中显示 `Plan…` 并暂时禁用；
- 运行信息：点上下文圆角按钮（或会话设置 → 运行信息）查看上下文占用、累计输入/输出/缓存 token、上下文构成与计划模式；明细按需请求，不进入轮询；
- 会话分叉：从会话设置分叉当前已完成回合，自动打开新会话；复制 Markdown 与导出 ZIP 复用宿主 `/api/session.markdown` 和 `/api/session.export`（需要宿主启用会话导出）；
- 新会话位置：抽屉里可选 Workspace（来自宿主 workspace registry）或输入自定义目录，不选则用默认位置；
- 权限模式：会话设置可查看并切换宿主配置的权限预设（只读/工作区写入/完全访问等）；切换立即作用于当前会话；
- 界面语言：首次按浏览器语言选择中文或英文，会话抽屉底部可一键切换，选择保存在本地；
- 上下文占用百分比、目标轮次、运行 / 等待状态。

## 省流设计

| 场景 | 传输内容 |
| --- | --- |
| 首屏 `/api/lite/bootstrap` | 最近 30 条会话标题 / 目录 / 状态 + 模型目录 + preset + 归档数量；不展开 projection |
| 列表翻页 / 搜索 | `/api/lite/sessions` 每页 30 条，只返回匹配结果与总数 |
| 打开会话 | 最后 12 条可见消息（单条上限 12k 字符） |
| 状态轮询 | `after=cursor`；无新事件时 `messages: []`，只传状态 |
| 当前工具活动 | 随状态附带一条约 200 B 的摘要；不读取工具参数/结果全文 |
| 新消息 | 最多 60 条 / 32k 字符；超出则回退为重新取一段 |
| 加载上一段 | 每次 12 条，按 500 条事件分块读取 |
| 已归档列表 | 首次进入才请求，每页 30 条；搜索同样只回传一页 |
| 归档 / 置顶响应 | 只回传成功标记与数量，不再回传完整 ID 数组 |
| 静态资源 | Service Worker 预缓存；只有版本升级时才重新请求。主题层为 `theme.css` 11.9 KB + `theme.js` 4.2 KB gzip，六套色板共用一份文件 |
| 主题切换 | 只改 `<html>` 上的两个属性与若干 CSS 变量，不请求新资源、不刷新页面 |
| 模型目录 | 服务端缓存 5 分钟；失败后 15 秒退避 |
| 命令列表 | 每个会话缓存 30 秒；可手动 `refresh=1` |

上下文占用来自 DSH 已有的 `contextPressure` 投影；目标、模型、队列也来自现成投影，不额外落盘。插件不修改会话文件，不写入额外数据库。

## 安装

要求：

- DSH `0.2.2-rc.1` 或兼容版本（`engines.dsh` 要求 `>=0.2.2-0 <0.3.0-0`）；
- Node.js >= 22；
- Cordis 4（peer dependency）。

### 从 GitHub 安装（不需要 npm）

```bash
dsh plugin --profile web add github:T-splines/dsh-lite          # 跟随 main
dsh plugin --profile web add "github:T-splines/dsh-lite#v0.6.2"  # 钉住某个 tag
```

`dsh plugin add` 原样转发给 pnpm，所以 pnpm 认的 GitHub 形式都行；本插件零依赖、没有构建步骤，从源码装不会触发 `allowBuilds` 授权。也可以装 GitHub Release 里的预构建包：

```bash
dsh plugin --profile web add https://github.com/T-splines/dsh-lite/releases/download/v0.6.2/dsh-lite-0.6.2.tgz
```

### 从 npm 安装

包名 `dsh-lite`（不带 scope），已发布到 npmjs，带 Sigstore provenance：

```bash
dsh plugin --profile web add dsh-lite            # 跟随 latest
dsh plugin --profile web add dsh-lite@0.6.2      # 钉住某个版本
```

> npm 页面在 `npm publish` 后可能滞后数分钟（registry 异步处理，`PUT` 返回 202 即受理）。

三种装法等价，按需选：npm（最省事）、GitHub tag（能钉住任意历史提交）、Release 预构建包（无需 pnpm 解析 GitHub）。

### 从源码安装

```bash
git clone https://github.com/T-splines/dsh-lite.git
cd dsh-lite
dsh plugin --profile web add "$PWD"
```

两条命令都会把依赖与 bundle 登记进 Web profile；`cordis.patch.yml` 由 `dsh.bundle.patch` 自动应用，不需要手动合并。

> ⚠️ **装完 / 升级完，必须重启 DSH。** `/api/lite/*` 路由在启动时注册，热加载只覆盖配置、不覆盖代码——重启前页面可能能打开，但新接口不在。

重启后打开：

```text
http://<DSH 主机>:<端口>/lite/
```

首次在手机上访问前，先在同一个浏览器里打开一次完整 DSH 页面（带启动 token 的链接），让浏览器拿到登录 cookie；Lite 复用这份 cookie，不单独登录。

卸载：`dsh plugin --profile web remove dsh-lite`。

### 两个页面互相怎么走

| 方向 | 入口 | 带不带会话 |
|:--|:--|:--|
| 完整页 → Lite | 左侧栏底部常驻「Lite 精简模式」按钮（设置/更多正上方）；或会话头部「⋯」菜单里的「打开 Lite 页面」；或直接访问 `/lite/` | 带：`/lite/?session=<id>`，Lite 自动打开同一会话 |
| Lite → 完整页 | 顶栏右侧常驻「完整版」按钮（手机端与桌面端均可见）；或会话侧栏底部的「完整版」按钮 | 带：Lite 先写入完整页的会话选择（`dsh.sessions.current`），完整页打开同一会话 |

桌面版（desktop app）没有地址栏，左侧栏底部与会话菜单入口让桌面用户一眼即可切入 Lite；桌面壳不允许页面新开窗口，所以 Lite 会替换当前窗口的页面，顶栏常驻的「完整版」按钮随时一键返回。

## API

所有接口都注册在 `connection.fetch` 上，沿用 DSH 的 Host / Origin 与 cookie 认证。

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `GET` | `/api/lite/bootstrap` | 会话列表、模型目录、preset、Workspace、归档数量 |
| `GET` | `/api/lite/session?id=&after=` | 会话状态 + 最新一段 / 增量消息 |
| `GET` | `/api/lite/insights?id=` | 按需读取 plan / token 用量 / 上下文构成 |
| `GET` | `/api/lite/history?id=&beforeSeq=` | 向前翻页 |
| `GET` | `/api/lite/sessions?scope=&offset=&q=` | 活跃 / 归档分页与服务端搜索 |
| `GET` | `/api/lite/archived?offset=&q=` | 已归档会话（兼容旧客户端） |
| `POST` | `/api/lite/queue` | `edit` / `remove` / `steer` |
| `POST` | `/api/lite/prompt` | 队列模式文本，可带压缩后的图片 content |
| `POST` | `/api/lite/model` | 选择模型与思考强度 |
| `POST` | `/api/lite/cancel` | 停止当前回合 |
| `POST` | `/api/lite/new` | 新建会话（可带 `agentPreset`、`workspaceId`） |
| `POST` | `/api/lite/fork` | 分叉会话（默认取最近完成回合） |
| `GET` | `/api/lite/permissions?id=` | 当前会话的权限预设与可选项 |
| `POST` | `/api/lite/permissions` | 切换当前会话权限预设 |
| `POST` | `/api/lite/rename` | 重命名会话 |
| `POST` | `/api/lite/archive` | 归档会话（可带 `stopActivity`） |
| `POST` | `/api/lite/unarchive` | 恢复归档会话 |
| `POST` | `/api/lite/pin` | 置顶 / 取消置顶会话 |
| `POST` | `/api/lite/answer` | 回答镜像到 Lite 的或超时后仍可补答的 `ask_user_question` |
| `POST` | `/api/lite/approval` | 允许一次 / 拒绝当前由 Lite 持有的权限审批 |
| `GET` | `/api/lite/commands?id=` | 当前 agent 可见的斜杠命令 |
| `POST` | `/api/lite/command` | 执行一条斜杠命令 |

## 安全与隐私

- 不新增认证方案；未登录请求会被 DSH 的 `connection.fetch` 拦截。
- 不新增网络入口：Lite 不监听新端口，也不启动隧道或中继；官方部署保持在局域网或 WireGuard / Tailscale 等私有网络内。公网暴露会绕过这层网络边界，风险由部署者承担。
- 静态页面使用严格 CSP：`default-src 'self'`，不允许内联脚本、内联样式、外部字体和外部图片。
- Service Worker 只缓存 `/lite/` 壳资源；`/api/` 请求不进入缓存，API 响应均为 `no-store`。
- 无遥测、无外部请求、无服务端额外持久化；未发送草稿只保存在浏览器 localStorage，不会离开设备。
- 未发送图片只在页面内存里，切换会话即清空；发送时图片随 prompt 交给宿主，和其他消息一样进入会话记录。
- 审批卡只在对应会话正被 Lite 轮询时出现；不持久化审批决定，默认焦点在“拒绝”，不提供“始终允许”。
- 完成通知必须由用户在会话抽屉中主动开启并授予浏览器通知权限；只在本页存活时通过慢轮询检测回合结束，不使用推送服务，页面关闭或被系统杀掉不承诺提醒。
- 归档运行中的会话需要用户在前端明确确认；是否真正停止由 DSH 的 workspace registry 执行。

## 非目标

这些能力仍建议使用完整页面：

- 文件附件（PDF / 文本等；图片已支持）、工具轨迹、文件浏览、jobs / schedules、插件设置；
- 完整历史浏览与复杂会话编排；
- 公网穿透、内网穿透、托管中继和第三方远程网关（包括 Cloudflare Quick Tunnel）；Cloudflare Named Tunnel + Access 仅在 [docs/networking.md](docs/networking.md) 中作为实验性自建方案记录，不在支持范围；
- 关掉 App 之后的推送通知（需要薄壳或宿主 webhook，P2 才评估）。

权限审批只在 Lite 正在看该会话时由手机持有；没有“始终允许”，离开会话后请求会交还完整页或以失败关闭，不会在后台替你做决定。

如果未来 DSH 移除了 gateway 的 pending 事件表，问答卡会自动退化为单边仲裁：正在查看该会话的一侧优先，否则完整页面优先；等待条会给出直达链接。

Lite 的目标不是替代完整 UI，而是在手机上用最少的流量完成“看一眼、回一句、停一下、改个设置、答一个问题”。

## 开发

无构建步骤。后端在 `lib/index.js`，前端在 `public/`。提交规范、版本号与发布流程见 [CONTRIBUTING.md](CONTRIBUTING.md)。

```bash
npm run check   # node --check 后端、前端、i18n 与 Service Worker
npm test        # node:test，无需安装依赖
```

修改后端后需要重启 DSH；静态文件按 mtime 读取，刷新页面即可看到。修改前端壳资源时，把 `index.html`、`app.js` 的 i18n / theme import、`sw.js` 的 `CACHE` 与 shell URL 统一升到同一个版本；`npm test` 会校验一致性。

界面文案：静态节点用 `data-i18n*` 标注，动态字符串统一调用 `public/i18n.js` 的 `t()`；`npm test` 会拒绝缺失翻译、占位符不一致或残留的未翻译中文。

视觉层：新组件优先使用 `--ds-*` 语义令牌与 `.ds-*` 原语，不要直接写某套主题的颜色。契约、六套色板与对比度见 [docs/design-system.md](docs/design-system.md)。

## 路线图

Lite+ 的分期、验收与硬约束见 [docs/lite-plus-plan.md](docs/lite-plus-plan.md)；每项官方功能归 Lite、归完整页还是永不做，见 [docs/parity.md](docs/parity.md)。

- P0 / P1 已完成：权限审批、图片输入、活动行、完成感知、plan 徽标、运行信息、分叉 / 导出、Workspace、权限预设、中英文界面、会话列表视图、三套主题家族；
- 候选池（按监督价值排序）：待办条、列表的"待回答 / 待审批"标记、新建会话选 Agent 预设、语音输入；
- 会话删除受宿主 API 限制暂缓；
- P2：仅在“关掉 App 也要通知”成为硬需求时评估薄壳。

## License

MIT
