# 方案设计

## 文档信息

- Task ID: 202605201047-doc-md-diagram-rendering
- 日期: 2026-05-20

## 候选方案对比

### 方案 A：复用 `/draw` 引擎适配器（`draw/lib/engines/`）

- 思路：在自定义 `code` 组件里按 language 取 `ENGINE_REGISTRY` 对应 adapter，调 `renderClient` / `renderServer`。
- 优点：与 `/draw` 模块共用同一套引擎。
- 缺点：
  - `/draw` 适配器是「编辑器场景」设计，携带 AI prompt、export、Monaco language 等大量与本场景无关的元数据。
  - graphviz 用 `@hpcc-js/wasm-graphviz`、d2 用客户端 `@terrastruct/d2` WASM——客户端 d2 WASM 包大、需 next.config 特殊 alias。
  - `/draw` 没有 markmap 引擎，仍需另外接。
  - 引擎适配器都标了 `'use client'` 且 import 链较深，内联进 markdown 渲染偏重。

### 方案 B：复用 `GraphRenderer` 组件 + 新增 markmap 组件（选定）

- 思路：
  - mermaid / graphviz / d2 / plantuml 四种直接复用 `web/app/src/components/graph-renderer/index.tsx` 的 `GraphRenderer`。
  - markmap 单独写一个 `MarkmapDiagram` 客户端组件，动态 import `markmap-lib` + `markmap-view`。
  - 写一个可复用 markdown 渲染组件 `MarkdownView`，给 `ReactMarkdown` 传自定义 `code`：识别 language，
    图表语言走对应渲染器，其余回退普通 `<pre><code>`。
- 优点：
  - `GraphRenderer` 本就是「统一图渲染」组件，正是本场景所需；d2 / plantuml 走后端代理与现网一致。
  - 改动面小、依赖新增最少（仅 markmap 两个包）。
  - markmap 单独成组件，职责清晰，失败可独立降级。
- 缺点：graphviz 在仓库内存在两套库（`@viz-js/viz` 与 `@hpcc-js/wasm-graphviz`）——但这是既有现状，
  `GraphRenderer` 已选用 `@viz-js/viz`，本任务沿用不扩大问题面。

### 结论

选 **方案 B**。理由：`GraphRenderer` 是仓库内为「统一渲染一张图」量身打造的组件，复用它最贴合需求、改动最小、
风险最低；markmap 是唯一缺口，单独补一个轻量组件即可。

## 最终方案

### 新增文件

1. `web/app/src/components/doc-collection/MarkmapDiagram.tsx`
   - `'use client'` 组件，props：`{ source: string }`。
   - `useEffect` 内动态 `import('markmap-lib')` 取 `Transformer`，`import('markmap-view')` 取 `Markmap`。
   - `new Transformer().transform(source)` 得 `{ root }`，`Markmap.create(svgEl, options, root)` 渲染到内联 SVG。
   - 失败 → `try/catch` 设 error state，渲染错误提示 + 原始源码 `<pre>`。
   - 组件卸载 / source 变更时销毁旧 Markmap 实例，避免泄漏。
   - 给 SVG 容器固定高度（如 `h-80`），markmap 需要确定尺寸做布局。

2. `web/app/src/components/doc-collection/MarkdownView.tsx`
   - `'use client'` 可复用组件，props：`{ markdown: string; className?: string }`（className 即 prose 样式）。
   - 内部封装 `<ReactMarkdown remarkPlugins={[remarkGfm]} components={{ code: DiagramCode }}>`。
   - `DiagramCode`：
     - 从 `className` 解析 language（`/language-(\w+)/`）。
     - 判断块级代码：v10 下 `code` 组件对 fenced block 会收到带 `language-xxx` 的 className；
       对内联 code 无 className。无 className 或单行无语言 → 回退默认 `<code>`。
     - language 归一化：`dot` → graphviz。
     - language ∈ {mermaid, graphviz, d2, plantuml} → 渲染 `<GraphRenderer engine=… source=… interactionMode="static-但允许滚动">`
       （用默认 interactive 即可，文档内不需要禁交互；外层 prose 不影响）。
       注意：`GraphRenderer` 需要包在非 `<pre>` 容器里——ReactMarkdown 默认把 `code` 包在 `pre` 内，
       自定义 `code` 返回的图会落在 `<pre>` 内。解决：同时自定义 `pre` 组件，当其子节点是图表语言代码时直接透传子节点
       （不渲染 `<pre>` 包裹），否则正常渲染 `<pre>`。
     - language === markmap → 渲染 `<MarkmapDiagram source=…>`。
     - 其余 → 回退 `<pre><code className=…>{children}</code></pre>` 形态的默认代码块。
   - 导出 `MarkdownView` 供详情页与右栏复用。

