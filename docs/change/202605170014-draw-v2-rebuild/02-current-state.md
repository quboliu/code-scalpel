# 02 现状分析 —— Draw 模块 V2 重构

## 文档信息

- Task ID: 202605170014-draw-v2-rebuild
- 日期: 2026-05-17

## 1. 我们当前 `/draw` 模块的盘点

### 1.1 文件结构（基于 main 分支扫描）

```
web/app/src/app/(dashboard)/draw/
└── page.tsx                          # Draw 页面入口

web/app/src/app/api/draw/
├── chat/route.ts                     # ai-sdk + streamText，OpenAI-compatible
└── mcp/route.ts                      # MCP 端点，GET 列工具 / POST 执行工具

web/app/src/components/drawing-agent/
├── DrawingWorkspace.tsx              # 主工作区
├── canvas/ExcalidrawCanvas.tsx       # Excalidraw 画布
├── properties/PropertiesPanel.tsx    # 元素属性面板
└── toolbar/TemplateDialog.tsx        # 模板选择对话框

web/app/src/lib/drawing/
├── ai-tools.ts                       # AI 工具定义（DRAWING_TOOLS）
├── templates.ts                      # 预设模板
└── mcp/tools.ts                      # MCP_TOOLS 定义
```

### 1.2 技术栈

| 维度 | 实现 |
| --- | --- |
| Framework | Next.js 14 App Router |
| 画图引擎 | `@excalidraw/excalidraw`（单一） |
| AI 集成 | `ai-sdk` + `@ai-sdk/openai`，OpenAI-compatible 通用 provider |
| 环境变量 | `DRAW_AI_BASE_URL / DRAW_AI_API_KEY / DRAW_AI_MODEL` 或 fallback `OPENAI_*` |
| 流式输出 | ai-sdk `streamText` + 自定义 SSE 协议 `0:<json>\n` / `9:<tool-call>\n` |
| MCP | 同源 `/api/draw/mcp`，无状态 + 客户端传 current_state |
| 持久化 | 无（每次刷新画布重置） |
| 国际化 | 用项目级 i18n |

### 1.3 我们已有但 smart-draw 没有的能力（要保留）

- `/api/draw/mcp` 端点：外部 agent 可发现并调用绘图工具
- `ai-sdk` 抽象：换模型、加 tool calling 简单
- 完整认证体系（Code Scalpel 用户登录后才能访问）

### 1.4 我们缺的（要补）

- 引擎单一（只 Excalidraw，缺 Mermaid / Draw.io / PlantUML / Graphviz / D2）
- 缺持久化（IndexedDB 项目 / 历史）
- 缺成熟的图表类型模板库
- 缺多 engine 的 system prompt 工程
- 缺导出 PDF
- 缺 JSON 修复 / 箭头优化等后处理

## 2. smart-draw（ai-draw-nexus 真实代码）盘点

### 2.1 仓库基本信息

- GitHub: https://github.com/liujuntao123/smart-draw（canonical 名 `smart-diagram`）
- ★ 417，最新 commit 2026-05-14
- 旧版/前身: https://github.com/liujuntao123/smart-excalidraw-next（MIT，★3.3k，仅 Excalidraw）
- 在线 demo: https://ai-draw-nexus.aizhi.site
- 文档站: https://smart-draw-doc.aizhi.site
- License: PolyForm Noncommercial 1.0.0

### 2.2 技术栈

| 维度 | 实现 |
| --- | --- |
| Framework | Next.js 16 + React 19 + App Router（比我们新 2 版） |
| 画图库 | `@excalidraw/excalidraw ^0.18.0` + Draw.io（iframe embed） |
| AI 集成 | **不用 ai-sdk / langchain**——服务端裸 `fetch` + SSE 自造 |
| LLM 分流 | `SERVER_LLM_TYPE=openai \| anthropic`，单 `/api/llm/stream` 端点 |
| 状态 | React hooks（`useDrawioEngine` / `useExcalidrawEngine`） |
| 持久化 | IndexedDB（`lib/indexeddb.js`） |
| Prompt | `lib/prompts/excalidraw.js` 等系统 prompt |
| JSON 后处理 | `fixJSON()` / `fixUnclosed.js` / `optimizeArrows.js` / `determineEdges()` |
| UI | Tailwind 4 + Radix UI + Monaco Editor + PaperCSS + lucide-react |
| 部署 | Docker / Docker Compose / Vercel + @vercel/analytics |

### 2.3 关键资产清单（按可复用度排序）

