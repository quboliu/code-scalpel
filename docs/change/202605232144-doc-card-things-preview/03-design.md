# 03 方案设计

## 文档信息

- Task ID: 202605232144-doc-card-things-preview
- 需求标题: 文档集合文章卡片 Things 主题预览美化
- 日期: 2026-05-23
- 负责人: Codex

## 1. 设计目标

- 让 `/doc-collections` 文章卡片预览区直接呈现 Things 主题渲染后的 Markdown。
- 保持卡片像“文章缩略图”，而不是普通文本摘要。
- 控制预览区高度和渲染成本，避免影响列表页交互。
- 不改变接口、数据结构、权限和部署流程。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 服务端或浏览器生成真实截图，卡片展示图片 | 最像截图，运行时渲染成本低 | 需要截图生成、缓存、失效策略，改动大且涉及新链路 | 否 |
| B | 卡片内直接复用 `MarkdownView theme="things"`，配合专用预览容器缩放、裁切、遮罩 | 复用现有主题和渲染逻辑，改动小，与详情页一致 | 列表渲染 Markdown 成本高于纯文本，需要控制输入长度和布局 | 是 |
| C | 手写“伪 Things” HTML 摘要样式，不使用 `MarkdownView` | 性能较轻，可定制 | 与真实 Things 渲染会持续分叉，不符合用户“直接使用 Things 主题渲染”的要求 | 否 |

## 3. 最终方案

### 3.1 方案说明

采用方案 B，并吸收 agy 方案评审提出的实施约束：

- 在 `DocCard` 的预览区域中引入 `MarkdownView`，传入 `theme="things"` 和 `compact`。
- 为 `MarkdownView` 增加预览模式，卡片预览仍走 Things 渲染链路，但不触发 Mermaid、Graphviz、D2、PlantUML、Markmap 等重型图表渲染；图表 fenced block 在预览中按轻量代码块或占位内容处理。
- 新增 `previewMarkdown(markdown)` 工具函数，按 Markdown 块截取文章前段，优先保留标题、段落、列表和表格片段，避免按字符硬切导致 fenced code、表格或 HTML 块异常。
- 为卡片预览增加 `doc-card-preview` 专用类：
  - 外层固定高度，白底纸张感，边框和轻阴影。
  - 内层使用 `transform: scale(...)` 形成“缩略图”观感。
  - 使用 `overflow: hidden` 和底部渐隐遮罩裁切内容。
  - 覆盖卡片预览中的 Things 字号、行宽和标题间距，接近用户截图的 H1/H2/H3 层级。
- 重构卡片点击结构，避免 `Link` 包裹 `MarkdownView` 后产生嵌套 `<a>`。卡片主体使用程序化跳转或独立点击层，删除按钮维持更高层级。
- 卡片预览区域禁用内部指针交互，Markdown 链接、checkbox 和代码块不会抢卡片点击。
- 空内容继续显示 `FileText` 空态。
- 删除按钮保留在右上角，增加背景透明度以免被预览内容干扰。

### 3.2 选择理由

- 最符合“直接使用 Things 主题渲染之后的样子”的要求。
- 能复用现有 `MarkdownView` 的 GFM、Obsidian inline、表格、任务列表和 Things CSS 能力。
- 改动集中在列表页和样式层，风险小于截图生成链路。
- 预览输入截断和固定尺寸可以控制列表页性能与布局风险。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `web/app/src/app/(dashboard)/doc-collections/page.tsx` | 用 Things Markdown 预览替换纯文本摘要；新增预览截断函数 |
| 代码 | `web/app/src/components/doc-collection/MarkdownView.tsx` | 增加轻量预览参数，预览模式禁用重型图表渲染 |
| 样式 | `web/app/src/styles/obsidian-things-scoped.css` | 增加卡片预览专用 Things 样式覆盖 |
| 接口 | 无 | 不修改 API |
| 配置 | 无 | 不修改配置 |
| 部署 | 无 | 不修改部署脚本 |
| 文档 | `docs/change/202605232144-doc-card-things-preview/` | 记录需求、现状、方案、验证和交付闭环 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 路径: 无。
- 请求: 无变化。
- 响应: 无变化。
- 兼容性: 完全兼容。

### 5.2 数据结构变更

- 无。

### 5.3 配置变更

- 无。

## 6. 兼容性影响

- 向后兼容: 不改变接口与数据结构。
- 前端兼容: 仅影响 `/doc-collections` 卡片预览视觉；其它 `MarkdownView` 使用点不应受影响。
- 数据兼容: 旧文档、新文档和空文档均按现有字段渲染。
- 部署兼容: 仍按现有前端构建部署流程。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| Markdown 渲染数量过多 | 列表页加载变慢 | 截取前段 Markdown；限制预览容器高度 | 浏览器加载和交互响应 |
| 表格或长代码块溢出 | 卡片布局破坏 | 预览容器 `overflow-hidden`，内层缩放，底部遮罩 | 桌面和移动截图 |
| 图表代码块渲染成本偏高 | 首屏卡顿或图表加载噪音 | `MarkdownView` 预览模式禁用图表组件渲染 | 控制台错误、Network、页面 FPS 主观观察 |
| Things 样式覆盖其它页面 | 样式回归 | 所有新增选择器限定 `.doc-card-preview` | 详情页阅读态抽查 |
| 卡片嵌套链接 | DOM 非法和点击异常 | 卡片不再用外层 `Link` 包裹 `MarkdownView`，改为程序化跳转并禁用预览内部交互 | DOM 结构、点击行为 |

## 8. 回滚方案

### 8.1 回滚条件

- `/doc-collections` 列表明显卡顿。
- 卡片布局在常见视口下出现重叠或不可读。
- 详情页或其它 Markdown 使用点出现样式回归。

### 8.2 回滚步骤

1. 回退 `web/app/src/app/(dashboard)/doc-collections/page.tsx` 中卡片预览改动，恢复 `plainExcerpt` 纯文本摘要。
2. 删除 `obsidian-things-scoped.css` 中新增的 `.doc-card-preview` 样式。
3. 重新执行前端构建和 `/doc-collections` 冒烟验证。

### 8.3 回滚影响

- 仅恢复旧视觉，不影响数据与接口。

## 9. 验证方案

### 9.1 构建验证

- 在 `web/app` 执行 `npm run build`。

### 9.2 测试验证

- 如构建通过，执行与 Markdown 相关的现有测试或全量 `npm test -- --runInBand` 不适用时执行 `npm test -- markdown` 等可行子集。

### 9.3 冒烟验证

- 打开 `http://192.168.67.3:3000/doc-collections`。
- 验证卡片预览使用 Things 渲染，标题、章节下划线、蓝色小节、表格等视觉特征可见。
- 验证搜索、标签筛选、打开文章和删除按钮基础行为未被遮挡。
- 桌面和移动视口各保存至少一张截图到本任务目录。

### 9.4 监控观察点

- 浏览器 Console 是否有 React 或 CSS 报错。
- 页面是否出现明显卡顿。
- 卡片预览是否遮挡标题、标签、元信息和删除按钮。

## 10. 设计结论

- 是否可实施: 是，待 agy 方案评阅后实施。
- 实施边界: 仅修改列表页卡片预览与卡片预览专用样式，必要时小幅扩展 `MarkdownView`。
- 需补充事项: 实施后让 agy 评阅最终代码与视觉风险。
