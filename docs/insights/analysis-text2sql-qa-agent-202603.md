# Text2SQL / QA / Agent 功能架构分析与迭代建议

> 本文档深入分析 Code Scalpel 中 Text2SQL（图查询）、QA（问答）、Agent（智能分析）三大核心功能的现状、混乱点、技术短板和迭代方向。

---

## 一、当前功能全景：五套查询系统并存

目前项目中存在**五套**面向用户的查询/分析系统，各自有独立的前端入口、后端接口和执行路径：

```
用户
 │
 ├──① 直接 Cypher 查询    /graph-db/:id/query     POST /graph/query
 │     手写 Cypher → 直接执行 → 返回表格
 │
 ├──② QA 问答（RAG）       /graph-db/:id/qa        POST /graph/qa
 │     自然语言 → 向量检索+图扩展 → LLM 生成回答+Cypher → 执行 → 返回回答+表格+来源
 │
 ├──③ QA 问答（Legacy）    /codesets/:id/qa         POST /graph/qa（同一接口，但布局不同）
 │     自然语言 → Schema → LLM 生成 Cypher → 执行 → 返回回答+表格
 │
 ├──④ 结构化分析仪表盘     /graph-db/:id/analysis   GET /graph/analysis/*（30+ 端点）
 │     预定义面板 → 硬编码 Cypher → 返回结构化数据
 │
 └──⑤ Agent 智能分析       /codesets/:id/agent      POST /agent/analyze | /agent/ask
       策略/自由问题 → ReAct 循环（Planner + 19 个工具） → LLM 综合 → Markdown 报告
```

### 核心问题：功能边界模糊

| 问题 | 表现 |
|------|------|
| **同一个问题，五个入口** | "这个项目有哪些包？"可以通过 QA 问、通过 Analysis 面板看、通过 Agent 跑、通过 Cypher 手写、甚至两个不同的 QA 页面 |
| **同一接口，两个页面** | `/graph/qa` 被 `/graph-db/:id/qa` 和 `/codesets/:id/qa` 两个前端页面使用，布局不同 |
| **结果不一致** | 同样的问题，QA 返回 LLM 生成的自然语言+Cypher，Analysis 返回确定性的结构化数据，Agent 返回 Markdown 报告——用户不知道该信哪个 |
| **能力重叠** | Agent 的 19 个工具和 Analysis API 的 30+ 端点是**完全相同的底层查询**，只是包装方式不同 |
| **入口割裂** | `/graph-db/` 和 `/codesets/` 是两套导航体系，用户需要在两个地方寻找相似功能 |

---

## 二、三大功能的技术细节剖析

### 2.1 Text2SQL / 图查询

**当前实现**：两条路径

```
路径 A（RAG，当 Embedding 可用时）:
  问题 → 向量检索 topK=10 → 图邻居扩展 → RRF 融合
       → 组装上下文（代码片段+Schema） → LLM 生成回答+Cypher
       → 执行 Cypher → 返回 {answer, cypher, rows, sources}

路径 B（Legacy，回退路径）:
  问题 → 获取 Graph Schema → LLM 仅靠 Schema 生成 Cypher
       → 执行 Cypher → 返回 {answer, cypher, rows}（无 sources）
```

**技术短板**：

| 问题 | 详情 | 影响 |
|------|------|------|
| **RAG 依赖外部 Embedding** | 需要 OpenAI embedding API + Neo4j 向量索引，否则降级为纯 Schema 生成 | 大多数部署环境只有 Legacy 路径可用 |
| **Schema 描述信息量不足** | `GetGraphSchema()` 只返回节点标签和关系类型名称，没有属性名/值范围/基数 | LLM 生成的 Cypher 常因不知道属性名而错误 |
| **无查询验证** | LLM 生成的 Cypher 直接执行，没有语法检查、结果预估或安全边界 | 可能生成笛卡尔积导致超大结果 |
| **无结果解释** | 返回原始表格数据，LLM 的 answer 字段只是基于猜测的解释 | LLM 可能回答与实际数据不符 |
| **缓存为零** | 相同的问题每次都重新检索+LLM 调用 | 成本高，延迟不稳定 |
| **向量索引未自动创建** | 分析完项目后不会自动建 embedding 索引 | 用户不知道为什么 RAG 不工作 |

### 2.2 QA 问答

**本质**：QA 就是 Text2SQL 加了一个聊天 UI。后端接口完全相同（`POST /graph/qa`），只是前端呈现不同。

**技术短板**：