| 资产 | 可复用度 | 说明 |
| --- | --- | --- |
| `lib/prompts/excalidraw.js` 系列 system prompt | ★★★★★ | 直接可用 / 略改 |
| `lib/postprocess/fixJSON / fixUnclosed / optimizeArrows / determineEdges` | ★★★★★ | 算法直接搬 |
| Draw.io iframe embed 集成代码 + PostMessage 协议 | ★★★★★ | 整块搬 |
| 20+ 图表类型模板 | ★★★★★ | 直接搬 |
| `lib/indexeddb.js` 持久化 | ★★★★ | 适配我们的项目模型 |
| `app/api/llm/stream/route.js` | ★★ | 不用——我们走 ai-sdk |
| UI 组件（Radix + Tailwind） | ★★★ | 风格不同，部分借鉴 |
| useDrawioEngine / useExcalidrawEngine hooks | ★★★★ | 接口对接我们的 EngineAdapter |

### 2.4 smart-draw 没有的（我们要做的差异化）

- MCP 端点（我们已有 `/api/draw/mcp`，要扩展到 6 引擎）
- ai-sdk 抽象（更现代，换模型 / tool calling 更容易）
- 跟 Code Scalpel 主应用的认证 / 路由 / 国际化集成

## 3. 6 种引擎的现实可行性盘点

| 引擎 | 渲染方式 | 客户端库 | 服务端依赖 | 难度 |
| --- | --- | --- | --- | --- |
| Mermaid | 客户端 SVG | `mermaid`（npm，~700KB gzipped） | 无 | 易（成熟） |
| Excalidraw | 客户端 Canvas | `@excalidraw/excalidraw`（已有） | 无 | 易（已有） |
| Draw.io | iframe + PostMessage | 无（用官方 embed.diagrams.net） | 无 | 中（通信协议） |
| Mermaid （fallback） | Kroki 服务端 | 同上 | Kroki 容器 | 易 |
| Graphviz | 客户端 WASM | `@hpcc-js/wasm-graphviz`（~5MB） | 无 | 中（WASM 懒加载） |
| D2 | 客户端 WASM | `@terrastruct/d2`（社区 WASM）或 Kroki | 可选 Kroki | 中（WASM 不太成熟，可能要 Kroki fallback） |
| PlantUML | **必须服务端** | 无（PlantUML 是 JVM） | Kroki 容器（必需） | 中（依赖容器） |

### 3.1 Kroki 是什么

[Kroki](https://kroki.io) 是开源（MIT）的"图表代码 → 图片"统一渲染服务：

- 输入：图表代码 + 引擎类型 + 输出格式（SVG/PNG/PDF）
- 输出：渲染好的图片
- 支持 17+ 种引擎，包括 PlantUML / Graphviz / Mermaid / D2 / C4 / BPMN / Bytefield / Ditaa / Erd / Excalidraw / Nomnoml / Pikchr / Structurizr / Svgbob / TikZ / Vega / WaveDrom
- 部署方式：单一 Docker 镜像 `kroki/kroki`（含核心）+ 可选 companion 镜像（如 `kroki/mermaid` / `kroki/bpmn`）
- 公共服务：https://kroki.io（按需自部署或用公共）

**Kroki 在本任务中的角色**：
- PlantUML 唯一可行的服务端方案
- D2 的 fallback（WASM 不稳定时）
- 也可让 Mermaid/Graphviz 走 Kroki 减少客户端 bundle（trade-off：延迟 vs 体积）

## 4. 现有项目 docker-compose 结构

```
（需要在 Phase 0 末确认）
```

后续在落地时确认是否已有 `docker-compose.yml`，如果有就在里面加 `kroki` 服务；如果没有就新建一个。

## 5. 关键依赖版本兼容性

- 我们 Next.js 14，smart-draw 用 Next.js 16 → 部分代码搬过来可能有 API 差异（如 server component、router API），需要 case-by-case 适配
- React 18 vs React 19：smart-draw 的 hooks 可能用了 19 新特性，需要降级写法
- 这是复用 smart-draw 代码时的主要工程量

## 6. 设计层结论

复用策略：
1. **prompt 资产 / JSON 后处理算法 / Draw.io 集成**：直接复用，license 标注
2. **IndexedDB 持久化**：参考接口，对接我们的数据模型
3. **AI Chat 流式**：不复用——我们走 ai-sdk
4. **UI 组件**：自己写，借鉴布局思路
5. **6 引擎**：3 个新加（Mermaid/Graphviz/D2）+ 1 个新接（Draw.io）+ 1 个新接服务（PlantUML/Kroki）+ 1 个迁移（Excalidraw）
