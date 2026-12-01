// Fictional conversations for the fake model's `scripted` scenario, shared by
// e2e/fake-llm-server.mjs (which replies with them) and e2e/screenshots.mjs
// (which sends the prompts and then photographs Lite).
//
// Everything here is invented for the README screenshots: the workspaces, the
// session titles, the questions and the replies are not anyone's real work. If
// a screenshot ever needs a new conversation, add it here — never point the
// generator at a real DSH_HOME.

export const WORKSPACES = [
  { dir: '菜谱整理', sessions: ['shopping', 'sourdough'] },
  { dir: '个人网站', sessions: ['warm', 'navfix', 'weekly'] },
  { dir: '读书笔记', sessions: ['dune', 'booklist', 'photos'] },
]

// `match` is a substring of the user prompt that selects the script;
// `{{SHARED}}` expands to the directory outside every workspace (for the
// approval-triggering write).
export const SCRIPTS = {
  shopping: {
    title: '本周采购清单',
    prompt: '帮我把这周的采购清单整理成表格，按超市分区',
    match: '采购清单',
    text: [
      '这周的清单按超市分区整理好了：',
      '',
      '| 分区 | 物品 | 数量 |',
      '|:--|:--|:--|',
      '| 蔬菜 | 番茄、洋葱、菠菜 | 各 1 份 |',
      '| 肉禽 | 鸡腿肉 | 500 g |',
      '| 乳品 | 酸奶、黄油 | 2 盒 / 1 块 |',
      '| 主食 | 全麦面包 | 1 袋 |',
      '',
      '预算大约 **120 元**，比上周少 15 元。黄油记得买无盐的。',
    ].join('\n'),
  },
  sourdough: {
    title: '酸面包二次发酵怎么判断',
    prompt: '酸面包二次发酵到什么程度可以进烤箱？',
    match: '二次发酵',
    text: [
      '判断二次发酵是否完成，看三点：',
      '',
      '1. **体积**：涨到模具的 8～9 分满。',
      '2. **表面**：圆润的拱形，按下去缓慢回弹而不是塌陷。',
      '3. **气孔**：侧面能看到细密的气泡。',
      '',
      '如果按下去立刻塌陷，说明发过头了——直接烤也没关系，组织会略紧一些。',
    ].join('\n'),
  },
  warm: {
    title: '首页配色改成暖色系',
    prompt: '把首页的配色改成暖色系，给我一版 CSS 变量',
    match: '暖色系',
    text: [
      '### 暖色系配色方案',
      '',
      '主色改成 `--accent: #c2410c`（陶土橙），背景用 `#faf6f2` 偏暖的米白，和现在的蓝色相比更适合美食类内容。',
      '',
      '```css',
      ':root {',
      '  --bg: #faf6f2;',
      '  --panel: #ffffff;',
      '  --accent: #c2410c;',
      '  --muted: #8a7f76;',
      '}',
      '```',
      '',
      '如果觉得橙色太跳，可以把 `--accent` 换成 `#b45309`，饱和度低一些。',
    ].join('\n'),
  },
  navfix: {
    approval: true,
    title: '修复手机上导航栏溢出',
    prompt: '手机上导航栏溢出了，帮我修一下样式',
    match: '导航栏',
    // The session is switched to read-only before this prompt (see e2e/screenshots.mjs),
    // so the write below is the one thing the host must ask about.
    text: '好的。修复很小，我直接写进 styles/nav.css——当前会话是只读模式，需要你允许这次写入。',
    tool: {
      name: 'write',
      arguments: {
        file_path: 'styles/nav.css',
        content: '.nav {\n  flex-wrap: wrap;\n  gap: 8px;\n}\n',
        // A sandbox denial is not an approval: the host asks only when the model
        // retries with an escalation request, which is what this is.
        sandbox_permissions: 'workspace-write',
        justification: '需要写入 styles/nav.css 来修复导航栏溢出',
      },
    },
    after: '已写入。导航项现在允许换行并加了 8px 间距，320px 宽度下就不会溢出了。',
  },
  weekly: {
    title: '设计周会记录模板',
    prompt: '帮我设计一个周会记录模板，先问我几个问题',
    match: '周会记录',
    tool: {
      name: 'ask_user_question',
      arguments: {
        questions: [
          { id: 'q1', header: '频率', question: '周会多久开一次？', options: [
            { label: '每周一次', description: '最常见的节奏' },
            { label: '每两周一次', description: '适合小团队' },
          ] },
          { id: 'q2', header: '参会人', question: '都有谁参加？', multi_select: true, options: [
            { label: '全员' }, { label: '只限核心成员' }, { label: '轮流参加' },
          ] },
          { id: 'q3', header: '重点', question: '最想解决周会里的什么问题？' },
        ],
      },
    },
    after: '好，我按「每周一次、全员参加」来做模板，重点放在控制时长。',
  },
  dune: {
    title: '《沙丘》第三章要点',
    prompt: '帮我整理《沙丘》第三章的要点',
    match: '沙丘',
    text: [
      '第三章主要推进了三件事：',
      '',
      '- 保罗接受戈姆刺测试，证明他是人类而非动物，也第一次直面恐惧。',
      '- 生态学家列特-凯恩斯登场，引出香料与沙鲑的生态链。',
      '- 哈克南人的威胁从暗示变成明确的倒计时。',
      '',
      '这一章的关键句是「恐惧杀手」，它会在后面的情节里反复出现。',
    ].join('\n'),
  },
  booklist: {
    title: '2026 年读书计划',
    prompt: '帮我列一份 2026 年的读书计划，按季度分',
    match: '读书计划',
    text: [
      '2026 年的读书计划，按季度分：',
      '',
      '- **Q1**：科幻两部（《海伯利安》《基地》）',
      '- **Q2**：非虚构两部（《枪炮、病菌与钢铁》《乡土中国》）',
      '- **Q3**：小说两部（《百年孤独》《卡拉马佐夫兄弟》）',
      '- **Q4**：随笔与诗集，各一本',
      '',
      '每月留一周不排书，用来消化笔记。',
    ].join('\n'),
  },
  photos: {
    title: '整理旧照片的步骤',
    prompt: '帮我规划一下整理旧照片文件夹的步骤',
    match: '旧照片',
    text: [
      '可以分四步走，每步都能单独停下来：',
      '',
      '1. 先按年份建顶层文件夹，`2020/`、`2021/`……',
      '2. 用拍摄时间把文件挪进去，重名的加序号。',
      '3. 每个年份里挑出 20 张「必须留」的，其余打包冷存。',
      '4. 最后给「必须留」的文件夹做一次云备份。',
    ].join('\n'),
  },
}

export const DEFAULT_REPLY = '好的，我来看一下。'
