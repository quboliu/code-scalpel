# 02 现状分析 —— Draw V3 升级所需的项目基线

## 文档信息

- Task ID: 202605172145-draw-v3-agent-redesign
- 日期: 2026-05-17
- 分支: feat/draw-v3-agent-redesign

## 1. Draw V2 模块（前端）

### 1.1 模块组织

- 入口 dispatcher: `web/app/src/app/(dashboard)/draw/page.tsx`（14 行）
  - 默认走 V2；`?engine=legacy` 回退到 V1（V1 已平移到 `_legacy/`）
- V2 模块: `web/app/src/app/(dashboard)/draw/_v2/`，共 28 个文件

| 文件 | 行数 | 职责 |
| --- | --- | --- |
| `DrawV2Page.tsx` | 111 | 顶层壳，三栏布局（左 ProjectSidebar / 中 EngineSelector+CodeEditor+Preview / 右 AIChat） |
| `hooks/useEngine.ts` | 83 | 「source 单一真相 + ref 防环路」核心 |
| `hooks/useDrawProject.ts` | 132 | IndexedDB 项目持久化 |
| `lib/engines/types.ts` | 71 | EngineAdapter 接口 |
| `lib/engines/registry.ts` | 31 | 6 引擎注册 |
| `lib/engines/prompts.ts` | 175 | isomorphic prompt（client + server 共享） |
| `lib/engines/{mermaid,plantuml,graphviz,d2,excalidraw,drawio}.ts` | 49-93 | 6 引擎 adapter |
| `lib/engines/excalidraw-serde.ts` | 49 | Excalidraw JSON serde + appState 白名单 |
| `lib/postprocess/{index,fixUnclosed}.ts` | - | AI 输出后处理 |
| `lib/templates.ts` | - | 25+ 硬编码 DiagramTemplate 数组 |
| `lib/persistence.ts` | - | IndexedDB 封装 |
| `lib/export.ts` | - | SVG / PNG / PDF 导出 |
| `lib/mcp-tools.ts` | - | MCP 工具适配 |
| `lib/monaco-languages.ts` | - | Monaco 自定义语法高亮 |
| `components/EngineSelector.tsx` | - | 6 引擎切换 |
| `components/CodeEditorPanel.tsx` | - | Monaco 源码编辑 |
| `components/PreviewPanel.tsx` | - | SVG 预览 + debounce |
| `components/AIChat.tsx` | - | 流式 AI chat |
| `components/canvas/ExcalidrawCanvas.tsx` | - | 画布型引擎之一 |
| `components/canvas/DrawIoCanvas.tsx` | - | 画布型引擎之二 |
| `components/DiagramLibrary.tsx` | - | 模板抽屉 |
| `components/ExportMenu.tsx` | - | 导出菜单 |
| `components/ProjectSidebar.tsx` | - | 左侧项目列表 |

### 1.2 关键数据流

```
              ┌──────────────┐
   user types │              │  setSource
  ──────────► │ useEngine    │ ◄────── Monaco onChange
              │   source     │ ◄────── Canvas onChange (→ serialize)
              │              │
              └──────┬───────┘
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
  PreviewPanel (SVG)        Canvas (apiRef.updateFromSource)
                            ↑
              （防环路：若 source == lastSourceFromCanvasRef 则跳过）
```

### 1.3 已知问题

- 三栏宽度由 `DrawV2Page.tsx` 写死 grid 列定义，无法拖拽。
- `AIChat.tsx` 走 `/api/draw/chat`，仅文本流，无工具调用；纯客户端 postprocess。
- 模板抽屉只能字符串 `includes` 搜索，无标签、无相似度。
- 没有「项目实体」概念可供 chat 引用。
- Excalidraw 引擎对 LLM 输出依赖度高，但当前 prompt 内未注入 ExcalidrawElementSkeleton API 规范（已知缺口，参见调研专题 §5）。
- 服务端 `/api/draw/render` 仅 PlantUML 服务端渲染；其它引擎纯前端。

### 1.4 后端 API

