# 端到端（真实宿主）

> `npm run test:e2e` —— 起一个**临时的 dsh web**，让假模型调用 `ask_user_question`，证明 Lite 出卡 → Lite 作答 → 答案回到模型。

## 为什么需要这一层

单测里的 gateway 是假的。真实链路是三件事的协作：Lite 的镜像记录、宿主 Remote bridge 的转发、gateway 按**内部 uuid** 键的 pending 事件。legacy 阻塞模式（默认、无 `callId`）在真宿主上此前根本出不了卡——单测全绿，只能在手机上人工发现。这一层把它变成一条命令。

## 怎么跑

```bash
npm run test:e2e                 # 全流程，约 5 秒
node e2e/run.mjs --prepare-only  # 只准备隔离 profile（调试用）
```

前置：`dsh` 在 PATH（或 `DSH_BIN=` 指定）、`pnpm`（`dsh plugin add` 会转交给它）、**Node ≥ 24**（`@deepseek-ai/dsh@0.2.2-rc.5` 要求 node ≥ 24.9，node 22 会在准备阶段失败，与被测代码无关）。

测已发布版本：`PLUGIN_SPEC='<npm 包名>@<版本>' npm run test:e2e`。

## 它做了什么

| 步骤 | 做法 | 隔离手段 |
|:--|:--|:--|
| 准备 | `dsh --profile web --dump-config` 建空 profile → `dsh plugin add <工作树>` → 写入假 provider 的 `cordis.patch.yml` | `DSH_HOME=$WORK/home`，不读不写 `~/.dsh` |
| 起宿主 | `dsh --profile web --no-open --port 0` | OS 随机端口；不碰 3080 上的生产实例 |
| 假模型 | `e2e/fake-llm-server.mjs`：第 1 次请求返回 `ask_user_question` 工具调用，第 2 次起把收到的工具结果回显成文本 | 127.0.0.1，`apiKeyEnv: FAKE_KEY=dummy`，不需要任何真实 key |
| 驱动 | `e2e/drive.mjs`：banner 取 token → 换 cookie → `session/create` → `session/prompt` → 轮询 `/api/lite/session` 等卡片 → `/api/lite/answer` → 等回合结束并断言模型文本含答案 | 只用公开的 web RPC 与 `/api/lite/*` |
| 清理 | 结束时杀掉临时宿主与假模型的进程树（Windows 用 `taskkill /T`） | — |

判定通过的三个事实：卡片 `state === 'live'` 且带合成 `callId`（`legacy:<agent>:<n>`）；`/api/lite/answer` 返回 `accepted: true`；模型最终文本含 `ANSWER-RECEIVED` 与该场景期望的答案片段。

三个场景（`E2E_SCENARIOS` 可改，默认全部）：

| 场景 | 假模型出的题 | Lite 的作答 | 守住的事 |
|:--|:--|:--|:--|
| `single` | 1 道单选 | 选 `Yes` | 基本链路 |
| `multi` | 单选（含 "(Recommended)"）+ 4 项多选 + 自由文本 | 选 / 多选 / `custom` | 三种题型一次回传；`custom` 随行 |
| `skip` | 同 `multi` | q1 选、**q2 `selected: []`**、q3 `custom` | 协议级"跳过"到达模型，邻题答案不丢 |

答案拼装的语义（单题跳过、custom 替代单选、多选并存）在前端纯模块 `public/question-answers.js`，由 `test/question-answers.test.js` 守；e2e 守的是宿主链路对这几种答案形状的透传。

## 可选：真浏览器双向跳转（`e2e/browser-nav.mjs`）

Playwright 不是项目依赖，所以不在 `npm run verify` 里。它验证完整页 ↔ Lite 的两个入口：完整页头部 "More actions → 打开 Lite 页面" 带着 `?session=` 落到 Lite 并显示同一对话；Lite 抽屉底部「完整页面」按钮回到完整页并重新打开同一对话（靠写入 `dsh.sessions.current`，扁平 `{sessionId}` 格式已实测被宿主接受）。

```bash
node e2e/run.mjs --prepare-only                                   # 只准备隔离 profile
printf 'DEEPSEEK_API_KEY: dummy\n' > /tmp/dsh-lite-e2e/home/.credentials.yaml   # 过首次启动的 API-key 引导门
(SCENARIO=chat PORT=8798 node e2e/fake-llm-server.mjs &)          # 直接回文本的假模型
(cd /tmp/dsh-lite-e2e && DSH_HOME=$PWD/home FAKE_KEY=dummy dsh --profile web --no-open --port 0 > web.log 2>&1 &)
node e2e/browser-nav.mjs --log /tmp/dsh-lite-e2e/web.log
```

踩过的坑：手动起宿主时漏 `FAKE_KEY` 会让回合起步即失败（假 provider 的 `apiKeyEnv`）；Lite 读到 `?session=` 会立刻 `replaceState` 清掉 URL，断言要看 `performance` 的 navigation entry；头部菜单按钮的 aria-label 是 "More actions"，侧栏那个才叫 "More"。

## README 截图（`e2e/screenshots.mjs`）

所有截图都从这里生成，**不要手工截图**：手工截的是真实实例，会把真实会话带进公开仓库。生成器复用 `run.mjs` 起隔离宿主，假模型跑 `SCENARIO=scripted`——按用户 prompt 里的关键词回放 [`fake-scripts.mjs`](./fake-scripts.mjs) 里的虚构对话，所以画面里的工作区、标题、提问、回复都是脚本写的。

```bash
node e2e/screenshots.mjs                 # 全部 → docs/screenshots、docs/themes
node e2e/screenshots.mjs --only=sheet,theme
```

两个机制要知道：**审批卡只在手机正在轮询该会话时才留给 Lite**（`lib/index.js` 的 `relayApproval`），所以审批那张是先开页面、再发 prompt 触发的；**沙箱拒绝不是审批**——宿主只在模型带着 `sandbox_permissions` 重试时才问用户，所以脚本里的 `write` 带升级请求，会话预先切成只读。

## 在 Win11 桌面版上测

desktop 只是壳，引擎、gateway 与 Remote bridge 和 `web` profile 是同一套。所以不需要重启正在忙碌的桌面版：在同一台机器上 `node e2e/run.mjs` 起临时 `web` 实例即可，脚本跨平台（`%TEMP%\dsh-lite-e2e`）。前提是该机器有 node ≥ 24、pnpm、dsh。

## 不覆盖什么

浏览器里的真实渲染（卡片长什么样、点按手感）与"完整页面同时在线时任一边先答"的双客户端场景——后者由单测用假 gateway 覆盖，前者靠真机走查。
