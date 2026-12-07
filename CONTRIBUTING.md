# 参与开发

dsh-lite 是非官方的 DSH 插件：宿主内的轻量 PWA 页面。动手前先读 [README.md](README.md)（[English](README.en.md)）。

## 开发环境

- Node.js ≥ 22（见 `engines.node`）。**无构建步骤、无需安装依赖。**
- 后端 `lib/index.js`，前端 `public/`，测试 `test/*.test.js`（`node:test`）。

```bash
npm run check     # node --check 后端、前端、i18n、主题与 Service Worker
npm test          # 单测 + 发布卫生检查（CHANGELOG 与 package.json 对齐等）
npm run test:e2e  # 真实宿主端到端：隔离 DSH_HOME 起临时 dsh web（需 dsh + pnpm，Node ≥ 24）
npm run verify    # 以上三层一次跑完；发布前至少跑这个
```

e2e 不碰正在运行的实例（独立 `DSH_HOME`、随机端口、假模型），做法与前置见 [e2e/README.md](e2e/README.md)。

修改后端后需要重启 DSH；静态文件按 mtime 读取，刷新页面即可。**例外：新增前端模块文件**（例如新的 `public/*.js` 被 `app.js` import）——它的路由在启动时注册，不重启就是 404，而新的 `app.js` 已经即时生效，页面会因模块加载失败而白屏（2026-12-02 踩过：`question-answers.js`）。改已有文件的内容不需要重启；加文件需要。前端壳资源（`index.html` / `app.js` / `sw.js`）的版本号规则见 README「开发」。

## 提交规范

- 格式 `type: description`，`type` 取 `feat` / `fix` / `docs` / `refactor` / `test` / `chore`；描述用中文，与现有历史一致。
- **一个逻辑任务一个提交**；`git bisect` 要能定位到单个改动，`git revert` 要能只回滚一件事。
- **版本号 bump 不混进 feat / fix 提交**——它只属于发布提交（见下）。
- 从 `main` 切分支 → 提交 → PR；CI（`npm run check` + `npm test`）必须绿。

## 版本号（SemVer，0.x 口径）

版本号描述的是**对外发布**，不是提交次数。只有发布时才 bump，一次发布一个版本：

| 级别 | 什么时候用 | 本仓库的例子 |
|:--|:--|:--|
| patch `0.0.1` | bug 修复、渐进迭代、UI/交互打磨、服务既有控件的辅助查询接口、纯文档 | 会话列表按 Workspace 分组、视图菜单、响应式布局、移动端渐进式披露、顶栏标题速览、按需查询运行步骤 |
| minor `0.1.0` | 真正新增一类用户能力面 / 新子系统：新模块、支撑新能力面的 API 路由、新卡片类型 | 主题层、审批卡、图片输入、完成感知、桌面全屏双栏重构 |
| major | 破坏性变更：路由、配置项、DSH 兼容区间 | — |

判据：**渐进改动一律 patch，哪怕改了几百行或新增了辅助查询接口**；minor 留给“用户多了一类能做的事”。同一晚或短周期连续两个 minor 基本说明定级错了。

## 发布流程

每次发布必须原子对齐：`package.json` 版本 = git tag = GitHub Release（发 npm 时 = npm 版本）。

1. 开发期间把变更记到 `CHANGELOG.md` 顶部 `## Unreleased` 下，按 `Added / Changed / Fixed / Removed` 分组。
2. 发布提交 `chore(release): vX.Y.Z`：**只改两个文件**——`package.json` 的 `version`，以及 `CHANGELOG.md`（把 `Unreleased` 改成 `## X.Y.Z — YYYY-MM-DD`，再在顶部新开一个空的 `## Unreleased`）。
3. `npm run check && npm test` 必须绿。`test/release.test.js` 会核对 CHANGELOG 最新版本 == `package.json`、版本按 semver 降序、顶部有 Unreleased。
4. `git tag -a vX.Y.Z` 打在发布提交上，推送 `main` 与 tag。**之后的动作全部由 CI 完成**，不要手工建 Release 或手工 `npm publish`：
   - `publish.yml` 在 tag 推送后跑测试与版本门，经 OIDC trusted publishing 发 npm（无任何长期 token），再建 GitHub Release（正文取 CHANGELOG 对应小节，附 `dsh-lite-<ver>.tgz` 与固定名 `dsh-lite.tgz`）。
   - 若这一版已由人工发过 npm，发布步骤会跳过，**Release 仍然会建**——市场从 Release tag 读版本。
5. 验收按顺序做完，缺一不可：workflow 绿 → `npm view dsh-lite@X.Y.Z version --prefer-online` 拿到版本 → registry tarball HTTP 200 → 在隔离 `DSH_HOME` 真装一次 → `releases/latest/download/dsh-lite.tgz` 返回 200。
   - `npm publish` 成功时 registry 回的是 `PUT 202`，页面与 `npm view` 可能滞后几分钟；**不要因一时查不到就重复发布**。
   - `npm install` 报 `ETARGET` 而 registry 明明有该版本时，先加 `--prefer-online` 或 `--loglevel=http` 排除本地 packument 缓存，再怀疑发布。
6. **已发布 / 已推送的 tag 永不移动**；坏版本发新 patch。

## 隐私：仓库按公开标准维护

从第一次提交起就假定仓库会被公开——历史里的个人信息事后删不干净。**禁止提交**：密钥与凭据、真实姓名 / 邮箱 / 手机号、私有路径（`/Users/<name>/`、`/home/<name>/`）、内网 IP 与域名、设备标识。文档里用占位符（`<name>`、`example.com`、`192.168.1.0/24` 这类教程网段）。

- 提交身份用 noreply 邮箱：`git config user.email "<id>+<name>@users.noreply.github.com"`。
- 启用 pre-commit 门禁（拦截私有路径、密钥赋值、常见 token 形态）：

  ```bash
  git config core.hooksPath .githooks
  ```

  如果 `.git/hooks/` 里已经有其他工具（如 IDE）装的钩子，不要用上面这条（它会遮蔽整个目录），改为把 `.githooks/pre-commit` 链接或复制为 `.git/hooks/pre-commit`。
- 门禁是兜底不是保证：内网 IP、私有域名靠发布前人工审计。
