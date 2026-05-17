# 03 方案设计 —— Draw V3：Agent 化 + 弹性 UI + Diagram Sets 向量化

## 文档信息

- Task ID: 202605172145-draw-v3-agent-redesign
- 任务等级: A 级
- 日期: 2026-05-17
- 分支: feat/draw-v3-agent-redesign
- 状态: 草案（待评审）
- 依赖文档: 01-requirements.md / 02-current-state.md / research-smart-excalidraw-next.md

## 0. 整体方针一句话

**Draw V3 = 在 Draw V2 的 6 引擎骨架上，把「前端纯 completion」升级为「后端专职 DrawAgent」，把「前端硬编码模板」升级为「后端可向量检索的 Diagram Sets」，把「固定三栏」升级为「可拖拽 / 折叠 / 全屏」；视觉上以 code-scalpel 暗色主题为底，吸收参考开源仓库的 Prompt 工程与流式渲染精华。**

## 1. 候选方案对比

### 1.1 V3 vs 继续在 V2 上演进

| 方案 | 优点 | 缺点 |
| --- | --- | --- |
| A. 在 `_v2/` 原地大改 | 文件少 / 历史连续 | 与「V2 已收官」的事实矛盾；混淆维护边界；难以并行回归 |
| **B. 新增 `_v3/` 平行模块**（采纳） | 干净边界 / 可独立验证 / V2 立即冻结进入维护 | 一段时间双轨维护 |
| C. 直接覆写 V2 | 干净 | 不可回退，违背 C1 兼容性约束 |

**选 B**。`_v2/` 原状保留，仅在 `page.tsx` dispatcher 新增 V3 默认分支与 V2 回退分支。

### 1.2 DrawAgent 部署位置

| 方案 | 优点 | 缺点 |
| --- | --- | --- |
| A. 写在 Next API（TS） | 部署简单 / 无跨进程 | 与 code-scalpel 主体 `pkg/agent` 框架割裂 / 工具复用难 / 无法被 MCP 外部消费 |
| **B. 写在 Go `pkg/agent/skills/draw`**（采纳） | 复用 Skill 脚手架 / 复用 21 个现有工具 / 可被 MCP 暴露 / 与项目知识图谱同进程 | Next API 需做一层代理 |
| C. 起独立微服务 | 解耦 | 过度工程；当前规模无收益 |

**选 B**。`/api/draw/chat` V3 分支降级为薄代理，把请求 forward 到 Go 后端 DrawAgent endpoint，流式 SSE 透传给前端。

### 1.3 Diagram Sets 向量后端

| 方案 | 优点 | 缺点 |
| --- | --- | --- |
| A. 复用 Neo4j vector index（独立 Label） | 不引入新组件 | 污染代码知识图谱 / 与领域不内聚 / Diagram 与 Function 概念混在一张图 |
| **B. PostgreSQL + pgvector 扩展**（采纳） | 领域隔离 / 与 worker 共库 / SQL 友好 | 部署需启用 pgvector 扩展（变更 docker-compose） |
| C. 独立 Qdrant / Milvus | 性能强 | 引入新组件 / 部署成本高 / 当前规模无必要 |
| D. 纯内存 cosine | 零部署 | 重启丢索引 / 不支持百级以上 |

**选 B**，并附带降级方案：pgvector 不可用时回落到「embedding 列存为 bytea + 应用层 cosine」（性能差但功能可用）。

### 1.4 @ 引用解析位置

| 方案 | 优点 | 缺点 |
| --- | --- | --- |
| A. 前端解析 + 后端只做工具 | UX 即时 / 与现有工具自然耦合 | 前后端双份解析逻辑 |
| **B. 前端做自动补全 UI / 后端做权威解析**（采纳） | UX + 权威性兼顾 / 解析失败可走 agent 多轮澄清 | 实现稍复杂 |
| C. 纯后端正则 | 简单 | 无补全；用户体验差 |

**选 B**。前端展示候选 + 显式打 token；后端 DrawAgent 在工具上下文里解析 token，转 tool_use（如 `get_project_symbol`）。

### 1.5 Diagram Sets 索引时机

| 方案 | 优点 | 缺点 |
| --- | --- | --- |
| A. 用户创建模板即同步打标 / 索引 | 即时可检索 | 用户感受到延迟；LLM 失败影响主流程 |
| **B. 后台 worker 闲时批量**（采纳） | 不阻塞主流程 / 可重跑 | 新模板有几分钟「未索引」窗口 |
| C. 定时批处理（cron） | 简单 | 调度不灵活 |