| 路由 | 行数 | 当前职责 |
| --- | --- | --- |
| `app/api/draw/chat/route.ts` | 137 | V2 分支：`streamText` 流式纯文本；Legacy 分支：有工具调用（Mermaid 专用） |
| `app/api/draw/render/route.ts` | 129 | 代理至 plantuml-server :8180 |
| `app/api/draw/mcp/route.ts` | 229 | GET 列工具，POST 执行；当前 24 个工具，主要是模板查询 / 代码生成 / 格式转换 |

凭证读取：`chat/route.ts` 在每次请求时通过 `DRAW_AI_BASE_URL` / `DRAW_AI_API_KEY` / `DRAW_AI_MODEL` 环境变量构造 OpenAI 兼容 provider；后备使用 `OPENAI_*`。

## 2. Diagram Sets / 模板模块

### 2.1 现状

- 模板源：`web/app/src/app/(dashboard)/draw/_v2/lib/templates.ts`（25+ 条），数据结构：

```ts
interface DiagramTemplate {
  id: string
  name: string
  category: TemplateCategory  // 枚举
  engine: RegisteredEngineId
  description: string
  code: string                 // 引擎源码字符串
}
```

- 前端展示：`web/app/src/components/templates/template-list.tsx`（支持引擎过滤、字符串搜索、无限滚动）
- 旧入口：`web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx`（独立路由）
- 旧版本：`_legacy/lib/drawing/templates.ts`、`web/app/src/lib/preset-templates.ts`

### 2.2 缺失

- 无后端持久化：所有模板都是前端代码常量。
- 无 tags / thumbnail / embedding 字段。
- 无管理 UI（增删改、批量打标）。
- 与 graph-templates 路由的关系不明（疑似两条线，但 V2 已收敛在 `_v2/lib/templates.ts`）。

## 3. Agent 框架（Go 后端）

### 3.1 模块结构

- `pkg/agent/engine.go` —— ReAct 循环主体，管理 session / context / tool registry / 事件广播
- `pkg/agent/loop.go` —— LLM 流式调用 + 工具执行循环（tool_use → tool_result）
- `pkg/agent/skill.go` + `pkg/agent/skill_prompt.go` —— **专职 agent 脚手架**：每个 Skill 自带 system prompt + 自己的 tools
- `pkg/agent/orchestrator.go` —— 多 agent 协调
- `pkg/agent/advisor.go` —— AdvisorEngine：全局非项目范围咨询对话（已经在前端 `web/app/src/components/advisor/` 接入）
- `pkg/agent/provider_registry.go` —— 多 LLM provider 注册
- `pkg/agent/tools/register.go` —— 当前已注册 21 个工具（图分析 12、代码 6、生成 3）

### 3.2 工具接口

```go
type Tool interface {
    Describe() ToolDescription   // 含 name / description / json schema
    Execute(ctx context.Context, args json.RawMessage) (ToolResult, error)
}
```

例子：`pkg/agent/tools/get_callers.go`（DetectCallersTool）—— 通过 `pkg/graph/neo4j` 查询调用方。

### 3.3 现状对 Draw 的可复用性

- ✅ Skill 脚手架可直接复用（注册一个 `draw` Skill）
- ✅ Tool 接口可直接复用（按 Tool 接口实现 retrieve_template / get_project_symbol 等）
- ✅ Multi-provider 已有
- ⚠️ Skill 注册中心需在 03 设计中确认是否被 `engine.go` 自动加载，或需要显式 wire

## 4. RAG / 向量检索

- `pkg/rag/pipeline.go` —— 检索 → rerank → 上下文组装 → LLM
- `pkg/rag/retriever.go` —— 三 channel：向量 + 图遍历 + 关键词
- `pkg/generation/embedding.go` —— OpenAI 兼容 embedding 接口，维度可配
- 向量后端：**Neo4j 5.x+ vector index**（`pkg/graph/neo4j/`）

### 4.1 对 Diagram Sets 的可复用性

- ✅ embedding 接口可直接复用
- ⚠️ Neo4j 向量索引虽然可以承载 Diagram 节点，但**会污染代码知识图谱**（C8 约束），更适合用独立的 PostgreSQL 表 + （可选）pgvector

## 5. 项目分析 / 知识图谱

- `pkg/analyzer/` —— AST + IR + 符号表（支持 Go / Java / Rust）
- `pkg/graph/neo4j/` —— Cypher + 向量混合检索
- 前端消费：`web/app/src/components/kg-graph/` 用 G6 渲染

