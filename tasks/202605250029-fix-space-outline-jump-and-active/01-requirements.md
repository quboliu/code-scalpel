# 需求分析

## 任务信息

- Task ID: 202605250029-fix-space-outline-jump-and-active
- 日期: 2026-05-25
- 任务级别: A（常规任务，多文件改动）

## 需求背景

Space 模块右侧大纲面板（SpaceOutline）渲染正常，但用户报告"大纲功能残废"。
具体症状是：

1. 点击大纲条目后，正文内容不发生跳转（点击为 noop）
2. 用户滚动正文时，大纲中"当前位置"高亮条目不发生联动

复现入口：`http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0/space`。

## 目标

让 Space 模块右侧大纲在 Live / Read / Split 三个模式下都满足：

- 点击大纲条目 → 正文滚动容器平滑滚动到对应标题
- 用户滚动正文 → 大纲中对应条目高亮（带视觉反馈）

参照：`web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
（Profile Card Reader）已有可用实现，复用其设计语言。

## 非目标

- 不引入新的状态库或新的 markdown 解析链路
- 不调整大纲面板的视觉样式（缩进、层级、主题）
- 不修改 outline 的 toggle 行为（已经能开/关）
- 不修改 EditorPaddingControl / 协作 / 自动保存 等无关功能

## 输入输出

- 输入：当前编辑文件的 markdown 文本 + 当前选中文件路径 selectedPath
- 输出：
  - SpaceOutline 渲染的按钮 onClick 触发实际滚动
  - 编辑区滚动时 outline activeHeadingId 实时更新

## 影响范围

文件级别（确认范围）：

- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/outline/space-outline.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx`（Plate Live 模式注入 id）

不动其他模块。

## 约束条件

- 必须保持 `extractMarkdownHeadings` 与渲染 DOM 上的 h1-h6 id **使用同一个 slugify + 同一个 prefix**，否则 `document.getElementById(id)` 必然 null
- Live 模式下 Plate v48 的 PlateElement 不支持直接通过 `withProps` 透传 `id`，必须用自定义 component
- 滚动联动逻辑必须用 `requestAnimationFrame` 节流，避免大文档下 onScroll 性能退化
- Profile Card 已有同款实现，必须复用其经验（在 `page.tsx` 的 `ProfileCardReader` 内 137-218 行）

## 风险点

- Plate 自定义 h1-h6 element 时，如果不小心丢掉 attributes 透传，会破坏拖拽/选区/光标
- selectedPath 含 `/` 和 `.` 等非法 HTML id 字符 —— `getElementById` 实际能找到，但 querySelector + CSS 选择器会爆。修复中只能用 getElementById，禁止改 querySelector
- 切换文件时 outline 和编辑区都会换内容，scroll listener 必须 cleanup 干净，避免泄露

## 验收标准

- VC1：在 Live 模式下，点击 outline 任一条目，编辑区平滑滚动到对应标题（puppeteer 测：scrollTop before ≠ after）
- VC2：在 Read 模式下，同 VC1
- VC3：在 Split 模式下，同 VC1（点击 outline 联动右侧预览栏）
- VC4：用户手动滚动编辑区，outline 中对应条目获得 `bg-primary/10 text-primary` 高亮 class（puppeteer 测：active button 的 className 变化）
- VC5：`npm run build` 通过；`npm run test` 通过；不引入新的 TypeScript 错误
