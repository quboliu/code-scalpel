# 需求分析

## 文档信息

- Task ID: 202605201047-draw-markmap-engine
- 任务分级: A 级（功能开发，多文件改动）
- 日期: 2026-05-20

## 需求背景

`/draw` 绘图模块当前支持 6 个引擎（mermaid / plantuml / graphviz / d2 / excalidraw / drawio），统一通过引擎适配器（EngineAdapter）注册到 `registry.ts`，并由 EngineSelector、PreviewPanel、CodeEditorPanel 等组件消费。

业务上需要补一类「思维导图」能力。虽然 mermaid 自带 `mindmap` 语法、excalidraw 有 mindmap 视觉规范，但都不是专业思维导图渲染：mermaid mindmap 布局粗糙、不可缩放交互。markmap（https://github.com/markmap/markmap）把 Markdown 直接渲染成可缩放、可折叠的放射状思维导图，输入就是普通 Markdown，学习成本极低，正好补齐这块短板。

## 目标

新增第 7 个引擎 `markmap`，使其与现有 6 个引擎在 `/draw` 模块里行为一致：

1. 可在引擎选择器（EngineSelector）里选中并切换。
2. 有源码编辑（Monaco 编辑器，带语法高亮）。
3. 有实时预览（PreviewPanel 渲染 SVG）。
4. 有默认模板（切到该引擎时给一段可直接渲染的起始代码）。
5. 有 AI 提示词（systemPrompt / modifyPromptTemplate），可走 AI 生成 / 修改。
6. 至少 1 条「思维导图」类别的可点击注入模板。
7. 支持导出（SVG 必须可用，PNG/PDF 走现有统一导出链路）。

## 非目标

- 不实现 markmap 画布内交互式编辑（折叠/拖拽节点后回写源码）。markmap 输入是 Markdown，是单向 render，归类为 `code` 引擎而非 `canvas` 引擎，与 mermaid/graphviz/d2 同档。
- 不替换或下线 mermaid 的 `mindmap` 语法。
- 不引入服务端渲染依赖（markmap 纯客户端库，与 mermaid/graphviz/d2 一致走 `renderClient`）。
- 不改造现有 6 个引擎的任何行为。

## 输入输出

- 输入：用户在编辑器里写的 Markdown 文本（markmap 约定：标题层级 = 思维导图层级，列表项 = 子节点）。
- 输出：PreviewPanel 中渲染出的思维导图 SVG；导出为 SVG / PNG / PDF 文件。

## 影响范围

### 前端（必改）

- `web/app/src/app/(dashboard)/draw/lib/engines/types.ts`：`EngineId` 联合类型新增 `'markmap'`；`SourceFormat` 新增 `'markdown'`。
- `web/app/src/app/(dashboard)/draw/lib/engines/markmap.ts`：新建 markmap 适配器。
- `web/app/src/app/(dashboard)/draw/lib/engines/registry.ts`：注册 markmapAdapter。
- `web/app/src/app/(dashboard)/draw/lib/engines/prompts.ts`：新增 markmap 提示词包。
- `web/app/src/app/(dashboard)/draw/lib/monaco-languages.ts`：注册 `markmap` Monaco 语言（Markdown 高亮）。
- `web/app/src/app/(dashboard)/draw/lib/templates.ts`：新增至少 1 条 markmap 模板。
- `web/app/package.json`：新增 npm 依赖。

### 后端（需同步的引擎枚举）

- `pkg/api/diagramset/dto.go`：`Engine` 字段的 `oneof` 校验枚举新增 `markmap`。
- `pkg/agent/tools/drawtools/prompts.go`：`SupportedEngines` 新增 `markmap`，`EngineCheatsheet` 新增 markmap 分支。
- `pkg/diagramsets/tagger.go`：`detectChartType` 新增 markmap 分支。
- `pkg/diagramsets/style_features.go`：`ExtractStyleFingerprint` 新增 markmap 分支。

## 约束条件

- 必须照搬现有引擎适配器结构（EngineAdapter 接口），不擅自扩接口字段。
- markmap 是客户端库，必须 SSR 兼容：动态 import + `'use client'`。
- 渲染失败要优雅降级，PreviewPanel 已有 try/catch 错误展示链路，markmap 适配器只需保证抛出 Error 即可，不能让预览面板崩。
- 禁止运行 `docker compose`；部署级冒烟由主 agent 集成后统一做。
- 三个并行 agent 共用 `package.json` 等文件，本任务对共享文件的改动需在交付报告里显式标注。

## 风险点

1. **markmap 渲染模型与现有 `code` 引擎不同**：mermaid/graphviz/d2 的 `renderClient` 直接返回 SVG 字符串；markmap-view 的 `Markmap.create` 需要一个「活的 DOM `<svg>` 元素」来计算布局（d3 transition + `getBBox()` 文本测量）。需要在适配器内用「离屏 SVG 元素 → 渲染 → 序列化成字符串」的方式桥接，保持 `renderClient(): Promise<string>` 契约不变。
2. **依赖体积**：`markmap-lib` 完整版引入 katex / highlight.js / prismjs 等重依赖。改用官方提供的 `markmap-lib/no-plugins` 子路径导出，跳过这些插件，只保留思维导图核心能力。
3. **peer dependency**：`markmap-common` 是 markmap-lib / markmap-view 的 peer dependency，必须显式安装。
4. **Next.js 构建兼容**：markmap 包是 ESM。需观察 `next build` 是否需要 `transpilePackages`。先按现状构建，失败再补 next.config.js。

## 验收标准

1. `markmap` 出现在 EngineSelector，可点击切换。
2. 切到 markmap 时编辑器载入默认 Markdown，预览面板渲染出思维导图 SVG。
3. Monaco 编辑器对 markmap 源码有语法高亮（不是纯黑 plaintext）。
4. DiagramLibrary 里至少有 1 条 markmap 模板，点击后注入并正常渲染。
5. 导出菜单可导出 markmap 为 SVG（PNG/PDF 走统一链路）。
6. 渲染非法 Markdown 时预览面板显示错误提示，不白屏 / 不崩。
7. 后端 `go build ./...` 与 `go vet ./...` 通过。
8. 前端 `npm install && npm run build`（next build 全量类型检查）通过。