**选 B**，复用 `pkg/worker` + `pkg/queue`，新增 `diagramset_index` job type。「闲时」通过 worker 的 priority 队列实现（`diagramset_index` 优先级最低）。

### 1.6 Resizable 组件选型

| 方案 | 优点 | 缺点 |
| --- | --- | --- |
| **A. `react-resizable-panels`**（采纳） | 轻量 / shadcn 官方推荐 / 支持嵌套 + 折叠 + 持久化 | 增加约 12 KB 依赖 |
| B. 自手写 mousedown / move | 无依赖 | 易出 bug / 不支持持久化 / 折叠麻烦 |
| C. Allotment / react-split | 功能多 | 包大 / 与 shadcn 风格不一致 |

**选 A**。

## 2. 最终方案总览

```
                          ┌──────────────────────────────────────────────┐
                          │  浏览器                                       │
                          │  ┌──────────────────────────────────────────┐│
                          │  │  /draw  (V3 默认)                        ││
                          │  │  ┌──────┬─────────────────────┬────────┐ ││
                          │  │  │ Left │ Center (Canvas)     │ Right  │ ││
                          │  │  │ Tmpl │ Engine | Code | Pvw │ AIChat │ ││
                          │  │  │ Tags │ (Tab 切换或上下分屏)│ + Tools│ ││
                          │  │  │ ProjS│                     │ + @ Hint│ ││
                          │  │  └──────┴─────────────────────┴────────┘ ││
                          │  │       ↑ 三向 react-resizable-panels      ││
                          │  │       ↑ 单击折叠 / 全屏                  ││
                          │  └──────────────────────────────────────────┘│
                          └────────────────────┬──────────────────────────┘
                                               │
       ┌───────────────────────────────────────┼────────────────────────────┐
       │ Next.js                                                              │
       │  /api/draw/chat (V3 分支)  ─────► 转发 SSE                            │
       │  /api/draw/render          ─────► PlantUML server (已存在)            │
       │  /api/draw/mcp             ─────► 暴露 DrawAgent 工具供外部 IDE       │
       │  /api/diagramsets/*  (新)  ─────► PG CRUD + 检索                      │
       └─────────────────────────────────┬─────────────────────────────────────┘
                                         │
       ┌─────────────────────────────────┴───────────────────────────────────┐
       │ Go 后端 (cmd/api)                                                    │
       │                                                                      │
       │  pkg/agent.Engine ──┬── pkg/agent/skills/draw  (新) ◄─── 本任务核心  │
       │                     │     ├ system prompt (按引擎分版)               │
       │                     │     ├ tools                                    │
       │                     │     │   ├ retrieve_diagram_template            │
       │                     │     │   ├ borrow_diagram_style                 │
       │                     │     │   ├ get_project_symbol                   │
       │                     │     │   ├ get_project_callgraph                │
       │                     │     │   ├ search_project_files                 │
       │                     │     │   ├ explain_diagram                      │
       │                     │     │   ├ generate_diagram_source              │
       │                     │     │   └ modify_diagram_source                │
       │                     │     └ context_resolver (@ 引用)                │
       │                     │                                                │
       │                     └── pkg/agent/tools (已有 21 工具，可选复用)      │
       │                                                                      │
       │  pkg/diagramsets (新) ── model / repo / service / indexer            │
       │  pkg/worker      ─────── 新增 diagramset_index job                   │
       │  pkg/generation/embedding (已有)                                     │
       │  pkg/graph/neo4j (已有，被 get_project_symbol 等工具调用)            │
       │                                                                      │
       │  PostgreSQL (pgvector 扩展)                                          │
       │    diagram_sets / diagram_tags / diagram_embeddings                  │
       └──────────────────────────────────────────────────────────────────────┘
```

## 3. UI 三栏弹性布局

### 3.1 布局规则

- 使用 `react-resizable-panels`：根级 horizontal `PanelGroup`，含 3 个 `Panel`。
- 默认尺寸（百分比）：左 18% / 中 56% / 右 26%。
- 最小尺寸：左 12% / 中 30% / 右 18%。
- 每栏顶部有 collapse 按钮：折叠后宽度变 0，但保留 4px 抓手以便恢复。
- F11 / 顶部 toolbar 的「全屏画布」按钮：将左右两栏 collapse，画布占满。
- 用户拖拽 + 折叠状态持久化至 `localStorage.drawV3LayoutV1`。

### 3.2 中部画布的子布局

