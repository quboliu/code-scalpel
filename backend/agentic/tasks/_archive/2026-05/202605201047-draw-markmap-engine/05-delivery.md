# 交付总结与闭环

## 文档信息

- Task ID: 202605201047-draw-markmap-engine
- 任务分级: A 级
- 日期: 2026-05-20

## 一、变更说明部分

### 改了什么

给 `/draw` 绘图模块新增第 7 个引擎 `markmap`（思维导图）。markmap 把 Markdown 渲染成
可缩放的放射状思维导图，与现有 6 个引擎（mermaid / plantuml / graphviz / d2 /
excalidraw / drawio）行为一致：可在引擎选择器选中、有源码编辑（带 Markdown 风格高亮）、
有实时预览、有默认模板、有可点击注入的模板、有 AI 提示词、支持导出。

### 为什么这么改

业务需要专业的思维导图能力。mermaid 自带的 `mindmap` 语法布局粗糙，markmap 是专门做
思维导图的库，输入就是普通 Markdown，学习成本极低，正好补齐这块短板。

### 怎么改的（关键设计）

markmap 归类为 `code` 引擎（与 mermaid / graphviz / d2 同档）。难点在于 markmap-view
的 `Markmap.create` 不直接返回 SVG 字符串，而是渲染进一个「活的 DOM `<svg>`」。
解决方式：在 `renderClient` 内建一个离屏（移出视口、attach 到 `document.body`）
`<svg>` 元素，调 `Markmap.create` 渲染、`await fit()` 让布局收敛，再用 `XMLSerializer`
序列化成字符串返回，最后清理离屏节点。这样 `renderClient(): Promise<string>` 契约不变，
PreviewPanel / CanvasArea / export.ts 全部零改动复用。

依赖走 `markmap-lib/no-plugins` 子路径，跳过 katex / prismjs 等重插件，思维导图核心
能力不受影响。

### 改动了哪些文件

前端（共 11 个文件 + 1 新建）：

- 新建 `web/app/src/app/(dashboard)/draw/lib/engines/markmap.ts` —— markmap 适配器。
- `lib/engines/types.ts` —— `EngineId` 加 `'markmap'`、`SourceFormat` 加 `'markdown'`。
- `lib/engines/registry.ts` —— 注册 markmapAdapter（d2 之后、excalidraw 之前）。
- `lib/engines/prompts.ts` —— 新增 `MARKMAP` 提示词包并注册。
- `lib/monaco-languages.ts` —— 注册 `markmap` Monaco 语言（Markdown 风格 tokenizer）。
- `lib/templates.ts` —— 新增「思维导图（markmap）」模板（项目管理类别）。
- `components/DiagramLibrary.tsx` —— `ENGINE_TINT` 补 markmap 配色。
- `components/layout/TopToolbar.tsx` —— `ENGINE_CHIP` 补 markmap 配色。
- `components/library/DiagramCard.tsx` —— `ENGINE_TINT` 补 markmap 配色。
- `web/app/package.json` + `package-lock.json` —— 新增 3 个 markmap 依赖。

后端（共 6 个文件）：

- `pkg/api/diagramset/dto.go` —— 两处 `oneof` 校验加 `markmap`。
- `pkg/agent/tools/drawtools/prompts.go` —— `SupportedEngines` 加 markmap，
  `EngineCheatsheet` 加 `cheatMarkmap` 速查。
- `pkg/diagramsets/tagger.go` —— `detectChartType` 加 markmap 分支（返回 `mindmap`）。
- `pkg/diagramsets/style_features.go` —— 加 `markmapStyleFingerprint`。
- `pkg/diagramsets/tagger_test.go` / `style_features_test.go` —— 各补 1 条 markmap case。

### 配置 / 接口 / 数据变更

- **npm 依赖新增 3 个**：`markmap-lib@^0.18.12`、`markmap-view@^0.18.12`、
  `markmap-common@^0.18.9`。
- **后端接口**：`CreateDiagramSetRequest.Engine` / `SearchDiagramSetRequest.Engine` 的
  `oneof` 校验**放宽**（多接受 `markmap`），向后兼容，对既有 6 引擎调用零影响。
- **无数据库结构变更**（`DiagramSet.Engine` 本就是 string 列）。
- **无生产配置 / 部署脚本变更**。

