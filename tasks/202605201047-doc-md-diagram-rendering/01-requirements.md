# 需求分析

## 文档信息

- Task ID: 202605201047-doc-md-diagram-rendering
- 任务分级: A 级（功能开发，多文件改动）
- 日期: 2026-05-20

## 需求背景

文档集详情页 `/doc-collections/[documentId]` 的 markdown 正文目前用 `ReactMarkdown` + `remark-gfm` 渲染。
当 markdown 里写了图表语言（mermaid、graphviz 等）的 fenced code block 时，只会被当成普通代码块展示源码，
无法看到实际渲染出来的图。用户希望在阅读模式下直接看到图，与文本一起显示。

## 目标

- 文档详情页阅读模式的 markdown 正文，能把图表语言 fenced code block 渲染成实际图形。
- 需支持的图引擎：
  - mermaid（` ```mermaid `）
  - markmap（` ```markmap `，思维导图）
  - graphviz / dot（` ```graphviz ` 或 ` ```dot `）
  - d2lang（` ```d2 `）
  - plantuml（` ```plantuml `）
- 非图表语言的普通代码块仍按代码块显示。
- 图渲染失败时优雅降级，不能整页崩溃。

## 非目标

- 不实现图表的交互式编辑（编辑仍走 Monaco 源码编辑器）。
- 不实现图表导出（PNG / PDF 等），导出能力属于 `/draw` 模块。
- 不改动后端图渲染服务（`/render/d2`、`/render/plantuml` 已存在，直接复用）。
- 不改动 markdown 的存储格式。
- 不引入语法高亮主题改造（保持现状）。

## 输入输出

- 输入：文档的 `markdown` 字段（字符串），其中可能含图表语言 fenced code block。
- 输出：阅读模式下，图表 fenced block 渲染为内联 SVG / 思维导图；普通代码块仍为代码块；
  markdown 文本、表格、列表等渲染不受影响。

## 影响范围

- 前端文档详情页阅读模式渲染逻辑。
- 右栏功能模块 `DocSideModules` 的 markdown 预览（agent 抽取结果亦可能含图表，统一替换为可复用组件）。
- 新增前端 npm 依赖：`markmap-lib`、`markmap-view`（graphviz / mermaid / d2 / plantuml 所需库已在仓库内）。

## 约束条件

- 必须复用仓库已有的图渲染实现，不重复造轮子：
  - `web/app/src/components/graph-renderer/index.tsx`（`GraphRenderer`）已支持 mermaid / graphviz / d2 / plantuml。
  - graphviz 走 `@viz-js/viz` WASM；d2 / plantuml 走后端 `/render/d2`、`/render/plantuml` 代理。
- 客户端组件需 SSR 兼容：图渲染库（mermaid / markmap / viz wasm）只能在浏览器加载，需 `'use client'` + 动态 import。
- 禁止运行任何 `docker compose` 命令。
- 落盘文档须用新加坡中文。

## 风险点

- 新增 `markmap-lib` / `markmap-view` 依赖体积与 SSR 兼容性：需动态 import，避免打包进首屏。
- markmap 渲染需要真实 DOM（SVG 容器）与 d3 计算尺寸，必须挂载后在 `useEffect` 内渲染。
- d2 / plantuml 依赖后端服务，集成环境若服务未起会报错——需保证失败时降级到错误提示，不崩页。
- `ReactMarkdown` v10 自定义 `code` 组件签名变化：v10 不再传 `inline` 属性，需用是否含换行 / 是否在 `pre` 内判断块级 vs 内联。

## 验收标准

1. markdown 含 ` ```mermaid ` 块时，阅读模式渲染出 mermaid 图。
2. markdown 含 ` ```markmap ` 块时，渲染出思维导图。
3. markdown 含 ` ```graphviz ` 或 ` ```dot ` 块时，渲染出 graphviz 图。
4. markdown 含 ` ```d2 ` 块时，渲染出 d2 图（依赖后端服务）。
5. markdown 含 ` ```plantuml ` 块时，渲染出 plantuml 图（依赖后端服务）。
6. 普通代码块（如 ` ```go `、` ```ts `、无语言）仍按代码块显示源码。
7. 图渲染失败时显示错误信息或原始源码，整页不崩。
8. markdown 文本、表格、列表、内联代码渲染不受影响。
9. `cd web/app && npm install && npm run build` 通过（全量类型检查）。