中部内部进一步是 vertical `PanelGroup`：

```
┌── Center ────────────────────────────────┐
│  [Engine ▾]  [ChartType ▾]  [⋯ Toolbar]  │  顶 bar (固定 40px)
├──────────────────────────────────────────┤
│                                          │
│   Canvas / Preview （主区，默认 70%）      │
│                                          │
├──────────────────────────────────────────┤
│   Code (Monaco, 默认 30%, 可拖, 可折)     │
└──────────────────────────────────────────┘
```

Code 与 Canvas 之间可垂直拖拽；Code 默认折叠为 24px 状态条，单击展开。

### 3.3 三栏组件构成

| 栏 | 组件 | 说明 |
| --- | --- | --- |
| Left | `<DiagramLibraryPanel>` | Tab1 我的图集 / Tab2 模板库 / Tab3 当前项目 |
| Left | `<ProjectContextWidget>` | 显示已被分析的项目列表，单击选中作为「当前项目」（写入 Zustand） |
| Center | `<EngineSelector>` + `<ChartTypeSelector>` + `<CanvasArea>` + `<CodePanel>` | 已存在的 V2 组件改造 |
| Right | `<AIChatV3>` | 三 Tab 输入（文本 / 文件 / 图片）+ 流式 thread |
| Right | `<AgentInspector>` | 折叠面板，展示 tool_use / tool_result 时间线（调试 + 可见性） |

### 3.4 视觉规范

- 主题：以 code-scalpel 现有暗色（Activity Bar 风）为底，亮色镜像。
- Tailwind token：复用 `globals.css` 中已定义 CSS variable，不新建。
- 圆角：组件统一 `rounded-md`（6px），抓手 / 分隔条 `rounded-none`。
- 阴影：仅模态 / 悬浮工具栏使用 `shadow-md`，主体扁平。
- 字体：继承根 `font-sans`；代码区 `font-mono`（Fira Code）。
- 暗色与亮色：通过 `data-theme` 与 `prefers-color-scheme` 双重支持，开关位于顶 toolbar。

### 3.5 顶部 toolbar

```
[Logo Draw V3] [文件 ▾] [视图 ▾] [模型 ▾]   …搜索…   [主题切换] [全屏画布] [帮助]
```

- 「模型 ▾」复用参考仓库的多配置思路：下拉列出已注册 provider + 模型，单击切换激活；管理入口跳到 `/settings/llm-providers`（如已有则复用）。

## 4. Draw Agent 设计（核心）

### 4.1 Skill 注册

在 `pkg/agent/skills/draw/skill.go` 注册：

```go
func Register(reg *agent.SkillRegistry) {
    reg.Register(&agent.Skill{
        ID:           "draw",
        DisplayName:  "Draw Agent",
        Description:  "生成、编辑、解释多种引擎的图表，可引用已分析项目与图集",
        SystemPrompt: buildSystemPrompt,  // 接收 EngineID + 上下文，动态生成
        Tools:        drawTools(),        // 见 4.3
        MaxLoops:     6,
        EventStream:  true,
    })
}
```

`engine.go` 的 SkillRegistry 加载已存在（详见 02 §3.3），实现阶段需确认调用入口（如 `cmd/api` 中是否需要显式 wire）。

### 4.2 System Prompt 设计

采取**分层组合**：

```
SystemPrompt(engineID, lang) =
    [公共抽象层]            // 角色 / 协议 / 工具使用规则
  + [引擎专属层(engineID)]   // 该引擎 DSL 教学 + 示例
  + [图表类型规范]           // 22 种 chart type → 视觉规范（参考仓库分类法）
  + [@ 引用约定]             // 用户消息中 @token 如何被解析
```

公共层骨架（自主重写，不复制参考仓库 system prompt 原文）：

```
你是 code-scalpel 项目内的专职绘图 Agent，名为 DrawAgent。

工作目标：
- 根据用户描述（可能含 @ 引用），生成 / 编辑 / 解释指定引擎的图表源码。
- 优先调用工具获取事实，避免凭空捏造（如 @symbol:Foo 必须先调 get_project_symbol）。
- 输出协议严格按引擎层指定的格式；若用户改了引擎，按新引擎重生成。

工具使用规则：
- ...（标准 ReAct 描述）
- 单次回复最多 5 个工具调用；超过请汇总后再追问。
- 任何工具失败 ≥ 2 次必须放弃该路径，转述局限性给用户。
```

