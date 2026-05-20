# 现状分析

## 文档信息

- Task ID: 202605201047-doc-md-diagram-rendering
- 日期: 2026-05-20

## 当前功能实现位置

### 文档详情页

- 文件：`web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`
- 阅读模式（`viewMode === 'read'`）：用 `<ReactMarkdown remarkPlugins={[remarkGfm]}>{readMarkdown}</ReactMarkdown>` 渲染。
- 编辑模式：动态加载 Monaco 源码编辑器 `MarkdownSourceEditor`（与本任务无关）。
- 样式：`PROSE_CLASS` 常量定义了 Tailwind typography 类，含 `prose-pre:bg-muted` 等代码块样式。

### 右栏功能模块

- 文件：`web/app/src/components/doc-collection/DocSideModules.tsx`
- 第 287 行同样用 `<ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>` 渲染 agent 抽取结果。
- 自带一份 `PROSE_CLASS`（`prose-sm` 变体）。

### 现状：图表 fenced block 的表现

`ReactMarkdown` 默认对 ` ```mermaid ` 这类 fenced block 只渲染 `<pre><code class="language-mermaid">…源码…</code></pre>`，
即只展示源码文本，不渲染图。

## 已有的可复用图渲染实现

### `GraphRenderer` 组件（核心可复用资产）

- 文件：`web/app/src/components/graph-renderer/index.tsx`
- 导出 `GraphRenderer`、`GraphEngine`（`'mermaid' | 'graphviz' | 'd2' | 'plantuml'`）、`ENGINE_META`、`ALL_ENGINES`。
- 渲染策略：
  - mermaid：客户端，动态 `import('mermaid')`，`mermaid.render()` 出 SVG。
  - graphviz：客户端 WASM，动态 `import('@viz-js/viz')`，`viz.renderString(src, { format:'svg', engine:'dot' })`。
  - d2：服务端，`POST ${resolveApiBase()}/render/d2`（body 为源码，带 Bearer token）。
  - plantuml：服务端，`POST ${resolveApiBase()}/render/plantuml`。
- 内置 300ms debounce、loading、error 渲染、`dangerouslySetInnerHTML` 注入 SVG。
- 组件外层固定 `bg-white border rounded-lg`，错误用 `text-destructive` 字体。

### `/draw` 模块引擎适配器

- 目录：`web/app/src/app/(dashboard)/draw/lib/engines/`
- `mermaid.ts`：`import('mermaid')` 客户端渲染。
- `graphviz.ts`：`@hpcc-js/wasm-graphviz` 客户端 WASM 渲染。
- `d2.ts`：`@terrastruct/d2` 客户端 WASM 渲染。
- `plantuml.ts`：走 `/api/draw/render` Next.js route 代理到 plantuml-server。
- `draw/components/PreviewPanel.tsx`：SVG 预览栏，含 `normalizeSvg`（删 width/height、补 preserveAspectRatio）。
- 说明：`/draw` 引擎适配器结构较重（含 AI prompt、export、Monaco language 等元数据），且 graphviz / d2 用的库
  与 `GraphRenderer` 不同（`@hpcc-js/wasm-graphviz` vs `@viz-js/viz`、客户端 d2 vs 服务端 d2）。
  对「在 markdown 里内联渲染一张静态图」这个轻量场景，`GraphRenderer` 更贴合。

### 后端渲染服务

- `pkg/api/router.go:816-817`：`POST /render/plantuml` → `proxyPlantUML`，`POST /render/d2` → `proxyD2`。
- `proxyD2` 转发到 `http://d2-renderer:3002/render`（容器内地址）。
- 这两个端点已被 `GraphRenderer` 使用，本任务直接复用，无需后端改动。

### Next.js route 代理

- `web/app/src/app/api/draw/render/route.ts`：仅 plantuml，代理到 `PLANTUML_BASE_URL`。
- 本任务复用 `GraphRenderer`（走后端 `/render/*`），不依赖此 route。

## 关键数据流 / 调用链

```
文档详情页 page.tsx (read 模式)
  └─ ReactMarkdown(readMarkdown)
       └─ [本任务新增] 自定义 code 组件
            ├─ 图表语言 → GraphRenderer / MarkmapDiagram
            │     ├─ mermaid → import('mermaid') 客户端
            │     ├─ graphviz/dot → import('@viz-js/viz') 客户端 WASM
            │     ├─ d2 → fetch /render/d2 后端代理
            │     ├─ plantuml → fetch /render/plantuml 后端代理
            │     └─ markmap → import('markmap-lib'+'markmap-view') 客户端
            └─ 普通语言 → <pre><code> 代码块
```

## 依赖现状

`web/app/package.json` 已有：
- `mermaid` ^11.13.0
- `@viz-js/viz` ^3.25.0（`GraphRenderer` 的 graphviz 引擎）
- `@hpcc-js/wasm-graphviz` ^1.21.5（`/draw` graphviz 引擎，另一套）
- `@terrastruct/d2` ^0.1.33（`/draw` d2 客户端引擎）
- `react-markdown` ^10.1.0、`remark-gfm` ^4.0.1
- `@tailwindcss/typography` ^0.5.19

缺失：`markmap-lib`、`markmap-view`（思维导图渲染库，需新增）。

## 已知问题 / 注意点

- `react-markdown` v10 的自定义 `code` 组件不再接收 `inline` 布尔属性。需要靠「`className` 是否带 `language-` 前缀」
  或「children 是否含换行」来区分块级代码 vs 内联代码。
- markmap 渲染需要真实 DOM：`Markmap.create(svgEl)` 必须在元素挂载后调用。
- d2 / plantuml 依赖后端容器，集成环境若服务未起会 fetch 失败，需降级到错误提示。
- `GraphRenderer` 外层固定 `bg-white`，内嵌进 prose 容器时需确认深浅色下观感（图本身多为浅底，可接受）。

## 可能受影响的上下游

- 文档详情页阅读模式（直接改动）。
- 右栏 `DocSideModules` 预览（统一替换为可复用组件，渲染能力增强、不破坏原有文本渲染）。
- 无后端、无数据库、无接口变更。