| 问题 | 详情 | 影响 |
|------|------|------|
| **无对话上下文** | 每次提问都是独立的，无法追问 "那个函数的调用者是谁？" | 体验远不如 ChatGPT 等产品 |
| **无流式输出** | 等待 LLM 全部生成完才返回（虽然有 SSE 的代码路径但实际只发一个事件） | 大延迟，用户以为卡了 |
| **两套 QA 页面** | `/graph-db/:id/qa` 和 `/codesets/:id/qa` 功能几乎相同 | 用户困惑 |
| **Sources 展示不友好** | 来源列表只有函数名和文件路径，无法直接跳转到代码 | 来源的价值打了折扣 |
| **错误处理粗糙** | LLM 生成了无效 Cypher 时，错误信息直接暴露给用户（Neo4j 原始错误） | 用户体验差 |

### 2.3 Agent 智能分析

**本质**：一个 ReAct 循环 — Planner (LLM) 选择工具 → Executor 执行工具 → 收集结果 → Synthesizer (LLM) 生成报告。

**两种模式**：
- **策略模式**（`executeStrategy`）：预定义工具步骤列表，顺序执行后交给 LLM 综合
- **自由模式**（`executeFreeForm`）：LLM 自主决定每一步用什么工具，最多 20 步

**技术短板**：

| 问题 | 严重度 | 详情 |
|------|--------|------|
| **Planner 提示词质量差** | 高 | 工具列表只传名字，没有任何描述。LLM 要从 `get_field_access` 这种名字猜测用途 |
| **无 few-shot 示例** | 高 | 提示词要求 LLM 输出严格 JSON，但没给任何正确示例 |
| **嵌套 JSON 字符串** | 高 | `tool_args` 要求是 JSON 字符串（`"{\"key\":\"val\"}"`），LLM 容易生成嵌套对象而非字符串 |
| **无源码获取能力** | 高 | 19 个工具全是图查询，没有 `get_source_code` 工具。Agent 报告引用函数名但不知道函数做了什么 |
| **无语义搜索能力** | 高 | 没有 `semantic_search` 工具，无法回答 "哪个函数处理了认证？" |
| **History 截断过度** | 中 | 每步输出截断为 2000 字符，synthesis 阶段截断为 4000 字符。大型分析丢失关键数据 |
| **无错误恢复** | 中 | 工具执行失败后只记录错误，不重试也不换工具 |
| **策略覆盖面窄** | 中 | security_scan 只能看 goroutine 启动点和写冲突，无法分析 mutex、channel、race condition |
| **无成本控制** | 中 | 不追踪 token 使用量，无 budget 限制。一次分析可能消耗大量 API 调用 |
| **综合报告质量不稳定** | 中 | Synthesizer 只是把数据丢给 LLM，没有结构化模板约束输出格式 |

---

## 三、功能关系图：当前 vs 应有

### 当前状态（混乱的）

```
                    ┌──────────────────────┐
                    │   前端入口（5 个）     │
                    │                      │
                    │  graph-db/qa         │──┐
                    │  codesets/qa         │──┤  同一个 API
                    │  graph-db/query      │  │
                    │  graph-db/analysis   │  │
                    │  codesets/agent      │  │
                    └──────────────────────┘  │
                              │               │
            ┌─────────────────┼───────────────┘
            │                 │
            ▼                 ▼
     ┌─────────────┐  ┌──────────────┐  ┌────────────────┐
     │  Graph QA   │  │  Analysis    │  │  Agent Engine  │
     │  Service    │  │  30+ 端点    │  │  19 工具       │
     │ (LLM+RAG)  │  │ (硬编码查询) │  │ (LLM+Executor) │
     └──────┬──────┘  └──────┬───────┘  └───────┬────────┘
            │                │                   │
            └────────────────┼───────────────────┘
                             │
                             ▼
                    ┌─────────────────┐
                    │  Neo4j Client   │
                    │  (同一套查询)    │
                    └─────────────────┘
```

**问题**：三套系统（QA Service、Analysis 端点、Agent 工具）底层执行的是**完全相同的 Neo4j 查询**，但各自封装一遍，各自有自己的 LLM 调用和结果呈现。

### 理想状态（清晰的）