引擎专属层（每个引擎一份）：放在 `pkg/agent/skills/draw/prompts/<engine>.md`，由 `buildSystemPrompt` 在请求时加载。例如 mermaid 版本会包含 Mermaid 主要 chart 类型语法摘要 + 5-8 个 in-context 例子；excalidraw 版本会包含 ExcalidrawElementSkeleton API 教学 + JSON 输出契约。

图表类型规范层：复用参考仓库的「22 种 chart type 分类法」做命名（但内容自写），存为 `pkg/agent/skills/draw/prompts/chart_types.md`。用户在 UI 选定 chartType 后注入对应段落。

### 4.3 工具集

| 工具 name | 入参 schema（简） | 用途 | 实现位置 |
| --- | --- | --- | --- |
| `retrieve_diagram_template` | `{ intent, engine?, style_ref?, top_k? }` | 按内容意图 + 可选风格参考，从 Diagram Sets 检索 top-k 模板 | `pkg/agent/skills/draw/tools/retrieve_template.go` → `pkg/diagramsets.Search` |
| `borrow_diagram_style` | `{ template_id }` | 取某模板的「风格特征」摘要（颜色 / 形状 / 布局风格）供生成时套用 | `pkg/agent/skills/draw/tools/borrow_style.go` |
| `get_project_symbol` | `{ project_id, symbol }` | 取符号详情 + 邻接关系 | 复用 `pkg/graph/neo4j.GetEntity` |
| `get_project_callgraph` | `{ project_id, root_symbol, depth? }` | 取以某符号为根的调用子图 | 复用 `pkg/graph/neo4j.GetCallSubgraph` |
| `search_project_files` | `{ project_id, query }` | 在已分析项目中搜文件 | 复用 `pkg/agent/tools.SearchInFilesTool` |
| `explain_diagram` | `{ source, engine }` | 把一段引擎源码逆向解释为自然语言 | 调 LLM |
| `generate_diagram_source` | `{ engine, intent, context, chart_type? }` | 生成 / 重生成源码 | 调 LLM，按 4.2 prompt 组合 |
| `modify_diagram_source` | `{ engine, current_source, instruction }` | 增量改源码 | 调 LLM |

设计要点：

- `retrieve_diagram_template` 是「内容匹配」主路径；`borrow_diagram_style` 是「风格匹配」主路径；两路均使用向量检索但向量字段不同（见 §6.3）。
- 所有工具调用结果统一通过 `pkg/agent/loop.go` 写回 LLM 上下文，无需额外编排。
- 工具 schema 复用 `pkg/agent/types.ToolDescription`，前端 MCP 列表自动可见。

### 4.4 一次典型对话流程

```
用户: 帮我画 @project:my-rs 中 ParseExpr 的调用图，风格参考 @diagram:tmpl-graphviz-clean

Agent (think): 需要先取 ParseExpr 的调用子图 + 借模板风格
Agent (tool): get_project_callgraph(project_id="my-rs", root_symbol="ParseExpr", depth=2)
Agent (tool_result): { nodes: [...], edges: [...] }
Agent (tool): borrow_diagram_style(template_id="tmpl-graphviz-clean")
Agent (tool_result): { engine: "graphviz", style_summary: "圆角矩形 + 浅灰背景 + 蓝色边 + LR 布局" }
Agent (tool): generate_diagram_source(engine="graphviz", intent="render call graph", context={nodes, edges}, chart_type="callgraph")
Agent (tool_result): "digraph G { rankdir=LR; ... }"
Agent (final): 这里是基于 my-rs 项目中 ParseExpr 的调用图，按 tmpl-graphviz-clean 风格生成。源码已经写入编辑器，画布同步刷新。
```

前端通过 `AgentInspector` 折叠面板展示 thought + 每次 tool 调用 + result，可调试可教学。

### 4.5 与前端的协议

`/api/draw/chat`（V3 分支）请求体：

```ts
{
  v: 3,
  engine: RegisteredEngineId,
  chartType: string,  // "auto" | "flowchart" | ...
  source: string,     // 当前编辑器内容（用于 modify 场景）
  message: string,    // 用户文本，含 @ token
  attachments?: { kind: "image"|"file", dataB64, mime }[],
  projectId?: string,
  history?: { role: "user"|"assistant", content: string }[]
}
```

响应：SSE 流，事件类型：

- `event: agent.thought` —— agent 内心独白（可隐藏）
- `event: agent.tool_use` —— `{ id, name, args }`
- `event: agent.tool_result` —— `{ id, result_summary }`
- `event: source.delta` —— 引擎源码增量（Monaco 边收边写）
- `event: source.final` —— 最终源码（用于一次性 commit 给 useEngine.setSource）
- `event: chat.delta` —— 给用户看的助理消息增量
- `event: error` —— 异常
- `event: done` —— 终止