### 修改文件

3. `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`
   - 阅读模式把 `<article className={PROSE_CLASS}><ReactMarkdown …/></article>`
     替换为 `<MarkdownView markdown={readMarkdown} className={PROSE_CLASS} />`。
   - 移除该文件不再直接使用的 `ReactMarkdown` / `remarkGfm` import（若仍被其它处使用则保留）。

4. `web/app/src/components/doc-collection/DocSideModules.tsx`
   - 预览处 `<div className={PROSE_CLASS}><ReactMarkdown …/></div>` 替换为
     `<MarkdownView markdown={value} className={PROSE_CLASS} />`，让右栏也能渲染图表。
   - 移除不再使用的 `ReactMarkdown` / `remarkGfm` import。

### 依赖变更

`web/app/package.json` dependencies 新增：
- `markmap-lib`：^0.18.12
- `markmap-view`：^0.18.12

不改 `next.config.js`（markmap 是纯 JS + d3，无 WASM，无需 transpile alias；mermaid / @viz-js/viz 已可用）。

### SSR 兼容策略

- `MarkmapDiagram`、`MarkdownView` 均标 `'use client'`。
- `MarkmapDiagram` 内部对 `markmap-lib` / `markmap-view` 用 `await import()` 动态加载，只在 `useEffect`（浏览器）执行。
- `GraphRenderer` 本身已是 `'use client'` 且内部动态 import mermaid / viz，沿用即可。
- 文档详情页本就是 `'use client'`，不影响。

### 错误降级策略

- `GraphRenderer`：已内置 `error` state，fetch / 渲染失败渲染 `text-destructive` 错误文本，不崩。
- `MarkmapDiagram`：`try/catch` 包住 transform + create，失败渲染「思维导图渲染失败」+ 原始源码。
- `DiagramCode`：language 解析失败 / 未知语言一律回退普通代码块。
- 任一图块出错都被局部 React 子树吸收，不影响同页其它内容（无 ErrorBoundary 需求，因渲染逻辑均自带 try/catch）。

## 变更点清单

| 序号 | 文件 | 变更类型 | 说明 |
| --- | --- | --- | --- |
| 1 | `components/doc-collection/MarkmapDiagram.tsx` | 新增 | markmap 思维导图客户端渲染组件 |
| 2 | `components/doc-collection/MarkdownView.tsx` | 新增 | 可复用 markdown 渲染组件，含图表识别 |
| 3 | `app/(dashboard)/doc-collections/[documentId]/page.tsx` | 修改 | 阅读模式改用 `MarkdownView` |
| 4 | `components/doc-collection/DocSideModules.tsx` | 修改 | 右栏预览改用 `MarkdownView` |
| 5 | `web/app/package.json` / `package-lock.json` | 修改 | 新增 markmap-lib、markmap-view |

## 接口 / 数据结构 / 配置变更

- 无后端接口变更（复用既有 `/render/d2`、`/render/plantuml`）。
- 无数据库变更。
- 无环境变量 / 部署脚本变更。
- 仅前端新增两个 npm 依赖。

## 兼容性影响

- 既有 markdown（无图表块）渲染行为不变：`MarkdownView` 对普通代码块与文本回退到与原 `ReactMarkdown` 一致。
- 表格、列表、内联代码：`remark-gfm` 与 prose 样式保持，行为不变。
- 右栏 `DocSideModules` 预览：能力增强（多了图表渲染），不破坏原文本渲染。

## 回滚方案

- 代码回滚：`git revert` 本任务 commit 即可。新增组件文件随 commit 一并移除。
- 依赖回滚：revert 后 `npm install` 会按回滚后的 `package-lock.json` 移除 markmap 包。
- 无数据 / 接口 / 配置变更，回滚无副作用。

## 验证方案

- `cd web/app && npm install && npm run build`：全量 `next build` 类型检查 + 打包通过。
- 代码审查论证：
  - `DiagramCode` 对 5 类图表语言分支齐全、对普通语言回退正确。
  - `pre` 自定义组件对图表块透传、对普通块正常包裹。
  - 失败降级路径覆盖（GraphRenderer error / MarkmapDiagram catch / 未知语言回退）。
- 造一段含 5 类图表 + 普通代码块的样例 markdown（写入验证文档）佐证。
- 部署级 + 浏览器冒烟验证：由主 agent 在集成后统一执行（本任务禁跑 docker compose）。