```
                    ┌──────────────────────┐
                    │   统一的产品界面      │
                    │                      │
                    │  📊 分析仪表盘        │ ← 预定义结构化视图（确定性）
                    │  💬 智能问答          │ ← 自然语言交互（QA + Agent 统一）
                    │  🔍 Cypher 控制台     │ ← 专家模式（手动查询）
                    └──────────────────────┘
                              │
                              ▼
                    ┌──────────────────────┐
                    │   统一的智能层        │
                    │                      │
                    │  路由判断：           │
                    │  简单问题 → QA        │
                    │  复杂问题 → Agent     │
                    │  结构化请求 → Analysis│
                    └──────────────────────┘
                              │
                              ▼
                    ┌──────────────────────┐
                    │   统一的工具层        │
                    │                      │
                    │  图查询工具 (19+)     │
                    │  源码检索工具         │
                    │  语义搜索工具         │
                    │  文件浏览工具         │
                    └──────────────────────┘
                              │
                              ▼
                    ┌──────────────────────┐
                    │  Neo4j + S3 + PG     │
                    └──────────────────────┘
```

---

## 四、核心技术问题深入分析

### 4.1 Planner 提示词问题（Agent 的关键瓶颈）

当前 planner.go 的系统提示词：

```
你是 Code Scalpel 智能分析引擎的规划器。你可以使用以下工具：
list_packages, list_package_contents, get_entity_detail, ...（只有名字列表）

返回严格的 JSON 格式:
{"done": false, "tool_name": "工具名", "tool_args": "{\"project_id\":\"...\"}", "reasoning": "..."}
```

**问题 1：工具无描述**

LLM 收到的只是 `get_field_access` 这样的名字。它需要猜测：
- 这个工具是做什么的？
- 它需要哪些参数？
- 参数的格式是什么？
- 返回数据长什么样？

**应该是**：
```
工具名: get_field_access
描述: 查询某个结构体字段被哪些函数读取或写入
参数: {"project_id": "项目ID", "struct_name": "结构体名", "field_name": "字段名"}
返回: {"reads": [{"function": "...", "file": "..."}], "writes": [...]}
```

**问题 2：tool_args 是嵌套 JSON 字符串**

要求 LLM 生成：
```json
{"tool_args": "{\"project_id\":\"abc\", \"limit\":10}"}
```

而不是更自然的：
```json
{"tool_args": {"project_id": "abc", "limit": 10}}
```

这导致 LLM 频繁生成格式错误的 JSON（漏转义、嵌套对象而非字符串），是可靠性的重大风险。

**问题 3：无思维链引导**

提示词没有引导 LLM 进行结构化推理。应该要求：
1. 先分析用户目标
2. 列出需要收集的信息
3. 选择最相关的工具
4. 解释为什么选这个工具

### 4.2 RAG 检索质量问题（QA 的关键瓶颈）

当前 RAG pipeline 的 `HybridRetriever`：

```
向量检索 (topK=10) + 图邻居扩展 (top 5 的 1-hop) → RRF 融合
```

**问题 1：向量索引依赖外部 Embedding 服务**

- 需要 `EMBEDDING_API_KEY`（OpenAI）
- 需要在 Neo4j 中预先创建向量索引
- 分析完项目后不会自动 embed 所有实体

**结果**：大多数部署中 RAG 路径不可用，降级为纯 Schema 的 Text2SQL，质量大幅下降。

**问题 2：检索粒度问题**

检索单位是**函数/结构体/接口**等图节点，但用户的问题可能是关于：
- 某个业务概念（"订单处理流程"）
- 某个技术模式（"错误处理方式"）
- 跨实体的关系（"这个接口谁实现了？"）

图节点级别的检索无法很好地捕捉这些语义。

**问题 3：无对话记忆**

每次问答都是独立的。用户问 "这个项目的主要模块是什么？" → 得到回答 → 想追问 "第二个模块的入口函数是什么？"——系统不记得"第二个模块"指什么。

### 4.3 Agent 工具层缺陷

Agent 的 19 个工具**全部是图结构查询**，缺少以下关键能力：

| 缺失的工具 | 影响 | 重要性 |
|-----------|------|--------|
| `get_source_code` | Agent 无法查看函数的实际实现。报告只能说"函数 A 调用了函数 B"，但不知道 A 做了什么 | 极高 |
| `semantic_search` | Agent 无法按语义搜索代码。用户问"哪里处理了 HTTP 认证？"Agent 只能搜函数名 | 极高 |
| `execute_cypher` | Agent 无法执行自定义查询。遇到 19 个工具覆盖不了的场景就无能为力 | 高 |
| `get_file_content` | Agent 无法读取文件内容，与文件浏览服务脱节 | 高 |
| `search_by_name` | Agent 无法按名字模糊搜索实体 | 中 |

### 4.4 策略定义的覆盖面问题