## 5. @ 引用机制

### 5.1 语法

```
@project:<projectId|"current">
@symbol:<qualifiedName>      ex. @symbol:pkg/foo.Bar
@file:<repoRelativePath>
@diagram:<diagramSetId>
```

### 5.2 前端

- 在 `AIChatV3` 输入框检测 `@`，弹出 popover 候选列表，候选源：
  - `current` 项目 → `useDrawProject().activeProject`
  - 项目下符号 / 文件 → 调 `/api/projects/{id}/symbols?q=...`（已有）/ `/files?q=...`（已有，否则新增）
  - 模板 → 调 `/api/diagramsets?q=...`（新）
- 选中候选 → 插入 `@kind:id`，用 Tag 样式（不可编辑 chip）。

### 5.3 后端

- DrawAgent 在 `Loop` 开始前的 context resolver：扫描 message 中的 token，每个 token 转成一次「显式 tool_result 注入」（无需 LLM 主动调用），节省 ReAct 步数。
- 解析失败的 token：保留在 message 中并附加一句「未能解析」，让 LLM 在下一轮决定是否调用 search 工具。

## 6. Diagram Sets 向量化

### 6.1 数据模型（PostgreSQL）

```sql
CREATE EXTENSION IF NOT EXISTS vector;  -- pgvector

CREATE TABLE diagram_sets (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         TEXT NOT NULL,
  engine       TEXT NOT NULL,            -- mermaid|plantuml|...
  source       TEXT NOT NULL,
  description  TEXT,
  thumbnail    TEXT,                     -- s3 key
  author       TEXT,
  source_kind  TEXT NOT NULL,            -- 'builtin'|'user'|'ai_generated'
  created_at   TIMESTAMPTZ DEFAULT now(),
  updated_at   TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE diagram_tags (
  diagram_id   UUID REFERENCES diagram_sets(id) ON DELETE CASCADE,
  namespace    TEXT NOT NULL,            -- 'auto'|'user'
  tag          TEXT NOT NULL,
  weight       REAL DEFAULT 1.0,
  locked       BOOLEAN DEFAULT FALSE,    -- 用户锁定后 auto 不再覆盖
  PRIMARY KEY (diagram_id, namespace, tag)
);

CREATE TABLE diagram_embeddings (
  diagram_id   UUID REFERENCES diagram_sets(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL,            -- 'content'|'style'
  model        TEXT NOT NULL,            -- 'text-embedding-3-small' 等
  dim          INT NOT NULL,
  vector       VECTOR(1536),             -- 维度由配置决定
  indexed_at   TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (diagram_id, kind, model)
);

CREATE INDEX diagram_embeddings_content_ivfflat
  ON diagram_embeddings USING ivfflat (vector vector_cosine_ops) WITH (lists = 100)
  WHERE kind = 'content';

CREATE INDEX diagram_embeddings_style_ivfflat
  ON diagram_embeddings USING ivfflat (vector vector_cosine_ops) WITH (lists = 100)
  WHERE kind = 'style';
```

降级方案：若 pgvector 不可用，`vector` 列改为 `bytea`，检索退化为 Go 端 cosine（保留同样 schema 与代码路径）。

### 6.2 LLM 闲时打标

worker job：

```go
type DiagramIndexJob struct {
    DiagramID  uuid.UUID
    Steps      []string  // ["summarize", "tag", "embed_content", "embed_style"]
}
```

四步：

1. **summarize**：调 LLM 把 `source` 摘要成 ≤ 80 字中文描述（仅当 description 为空 / `locked=false`）。
2. **tag (auto)**：调 LLM JSON-mode 抽 3-6 个 tag（受控词表 = 22 种 chart type ∪ 8 种风格词如 `clean / colorful / dense / minimal / playful / corporate / dark / handdrawn`）。写入 `diagram_tags (namespace='auto', locked=false)`。
3. **embed_content**：以 `{name}\n{description}\n{tags}` 为文本调 embedding，写入 `kind='content'`。
4. **embed_style**：以 source 经「风格特征提取」后的字符串调 embedding，写入 `kind='style'`。

风格特征提取（启发式，纯字符串处理，便宜可控）：

