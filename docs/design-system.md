# 视觉层与主题系统

DSH Lite 的前端只有两种扩展面：

1. **功能代码写结构，不写颜色。** 新组件优先用 `theme.css` 里的 `.ds-*` 原语与 `--ds-*` 语义令牌。
2. **主题替换只发生在标准层。** `theme.js` 决定家族与明暗，`theme.css` 只负责令牌、组件精修与皮肤。

页面没有构建步骤、没有外部字体与 CDN，样式与脚本都满足 `style-src 'self'` / `script-src 'self'`。

## 文件与加载顺序

```html
<link rel="stylesheet" href="/lite/style.css?v=27">
<link rel="stylesheet" href="/lite/theme.css?v=27">
...
<script type="module" src="/lite/app.js?v=27"></script>
```

`app.js` 静态导入 `theme.js`，`theme.js` 被导入时会自行初始化一次。`theme.css` 必须在 `style.css` 之后加载：它通过重声明同名变量覆盖基础皮肤，不修改 `style.css` 的任何规则。

| 文件 | 职责 |
|:--|:--|
| `style.css` | 应用布局与旧版深色/浅色默认值 |
| `theme.css` | 尺度、六套色板、令牌契约、组件精修、`.ds-*` 原语、家族个性 |
| `theme.js` | 家族/模式状态、持久化、`prefers-color-scheme` 跟随、浏览器 chrome 颜色 |
| `app.js` | 只调用 API，不直接写 `data-theme-*` 或主题色 |

## DOM 契约

```html
<html
  data-theme-family="claude|codex|mac"
  data-theme="light|dark"
  data-theme-mode="light|dark|auto">
```

- `data-theme-family`：视觉家族。
- `data-theme`：**解析后**的明暗，CSS 永远不会看到 `auto`。
- `data-theme-mode`：用户选择，仅供 UI 回显（面板选中的是“跟随系统”还是显式明暗）。
- 存储键：`dsh-lite:theme-family`、`dsh-lite:theme`（无值表示 `auto`）。
- 每次应用后派发 `document` 事件 `dsh-lite:themechange`，`detail` 为 `ThemeInfo`。
- `theme.js` 会同步所有 `<meta name="theme-color">`，并移除它们的 `media` 属性，避免地址栏颜色与页面不一致。

## API（`public/theme.js`）

```js
import {
  THEME_FAMILIES, COLOR_MODES, THEME_CHANGE_EVENT,
  initTheme, setThemeFamily, setColorMode, toggleColorMode,
  getTheme, isThemeFamily, isColorMode,
} from './theme.js?v=27'
```

```js
getTheme()
// { family: 'mac', mode: 'auto', resolvedMode: 'light', prefersDark: false }

setThemeFamily('claude')   // 持久化并派发事件
setColorMode('dark')       // 持久化并派发事件
toggleColorMode()          // 在解析后的明暗之间切换，结果变为显式 light/dark
initTheme()                // 幂等；默认按“存储 > 文档属性 > 默认值”解析
```

`THEME_FAMILIES` / `COLOR_MODES` 提供本地化的 `label` 与 `description`；UI 不自行维护第二份文案表。

现有外观面板（`#appearancePanel`）就是标准调用方：它只渲染 `THEME_FAMILIES` / `COLOR_MODES`，点击后调用 setter，并监听 `THEME_CHANGE_EVENT` 重建选中态。

## 令牌

### 语义颜色

功能代码只应使用语义令牌，不要直接写六套色板里的 hex。

| 类别 | 令牌 |
|:--|:--|
| 背景与表面 | `--ds-bg` `--ds-bg-elevated` `--ds-surface` `--ds-surface-2` `--ds-surface-3` |
| 文本 | `--ds-text` `--ds-text-soft` `--ds-text-muted` `--ds-text-faint` `--ds-heading` `--ds-strong` |
| 描边 | `--ds-border` `--ds-border-strong` `--ds-active-border` `--ds-focus` |
| 强调 | `--ds-accent` `--ds-accent-2` `--ds-accent-soft` `--ds-accent-fill` `--ds-accent-fill-2` `--ds-on-accent` |
| 状态 | `--ds-ok` `--ds-warn` `--ds-danger` `--ds-success-bg` `--ds-waiting-bg` `--ds-error-bg` `--ds-error-text` |
| 浮层 | `--ds-overlay` `--ds-menu` `--ds-scroll` `--ds-topbar` `--ds-composer` |
| 气泡 | `--ds-user` `--ds-user-2` `--ds-user-border` `--ds-user-text` `--ds-assistant-edge` |

`theme.css` 的契约层把 `style.css` 已有变量（`--bg`、`--panel`、`--accent`、`--text`…）一一映射到 `--ds-*`，所以旧组件不需要改名就能换肤。

### 尺度