### 5.1 与 Draw V3 的关系

- DrawAgent 的 `get_project_symbol` / `get_project_callgraph` 工具直接调用 `pkg/graph/neo4j` 接口。
- `@symbol:Foo` 解析后通过同样接口取详情。

## 6. 后台任务 / Worker

- `pkg/worker/worker.go`（约 712 行）—— PostgreSQL 任务队列轮询
- 当前任务类型：代码分析 → IR 生成 → Neo4j 写入

### 6.1 对 Diagram Sets 索引的可复用性

- ✅ 直接新增 `JobType=diagramset_index`，复用 worker pool
- ⚠️ 需关注闲时调度策略（是否需要新加 priority / quiet window 概念，03 中决定）

## 7. 前端通用基建

| 类别 | 选型 | 备注 |
| --- | --- | --- |
| UI 库 | Radix UI + shadcn/ui | 已大量使用 |
| 状态管理 | Zustand + TanStack Query | 已大量使用 |
| 编辑器 | Monaco Editor | V2 已使用 |
| 图标 | Lucide React | 全站统一 |
| 拖拽 / Resizable | 部分用 `@xyflow/react`，无统一 Resizable 组件 | 本次需引入 `react-resizable-panels` |
| 流程图布局 | `@xyflow/react`（仅 kg-graph 使用） | 与 Draw 无直接关系 |

## 8. 落差总表（升级所需）

| 能力 | 现状 | 需新增 / 扩展 |
| --- | --- | --- |
| 多引擎绘图 | ✅ 完整（6 引擎） | 不动 |
| 双向绑定 | ✅ 完整 | 不动 |
| Agent 框架 | ✅ 完整 | **新注册 DrawAgent Skill + 工具** |
| LLM provider | ✅ 完整 | 前端补 UI 切换 |
| RAG 检索 | ✅ 代码域已用 | **新增图集域：独立表 + embedding** |
| 模板库 | ⚠️ 25 条硬编码 | **持久化 + 字段扩展 + 向量化** |
| 标签系统 | ❌ 无 | **新增 auto / user 双 namespace 标签** |
| 后台 indexing | ✅ Worker 框架在 | **新增 diagramset_index job** |
| @ 引用 | ❌ 无 | **前端解析 + 后端工具** |
| 三栏弹性布局 | ❌ 固定 | **react-resizable-panels** |
| 视觉与主题 | ⚠️ 与主项目脱节 | **统一暗色 + 折叠 + 全屏** |
| 项目集成 | ❌ Draw 不感知项目 | **DrawAgent 调用 pkg/graph 接口** |

## 9. 关键文件位置速查

| 角色 | 路径 |
| --- | --- |
| Draw V2 顶层 | `web/app/src/app/(dashboard)/draw/_v2/DrawV2Page.tsx` |
| Draw V2 防环路 | `web/app/src/app/(dashboard)/draw/_v2/hooks/useEngine.ts` |
| Draw V2 引擎注册 | `web/app/src/app/(dashboard)/draw/_v2/lib/engines/registry.ts` |
| Draw V2 共享 prompt | `web/app/src/app/(dashboard)/draw/_v2/lib/engines/prompts.ts` |
| Draw V2 模板源 | `web/app/src/app/(dashboard)/draw/_v2/lib/templates.ts` |
| 前端 chat | `web/app/src/app/api/draw/chat/route.ts` |
| 前端 mcp | `web/app/src/app/api/draw/mcp/route.ts` |
| 前端 render | `web/app/src/app/api/draw/render/route.ts` |
| Agent 引擎 | `pkg/agent/engine.go` + `pkg/agent/loop.go` |
| Agent Skill 脚手架 | `pkg/agent/skill.go` + `pkg/agent/skill_prompt.go` |
| Agent 工具注册 | `pkg/agent/tools/register.go` |
| RAG 管道 | `pkg/rag/pipeline.go` |
| RAG 检索器 | `pkg/rag/retriever.go` |
| Embedding | `pkg/generation/embedding.go` |
| Neo4j 接口 | `pkg/graph/neo4j/` |
| Worker | `pkg/worker/worker.go` |
