# 02 现状分析

## 文档信息

- Task ID: 202605232144-doc-card-things-preview
- 需求标题: 文档集合文章卡片 Things 主题预览美化
- 日期: 2026-05-23
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/doc-collections/page.tsx`
- 关键服务: `web/app/src/lib/api.ts` 中的 `api.docCollections`
- 关键页面: `/doc-collections` 列表页、`/doc-collections/[documentId]` 详情页
- 配置位置: 无本次相关配置

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/doc-collections/page.tsx` | 文档集合列表页与文章卡片实现 | 是 |
| `web/app/src/components/doc-collection/MarkdownView.tsx` | 统一 Markdown + Things 主题渲染组件 | 可能需要小幅扩展 |
| `web/app/src/styles/obsidian-things-scoped.css` | Things 主题作用域样式与紧凑模式 | 可能需要增加卡片预览专用样式 |
| `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx` | 文档详情页，已使用 Things 主题阅读态 | 否，作为参考 |
| `~/WorkSpace/DataVolume/pics/PixPin_2026-05-24_09-42-59.png` | 用户提供的最新视觉参考截图 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户访问 /doc-collections
  -> DocCollectionsPage
  -> api.docCollections.list()
  -> resolve default collection id
  -> api.docCollections.listDocuments(defaultCollectionId, activeTag)
  -> DocCard 渲染每篇 DocumentItem
  -> plainExcerpt(doc.markdown) 生成纯文本预览
```

### 2.2 关键调用说明

- `DocCollectionsPage` 使用 React Query 获取默认集合、文档列表和标签列表。
- `documents` 在前端按标题和 `markdown` 内容进行搜索过滤。
- `DocCard` 负责卡片预览、标题、标签、元信息和删除按钮。
- 详情页已经通过 `MarkdownView markdown={readMarkdown} theme="things"` 渲染完整阅读态。

## 3. 当前实现机制

### 3.1 功能行为

- 卡片网格为 `sm:grid-cols-2 xl:grid-cols-3`。
- 每张卡片上方预览区固定 `h-[150px]`，内部显示 `plainExcerpt` 的纯文本。
- 卡片主体显示标题、标签、更新时间、字数、框架与模块状态。
- 删除按钮悬浮于卡片右上角，hover 时显示。

### 3.2 关键逻辑

- `plainExcerpt(markdown)` 用正则移除代码块、标题标记、内联符号、图片和链接，只保留纯文本。
- `countModules(doc)` 统计 `attachments` 中结构、格式、推理三个模块的提取结果。
- `MarkdownView` 默认 `theme="things"`，会包裹 `.things-markdown theme-light fancy-code fancy-highlight heading-underline-color`，并通过 `ReactMarkdown + remarkGfm + remarkObsidianThings` 渲染。
- `obsidian-things-scoped.css` 已提供 `.compact-markdown`，可以降低标题和段落间距，但它仍按普通内容流渲染。

### 3.3 已有保护/约束

- Things 样式作用域限定在 `.things-markdown`，不会全局污染普通页面。
- `MarkdownView` 已处理 Mermaid、Graphviz、D2、PlantUML、Markmap 等 fenced code block 的图形渲染。
- 图表渲染失败在组件内部局部降级，不会使整页崩溃。

## 4. 已知问题

- 卡片预览与详情页真实阅读态不一致。
- 纯文本预览无法展示标题层级、下划线、表格、代码块等排版特征。
- 直接把完整 `MarkdownView` 放入现有 `150px` 预览区可能导致字体过大、表格溢出、复杂图表渲染过重。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `DocCard`
- `MarkdownView`
- Things 主题 CSS 兼容层

### 5.2 相关接口

- `GET /document-collections`
- `GET /document-collections/{collectionId}/documents`
- `GET /document-collections/{collectionId}/tags`

本次不修改接口。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `document_collections`
- `documents`

本次不修改表结构或数据。

## 6. 上下游影响

### 6.1 上游依赖

- 文档列表接口必须返回 `markdown` 字段，否则卡片显示空态图标。
- Things 主题 CSS 必须在根布局继续加载。

### 6.2 下游影响

- 文章卡片视觉会变化。
- 详情页、编辑器、聊天消息、图谱解释面板等其它 `MarkdownView` 使用点不应受影响。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。当前是纯文本摘要，不是 Things 渲染预览。
- 主要缺口: 需要在卡片中复用 Things Markdown 渲染，并为小尺寸预览补充专用裁切/缩放样式。
- 后续设计重点: 复用现有渲染链路，控制性能、尺寸和溢出风险。
