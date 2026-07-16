# 02 现状分析：范式界面「demo 感」病灶清单（截图审计）

- 审计方式：frontend-verify 真实登录，live 栈六界面全量截图（a1-shelf / a2-detail / a3-soulstrip / a4-space / a5-draft / a6-drawer，存 scratchpad/audit/）。

## 病灶逐界面

### a4 范式空间页（space-page.tsx）
- 「大框套小卡」：外层 rounded-xl 大边框盒子包住工具行+网格，卡少时留白失衡，像后台表单容器。
- 页头层级弱：12px 面包屑 + 17px 标题，无视觉锚点、无统计信息（数据明明已水合出 linkCount）。
- 原生 `<Select>`（All origins）质感廉价；「Select paradigms」按钮为默认 outline。

### a1 货架页（list-page.tsx）
- 同款大框 + 原生 select ×2 分居按钮两侧，工具行排布凌乱；「Paradigms 421」数字硬拼进 tab 文案。
- 卡片（ParadigmShelfCard）：纯灰描边、无静息阴影层；两枚徽章同为蓝底圆角矩形（Codeset/System 无类型区分），✦ 是普通蓝色字符。
- 页面无标题区，从面包屑直接跌进大框。

### a2 详情页（detail-page.tsx）
- **H1 双重标题**：页头 title 与正文 markdown 首个 `# 同名标题` 连续出现两次。
- 「证据」裸蓝字链接高频重复（每条断言一个），视觉噪音如调试输出。
- inline code 粉红 token 与蓝 accent 打架；hero 无卡化、侧栏元数据 plain dl。

### a3/a6 灵魂条 + 抽屉（ParadigmSoulStrip.tsx）
- 全宽白底描边胶囊容器（border-blue-200 + #fbfdff），右侧大片空荡；「✦ Paradigms」11px 小字压不住场。
- chip：白底描边 + 蓝底 origin 徽章 + 灰 v1，像 form control；抽屉头 plain 灰底，正文再现 H1 重复。

### a5 draft 画布（ParadigmDraftCanvas.tsx，fuse 同族）
- 三个裸 textarea（Name/Summary/巨大 Paradigm body）+ 底部 Applicability，无分节无说明，是最重的「表单 demo」；保存按钮 disabled 灰几乎不可见；侧栏 SOURCE ASSETS 孤卡。

### 翻转开关（ParadigmSpaceFlip.tsx，上任务新增）
- 功能对但形态保守：灰底药丸 + 白高亮，✦ 无身份色，「进入另一个空间」的仪式感为零。

## 共性根因

1. **没有范式专属视觉身份**：✦ 只是字符，无渐变/色彩系统；system/user/fusion 三种出身与 codeset/document/diagram 三种类型共用同一种「蓝底小方块」徽章语言。
2. **无质感层**：卡片静息无影、无 hairline、无 hover 序列设计；控件全默认样式。
3. **无信息设计**：数据（数量/绑定/出身分布）已在手里却不呈现；空态、标题区、统计条全缺。

## 可复用资产

- `--cs-accent` 系 token（#2563eb / #eff6ff / #1d4ed8）已在 globals.css:24-26；卡面内容 `ParadigmShelfCardContent` 已共享（改一处，货架+空间同升级）；`paradigm-markdown` class 已挂在 ParadigmMarkdown 上（可 CSS 定向治证据链接）；`paradigmMarkdownForDisplay` 是正文显示唯一出口（可加 H1 去重）。