- mermaid / plantuml / graphviz / d2：抽取 `theme`, `classDef`, `style`, `fill`, `stroke`, `rankdir`, `direction` 等关键字 + 出现频次
- excalidraw / drawio：抽 `strokeColor` / `backgroundColor` / `roughness` 的统计直方图
- 将上述特征序列化为短文本（如 `theme=dark; rankdir=LR; classDef=node{fill:#cce}`）作为 embedding 输入

闲时调度：worker 优先级队列；`diagramset_index` 优先级最低；引入 `quiet_window`（如 CPU 5 分钟均值 < 50% 才出队），由 `pkg/coordination` 决定。

### 6.3 两路检索

`pkg/diagramsets/service.Search`：

```go
type SearchReq struct {
    Intent     string          // 自然语言意图（用于 content 路）
    StyleRef   *uuid.UUID      // 已有模板 id（用于 style 路）
    StyleHint  string          // 或自由文本风格描述
    Engine     *string         // 限定引擎
    Tags       []string        // 必含 / 任一
    TopK       int             // 默认 6
}

type Match struct {
    Diagram   DiagramSet
    Scores    map[string]float32  // {"content":0.81, "style":0.62}
    Final     float32             // 加权
}
```

- 若 `Intent` 非空：对 `content` 索引做 top-K（K × 3 候选）。
- 若 `StyleRef` 或 `StyleHint` 非空：对 `style` 索引做 top-K（K × 3 候选）。
- 合并两路候选，按 `Final = α·content + β·style + γ·tag_match`（默认 α=0.6, β=0.3, γ=0.1）排序。
- 引擎过滤、tag 过滤在 SQL where 阶段完成（减少 cosine 计算量）。

### 6.4 前端管理 UI

新增路由 `/diagram-sets`（替代旧 `/graph-templates`，旧路由 301 重定向）：

- 列表：缩略图网格 + 标签 chip + engine 徽标 + 相似度搜索框
- 详情抽屉：source 预览（Monaco 只读）+ 标签编辑（user 命名空间）+ 锁定开关 + 重新索引按钮 + 删除
- 新建：从画布「另存为图集」+ 直接粘贴 source 创建
- 标签管理：批量重命名 / 合并 / 删除

### 6.5 模板播种

初次部署：将 V2 的 23 个硬编码模板（`_v2/lib/templates.ts`）迁移成数据库 seed，写入 `migrations/00xx_seed_diagram_sets.sql`。前端模板抽屉数据源从 `templates.ts` 切到 `/api/diagramsets`。

## 7. 变更点清单

### 7.1 新增

```
pkg/agent/skills/draw/
├── skill.go
├── prompts/
│   ├── common.md
│   ├── mermaid.md
│   ├── plantuml.md
│   ├── graphviz.md
│   ├── d2.md
│   ├── excalidraw.md
│   ├── drawio.md
│   └── chart_types.md
├── tools/
│   ├── retrieve_template.go
│   ├── borrow_style.go
│   ├── explain_diagram.go
│   ├── generate_source.go
│   ├── modify_source.go
│   └── tools_test.go
└── context_resolver.go    # @ 引用解析

pkg/diagramsets/
├── model.go
├── repo.go                # PostgreSQL CRUD
├── service.go             # Search / CRUD facade
├── indexer.go             # LLM 摘要 / tag / embedding
├── style_features.go      # 启发式风格特征提取
└── service_test.go

pkg/worker/jobs/diagramset_index.go

migrations/
├── 0020_diagram_sets.sql
├── 0021_diagram_tags.sql
├── 0022_diagram_embeddings.sql
└── 00xx_seed_diagram_sets.sql

web/app/src/app/(dashboard)/draw/_v3/
├── DrawV3Page.tsx
├── hooks/
│   ├── useDrawAgentChat.ts   # 替换 useEngine 的 AI 分支
│   └── useLayoutPersistence.ts
├── components/
│   ├── layout/
│   │   ├── ResizableShell.tsx
│   │   ├── LeftPanel.tsx
│   │   ├── CenterPanel.tsx
│   │   ├── RightPanel.tsx
│   │   └── TopToolbar.tsx
│   ├── chat/
│   │   ├── AIChatV3.tsx
│   │   ├── MentionInput.tsx        # @ 候选 popover
│   │   ├── AgentInspector.tsx
│   │   └── AttachmentTabs.tsx
│   ├── library/
│   │   ├── DiagramLibraryPanel.tsx
│   │   ├── DiagramCard.tsx
│   │   └── TagFilter.tsx
│   └── canvas/                     # 复用 _v2 的 ExcalidrawCanvas 等
└── lib/
    ├── mention-parser.ts
    └── layout-defaults.ts

web/app/src/app/(dashboard)/diagram-sets/page.tsx
web/app/src/app/api/diagramsets/route.ts
web/app/src/app/api/diagramsets/[id]/route.ts
web/app/src/app/api/diagramsets/[id]/reindex/route.ts

THIRD_PARTY_NOTICES.md   # 若复用任何 MIT 文件
```