### 共享文件改动（供主 agent 合并参考）

本任务**未改** `web/app/src/lib/i18n.tsx`、`web/app/src/lib/api.ts`。
改了共享文件 `web/app/package.json` / `package-lock.json`（新增 3 个 markmap 依赖），
合并时若与其它并行 agent 冲突，依赖块取并集即可。

### 回滚预案

无数据 / 配置 / 部署变更，回滚 = 纯代码回退：`git revert` 本任务 commit，再
`cd web/app && npm install` 让 lock 文件回到旧状态即可。本任务尚未上线、无存量 markmap
数据，回滚无数据风险。

### 已知限制

- markmap 预览是静态 SVG（经 PreviewPanel 自带 zoom 缩放），不保留 markmap 原生的
  节点折叠 / 平移交互。这是 `code` 引擎的统一取舍，与 mermaid / d2 / graphviz 一致，
  已在 01-requirements.md 非目标里声明。
- 导出范围：SVG 由适配器直接产出；PNG / PDF 走 `lib/export.ts` 既有「SVG → canvas →
  PNG → jsPDF」链路，自动复用，无需 markmap 专门实现。

## 二、闭环验收部分

### 需求是否完成

核心需求已完成：markmap 作为第 7 个引擎完整接入 `/draw`，与现有引擎结构一致。

### 验收项逐条核对

| 验收标准 | 状态 | 说明 |
| --- | --- | --- |
| 1. markmap 出现在 EngineSelector 可切换 | ✅ 代码就绪 | 已注册进 ENGINE_REGISTRY，EngineSelector 自动渲染；浏览器冒烟待集成 |
| 2. 切换后载入默认源码并渲染预览 | ✅ 代码就绪 | defaultSource + renderClient 已实现；浏览器冒烟待集成 |
| 3. Monaco 对 markmap 源码有高亮 | ✅ 代码就绪 | 已注册 markmap 语言 + Markdown 风格 tokenizer |
| 4. DiagramLibrary 有 markmap 模板 | ✅ 代码就绪 | 已加「思维导图（markmap）」模板 |
| 5. 可导出 SVG（PNG/PDF 走统一链路）| ✅ 代码就绪 | exportFn 实现 SVG；PNG/PDF 复用 export.ts |
| 6. 非法源码优雅降级不崩 | ✅ 代码就绪 | renderClient 异常向上抛，PreviewPanel 既有 try/catch 降级 |
| 7. 后端 go build / go vet 通过 | ✅ 已验证 | 见 04-verification.md |
| 8. 前端 npm install + npm run build 通过 | ✅ 已验证 | 见 04-verification.md，`✓ Compiled successfully` |

### 验证证据

- 后端：`go build ./...` ✅、`go vet ./...` ✅、`go test ./pkg/diagramsets/...` ✅、
  `go test ./pkg/agent/tools/drawtools/...` ✅。
- 前端：`npm run build`（next build 全量类型检查 + ESLint）✅ `Compiled successfully`。
- 模块冒烟：`node` 直接 import `markmap-lib/no-plugins` + `markmap-view`，
  `Transformer.transform` 产出正确思维导图树，`Markmap.create` 存在。

### 遗留问题

- `renderClient` 的离屏 SVG 渲染依赖浏览器 DOM（`getBBox`），未在 Node 环境实测。
  实现严格按 markmap-view 官方 API，模块解析与 transform 已冒烟通过；最终症状级
  浏览器验证（验收标准 1-6）由主 agent 集成后统一执行。

### 上线建议 / 是否可发布

代码已就绪，构建级 / 类型级 / 单测级验证全部通过。按仓库调试纪律，缺浏览器症状级
验证前不写「可发布」——本任务结论为「**代码已就绪，等待主 agent 集成后的浏览器症状级
验证**」。浏览器冒烟（04-verification.md §五 清单 1-7）通过后即可发布。

### 后续待办

- 主 agent 集成后执行 04-verification.md §五 的浏览器冒烟清单。
- 可选增强（非本任务范围）：若后续需要保留 markmap 原生折叠交互，可考虑把 markmap
  升级为 `canvas` 引擎并实现 MarkmapCanvas 组件。