以 `security_scan` 为例，当前策略步骤：
```go
Steps: []StrategyStep{
    {ToolName: "get_goroutine_launches", ...},   // 只看 goroutine 启动点
    {ToolName: "detect_write_conflicts", ...},    // 只看字段写冲突
    {ToolName: "detect_circular_deps", ...},      // 循环依赖
}
```

**实际能检测的安全问题**：
- ✅ 存在 goroutine 启动（但不知道是否有数据竞争）
- ✅ 多函数写同一字段（但不知道是否有锁保护）
- ✅ 循环依赖

**不能检测的安全问题**：
- ❌ SQL 注入、XSS 等注入漏洞
- ❌ 未处理的 error（需要 errcheck）
- ❌ 不安全的类型断言
- ❌ Mutex 使用不当 / Channel 死锁
- ❌ 敏感信息硬编码

这意味着 "Security Scan" 这个名字**严重超卖**了实际能力。

---

## 五、Generation 系统与 Agent 的关系

项目中还有一个 `pkg/generation/` 模块，与 Agent 的关系令人困惑：

| 维度 | Agent | Generation |
|------|-------|-----------|
| 目的 | 分析代码，生成报告 | 生成文档/图表类产物 |
| LLM | DeepSeek | DeepSeek（共用） |
| 执行方式 | ReAct 循环 | 模板 + 单次 LLM 调用 |
| 存储 | `agent_sessions` + `agent_steps` | `generation_runs` + `generation_artifacts` |
| Worker | 在 API server 中内联执行 | 独立的 `generation-worker` |
| 前端入口 | `/codesets/:id/agent` | 模板系统 |

**关系问题**：
1. 两者**共用 LLM 提供者**但各自初始化一份
2. Agent 生成 Markdown 报告，Generation 也生成 Markdown 产物——重叠
3. Generation 有版本管理和反馈机制，Agent 没有
4. Agent 有实时流式输出，Generation 没有

**本质**：Generation 是"基于模板的一次性生成"，Agent 是"基于推理的多步生成"。应该让 Agent 成为 Generation 的**执行引擎**，而不是两套并行系统。

---

## 六、迭代建议（分优先级）

### P0：解决功能混乱（1-2 周）

#### 6.1 统一前端入口

**目标**：消除 `/graph-db/` 和 `/codesets/` 两套导航的混乱。

**方案**：
- 保留一套入口（推荐 `/codesets/:id/` 体系）
- 将 Analysis 仪表盘、QA 问答、Cypher 控制台整合为一个产品页面的不同 Tab
- Agent 保留为独立页面（深度分析场景）

#### 6.2 明确三层产品定位

```
┌─────────────────────────────────────────────────────┐
│                    用户需求                          │
├─────────────────────────────────────────────────────┤
│ "我想看包结构"     → 📊 分析仪表盘（确定性，即时）   │
│ "认证逻辑在哪？"   → 💬 智能问答（LLM，秒级）       │
│ "全面安全审计"     → 🤖 Agent 深度分析（多步，分钟级）│
│ "MATCH (n)..."     → 🔍 Cypher 控制台（专家模式）    │
└─────────────────────────────────────────────────────┘
```

### P1：提升 Agent 可靠性（1-2 周）

#### 6.3 丰富工具描述

为 planner 提供完整的工具信息：
```go
type ToolInfo struct {
    Name        string   // "get_call_hotspots"
    Description string   // "查询项目中被调用次数最多的函数，用于识别核心入口点和关键依赖"
    Args        string   // '{"project_id": "必填，项目ID", "limit": "可选，返回数量，默认10"}'
    Example     string   // '{"project_id": "abc-123", "limit": 15}'
    Returns     string   // "返回函数列表，包含名称、包路径、被调用次数"
}
```

#### 6.4 修复 tool_args 传递方式

将 `tool_args` 从 JSON 字符串改为 JSON 对象：
```json
// 当前（易出错）
{"tool_name": "x", "tool_args": "{\"project_id\":\"abc\"}"}

// 改为
{"tool_name": "x", "tool_args": {"project_id": "abc"}}
```

#### 6.5 添加关键工具

- `get_source_code(project_id, file_path, start_line, end_line)` — 通过 S3/MinIO 获取源码
- `search_entities(project_id, keyword, entity_type)` — 按名字搜索图节点
- `execute_cypher(project_id, cypher)` — 让 Agent 能执行自定义查询（只读）

### P2：提升 QA 质量（2-4 周）

#### 6.6 增强 Schema 描述

当前 `GetGraphSchema()` 返回：
```
Node types: Package, Function, Struct, Method, Interface
Relationship types: CALLS, DEFINES, CONTAINS, IMPORTS, IMPLEMENTS
```