### 7.2 修改

- `web/app/src/app/(dashboard)/draw/page.tsx` —— 增加 V3 分支，默认走 V3
- `web/app/src/app/api/draw/chat/route.ts` —— V3 分支做 SSE 代理到 Go 后端 DrawAgent
- `web/app/src/app/api/draw/mcp/route.ts` —— 新增 DrawAgent 工具暴露
- `web/app/src/components/templates/template-list.tsx` —— 数据源切换 + 标签 + 相似度
- `cmd/api` 路由注册 —— 新增 `/api/diagramsets/*` 与 `/internal/agent/draw/stream` endpoints
- `pkg/agent/skill_registry.go`（若已有）—— 注册 DrawSkill
- `deployments/docker/docker-compose.yml` —— PostgreSQL 镜像换为 `pgvector/pgvector:pg16`（或保留 pg + 启 init.sql 启 extension）

### 7.3 删除（延后）

- 暂不删除任何文件；`_v2/` 与 `graph-templates/` 旧路由继续保留 1 个 minor 版本

## 8. 接口 / 数据 / 配置变更

### 8.1 HTTP API（前端可调）

| Method | Path | 说明 | 状态 |
| --- | --- | --- | --- |
| POST | `/api/draw/chat` | V3 SSE 代理 + V2 兼容 | 修改 |
| GET | `/api/diagramsets` | 列出（支持 q / engine / tags / limit / offset） | 新增 |
| POST | `/api/diagramsets` | 创建 | 新增 |
| GET | `/api/diagramsets/:id` | 详情 | 新增 |
| PATCH | `/api/diagramsets/:id` | 更新（含 tag 编辑） | 新增 |
| DELETE | `/api/diagramsets/:id` | 删除 | 新增 |
| POST | `/api/diagramsets/:id/reindex` | 触发重索引 | 新增 |
| POST | `/api/diagramsets/search` | 内容 / 风格双路检索 | 新增 |

### 8.2 数据结构

- 后端 Go：`pkg/diagramsets/model.go`（与 §6.1 schema 1:1）
- 前端 TS：`web/app/src/lib/diagramsets/types.ts`

### 8.3 配置