| 类别 | 令牌 |
|:--|:--|
| 字体 | `--ds-font-sans` `--ds-font-serif` `--ds-font-mono` |
| 字号 | `--ds-text-2xs` … `--ds-text-display` |
| 行高 | `--ds-leading-tight` `--ds-leading-snug` `--ds-leading-body` `--ds-leading-relaxed` |
| 间距 | `--ds-space-0` … `--ds-space-16`（4px 基准） |
| 圆角 | `--ds-radius-xs` … `--ds-radius-xl` `--ds-radius-pill` |
| 动效 | `--ds-duration-*` `--ds-ease-*` |
| 阴影 | `--ds-shadow-1` `--ds-shadow-2` `--ds-shadow-3` |
| 焦点 | `--ds-focus-width` `--ds-focus-offset` `--ds-focus-ring` |

## 原语

`theme.css` 第 6 节提供可直接调用的类。功能代码应组合这些类，而不是复制颜色或圆角。

| 原语 | 说明 |
|:--|:--|
| `.ds-surface` `.ds-card` `.ds-card__title` `.ds-card__meta` `.ds-divider` | 表面、卡片、分隔线 |
| `.ds-btn` + `--primary` `--secondary` `--ghost` `--danger` `--icon` | 按钮；选中态用 `aria-pressed="true"` 或 `.is-selected` |
| `.ds-chip` `.ds-badge` + `--ok` `--warn` `--danger` | 标签、状态徽标 |
| `.ds-segmented` `.ds-segmented__item` | 分段控件 |
| `.ds-input` `.ds-select` | 输入与下拉 |
| `.ds-row` `.ds-row__body` `.ds-row__title` `.ds-row__meta` | 列表行 |
| `.ds-group-header` `.ds-group-header__count` | 分组头 |
| `.ds-dialog` `.ds-dialog__title` `.ds-dialog__message` | 对话框 |
| `.ds-sheet` `.ds-popover` `.ds-menu` `.ds-menu-item` `.ds-menu-sep` | 抽屉、浮层、菜单 |
| `.ds-avatar` + `--sm` `--lg` | 头像 |
| `.ds-skeleton` + `--text` | 骨架屏 |

示例：

```html
<article class="ds-card">
  <h2 class="ds-card__title">会话标题</h2>
  <p class="ds-card__meta">2 分钟前 · 运行中</p>
  <button class="ds-btn ds-btn--primary" type="button">打开</button>
</article>
```

## 六套配色与对比度

| 家族 | 明暗 | `--ds-bg` | 正文/背景 | 次要文字/背景 | 强调/背景 |
|:--|:--|:--|--:|--:|--:|
| Claude | light | `#faf9f5` | 15.97 | 5.50 | 5.89 |
| Claude | dark | `#1b1916` | 15.14 | 6.69 | 6.67 |
| Codex | light | `#f6f6f7` | 16.73 | 5.86 | 5.60 |
| Codex | dark | `#0b0c0e` | 16.50 | 6.87 | 8.87 |
| macOS | light | `#f2f2f7` | 15.25 | 5.95 | 5.65 |
| macOS | dark | `#1c1c1e` | 15.25 | 6.61 | 4.66 |

- 正文、次要文字、主要强调色在六套组合里均达到 WCAG AA（≥ 4.5:1）。
- `--ds-text-faint` 是对比度较低的第三级文字（2.9–5.2:1），只用于时间戳、计数等非关键信息，不承载操作或必要说明。
- `--ds-on-accent` 在强调填充上的对比度为 4.93–6.89:1。

## 家族个性

| 家族 | 字体 | 圆角/密度 | 强调色 | 特征 |
|:--|:--|:--|:--|:--|
| Claude | 标题衬线，正文系统无衬线 | 柔和、偏松 | 赤陶 | 编辑式留白、暖纸层次 |
| Codex | 无衬线 + 等宽元信息 | 紧凑 | 青绿 | 石墨底、高对比、终端感 |
| macOS | 系统无衬线 | 系统圆角与分组底 | 系统蓝 | 半透明顶栏/输入区、发丝分隔线 |

个性只写在家族块里；组件与功能不需要知道当前是哪个家族。

## 新增功能检查清单

- [ ] 没有新增硬编码颜色；只用 `--ds-*` 或既有 `--*` 映射变量。
- [ ] 新控件优先使用 `.ds-btn` / `.ds-input` / `.ds-row` 等原语。
- [ ] 明暗两种模式下都检查文字、边框、选中态与焦点环。
- [ ] 390px 与 320px 宽度下无横向溢出。
- [ ] 不引入内联样式、外部字体或 CDN。
- [ ] 主题切换后不需要刷新页面；必要时监听 `dsh-lite:themechange`。

## 预览与验收

设计预览页（`theme-preview.html` 及其 `preview-live` / `preview-grid` 两张导出图）放在 `docs/design-previews/`，由真实 `style.css` + `theme.css` 渲染，不是手绘稿。六套主题在应用里的截图放在 `docs/themes/`，与 `docs/screenshots/` 的功能截图一样由 `e2e/screenshots.mjs` 从隔离实例生成（内容为虚构脚本），不要手工截图替换。