应该返回：
```
Node types:
  - Package: {name, path, project_id, file_count, type_count, function_count}
  - Function: {name, qualified_name, file, start_line, end_line, signature, exported}
  ...
Relationship types:
  - CALLS: (Function|Method) → (Function|Method)
  - DEFINES: (Package) → (Function|Struct|Interface)
  ...
示例查询：
  - 查询包列表: MATCH (p:Package {project_id: $pid}) RETURN p.name, p.path
  - 查询函数调用: MATCH (a)-[:CALLS]->(b) WHERE a.project_id = $pid RETURN ...
```

#### 6.7 添加对话上下文

为 QA 接口添加 `conversation_id` 和 `history` 参数：
```json
POST /graph/qa
{
    "question": "第二个模块的入口函数是什么？",
    "conversation_id": "conv-123",
    "history": [
        {"role": "user", "content": "这个项目的主要模块是什么？"},
        {"role": "assistant", "content": "项目有 3 个主要模块：1. gin 核心..."}
    ]
}
```

#### 6.8 Cypher 生成后验证

在执行 LLM 生成的 Cypher 前增加验证层：
1. 语法检查（正则或 parser）
2. 安全检查（禁止 CREATE/DELETE/SET）
3. 复杂度估算（避免笛卡尔积）
4. 结果限制（强制 LIMIT）

### P3：深层改进（1-3 月）

#### 6.9 Embedding 自动化

分析完项目后自动为所有图节点生成 embedding 并创建向量索引，使 RAG 路径默认可用。

#### 6.10 Agent + Generation 统一

让 Generation 系统使用 Agent 作为执行引擎：
- 模板定义目标和约束
- Agent 通过工具收集上下文
- Synthesizer 基于模板生成产物
- 产物存入 Generation 的版本管理系统

#### 6.11 策略重新定义

根据实际工具能力重新定义策略名称和描述，避免超卖：
- "Security Scan" → "并发与依赖安全检查"
- "Performance Audit" → "结构复杂度与调用热点分析"

或者增加工具使其名副其实。

#### 6.12 成本控制

- 追踪每个 session 的 token 使用量
- 设置 per-session budget 上限
- 缓存常见问题的 Planner 决策

---

## 七、技术债务清单

| 编号 | 类别 | 问题 | 文件位置 | 严重度 |
|------|------|------|---------|--------|
| T1 | Agent | Planner 工具列表无描述 | `pkg/agent/planner.go:48` | 高 |
| T2 | Agent | tool_args 嵌套 JSON 字符串 | `pkg/agent/planner.go:30` | 高 |
| T3 | Agent | 缺少 get_source_code 工具 | `pkg/agent/executor.go` | 高 |
| T4 | Agent | 缺少 semantic_search 工具 | `pkg/agent/executor.go` | 高 |
| T5 | Agent | 无错误恢复/重试 | `pkg/agent/engine.go` | 中 |
| T6 | Agent | 综合报告无结构化模板 | `pkg/agent/synthesizer.go` | 中 |
| T7 | Agent | 策略描述超卖实际能力 | `pkg/agent/strategy.go` | 中 |
| T8 | QA | 无对话上下文 | `pkg/api/graph/service.go` | 高 |
| T9 | QA | Schema 描述信息量不足 | `pkg/graph/neo4j/client.go` | 高 |
| T10 | QA | 无 Cypher 生成后验证 | `pkg/api/graph/service.go` | 中 |
| T11 | QA | 无流式输出（实际） | `pkg/api/graph/handler.go` | 中 |
| T12 | QA | 两套 QA 页面重复 | `web/app/src/` | 中 |
| T13 | RAG | Embedding 不自动创建 | `pkg/rag/retriever.go` | 高 |
| T14 | RAG | 检索粒度仅支持实体级 | `pkg/rag/retriever.go` | 中 |
| T15 | 架构 | 5 套查询入口混乱 | 全局 | 高 |
| T16 | 架构 | Agent 和 Generation 两套并行 | `pkg/agent/` + `pkg/generation/` | 中 |

---

## 八、推荐的迭代顺序

```
Week 1-2:  功能入口统一 + Agent 工具描述 + tool_args 格式修复
               ↓
Week 3-4:  添加 get_source_code + search_entities 工具
           QA 对话上下文 + Schema 增强
               ↓
Month 2:   Embedding 自动化 + Cypher 验证层
           Agent 策略重新定义
               ↓
Month 3:   Agent + Generation 统一
           成本控制 + 可观测性
```

每一步的产出都是用户可感知的体验提升，不需要等到全部完成。