新增环境变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DRAW_AGENT_MAX_TOOL_LOOPS` | 6 | DrawAgent 单次对话最多工具循环步数 |
| `DRAW_AGENT_STREAM_TIMEOUT_MS` | 60000 | 单次流式响应总超时 |
| `DIAGRAMSETS_INDEX_BATCH_SIZE` | 16 | worker 每批处理模板数 |
| `DIAGRAMSETS_INDEX_QUIET_CPU_THRESHOLD` | 0.5 | 平均 CPU < 阈值才出队 |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | 索引使用模型 |
| `EMBEDDING_DIM` | 1536 | embedding 向量维度（与表 DDL 一致） |
| `DIAGRAMSETS_VECTOR_BACKEND` | `pgvector` | 可选 `appcosine` 降级 |

不新增凭证类变量；DrawAgent 复用 `pkg/agent/provider_registry` 的现有凭证体系，遵守 memory 中 `feedback_llm_creds_handling` 纪律。

## 9. 兼容性影响

| 维度 | 变化 |
| --- | --- |
| URL | `/draw` 默认 V3；`/draw?engine=v2` 回退 V2；`/draw?engine=legacy` 回退 V1 |
| `/graph-templates` | 301 重定向到 `/diagram-sets` |
| `/api/draw/chat` | V3 走 agent；旧请求体（无 `v:3`）走 V2 路径 |
| MCP `/api/draw/mcp` | 工具列表增加，旧工具保留 |
| 数据库 | 仅新增表，无改 schema |
| 部署 | docker-compose pg 镜像变更（需要 pgvector） |
| 凭证 | 不变 |

## 10. 回滚方案

| 失败场景 | 回滚步骤 |
| --- | --- |
| V3 UI 致命渲染问题 | 在 `page.tsx` dispatcher 把 V3 分支临时关掉，默认走 V2；URL 加 banner 提示 |
| DrawAgent 后端崩溃 | `/api/draw/chat` V3 分支 try/catch，降级到 V2 完全本地 `streamText` |
| DB 迁移失败 | 迁移幂等可重跑；如灾难性失败，可 `DROP TABLE diagram_sets, diagram_tags, diagram_embeddings`，前端 `/api/diagramsets` 返回 503，模板抽屉降级到读 `_v2/lib/templates.ts` |
| pgvector 不可用 | 通过 env `DIAGRAMSETS_VECTOR_BACKEND=appcosine` 切换到 Go 端 cosine |
| LLM provider 异常 | 同现有 advisor / V2 chat 的统一处理路径 |

## 11. 验证方案（待 04 阶段按此展开）

| 编号 | 项目 | 方式 |
| --- | --- | --- |
| V1 | 三栏拖拽 + 折叠 + 全屏 | Chromium 截图（默认 / 折叠左 / 折叠右 / 全屏） |
| V2 | DrawAgent 工具调用 | 后端 log 抓 tool_use 事件；至少 2 个工具被调用 |
| V3 | @ 引用解析 | E2E：分别 @ project / symbol / file / diagram，每种验证 result_summary |
| V4 | 内容路检索 | seed 23 模板 + 自造 30 模板 → 「我要画状态机」命中相关模板，relevance@5 ≥ 0.8 |
| V5 | 风格路检索 | 取 1 个模板做 styleRef，检索回来的 top-5 在风格特征字符串上有 ≥ 60% 重叠 |
| V6 | worker 闲时索引 | 注入 50 个模板 → 一段时间后所有都有 auto tag + 两路 embedding |
| V7 | 回退 V2 / V1 | 三种 URL 各跑一次 smoke |
| V8 | 凭证安全 | grep 整个 PR 树 + commit 历史，无明文 key |
| V9 | 许可证合规 | 若复用任何 MIT 文件，THIRD_PARTY_NOTICES.md 中可见署名 |

## 12. 排期建议（指示性，非承诺）

| 阶段 | 范围 | 估时 |
| --- | --- | --- |
| P1 | 后端：DB 迁移 + diagramsets 模块 + 播种 + 闲时 indexer | 3 天 |
| P2 | 后端：DrawAgent Skill + 8 个工具 + context resolver | 3 天 |
| P3 | 前端：`_v3/` 骨架 + ResizableShell + 三栏 + Top toolbar + 主题统一 | 2 天 |
| P4 | 前端：AIChatV3 + MentionInput + AgentInspector + AttachmentTabs | 2 天 |
| P5 | 前端：DiagramLibraryPanel + `/diagram-sets` 管理 UI | 2 天 |
| P6 | 接通：chat 代理 / MCP / 配置切换 | 1 天 |
| P7 | 验证 + 04 / 05 文档 | 2 天 |

**共约 15 个工作日（不并行）**。Phase 间存在依赖：P1 → P2 → P4 / P5 → P6 → P7；P3 与 P1 / P2 可并行。

## 13. 风险与缓解（与 01 §6 呼应）

| 编号 | 风险 | 缓解 |
| --- | --- | --- |
| R1 | 演示站不开源 | 03 已明确不模仿具体视觉，仅借鉴功能性 |
| R2 | 自动打标质量 | namespace + 锁定 + 一键清理 |
| R3 | embedding 故障 | 死信 + 退避；前端列表对未索引模板降级展示 |
| R4 | Agent 超步 | MaxLoops + 客户端超时 + AgentInspector 让用户看见原因 |
| R5 | @ 歧义 | 候选列表 + 后端 agent 多轮澄清 |
| R6 | 双轨维护 | V2 仅修严重 bug；3 个月后评估下线 |
| R7 | pgvector 运维 | 提供 appcosine 降级 |
| R8 | 多 provider UI 与 `.api_key` 冲突 | 前端只读暴露 + 不写凭证 |

## 14. 未决问题（评审时确认）

- **Q1** 22 种 chart type 是否需要本地化为中文 enum？默认保留英文 ID，UI 显示中文。
- **Q2** `/diagram-sets` 是否需要 RBAC？默认与 `/graph-templates` 一致（无 RBAC，全员可见可改）。
- **Q3** 模板缩略图生成是否要落 S3？默认是，复用 `pkg/storage`。
- **Q4** 是否给 DrawAgent 增加「可写」权限（自动保存生成图到 Diagram Sets）？默认否（C 约束 / 非目标）。
- **Q5** Excalidraw / Drawio 这类画布引擎的「风格特征」提取细节是否需要后续 ADR？建议是。
