# 图知识库 Agent 与 MCP 设计文档

---

## 1. 目标

将代码知识图谱的查询与分析能力封装为标准化的工具接口，使 AI Agent 能够：

1. 通过 **MCP（Model Context Protocol）** 将图分析能力暴露给外部 LLM/Agent
2. 将图知识库本身发展为一个**独立的 Code Intelligence Agent**
3. 支持多种消费方式：MCP Server、REST API、Agent SDK、CLI

---

## 2. 架构概览

```
┌─────────────────────────────────────────────────────────────────┐
│                     外部消费者                                    │
│  Claude Code | Cursor | VS Code Copilot | 自定义 Agent           │
│              ↕ MCP Protocol (stdio/SSE)                         │
├─────────────────────────────────────────────────────────────────┤
│                  MCP Server 层                                   │
│  Tool 注册 | 参数校验 | 结果格式化 | 会话管理                     │
├─────────────────────────────────────────────────────────────────┤
│                  Tool 实现层                                     │
│  graph_query | impact_analysis | call_chain | data_flow         │
│  dependency_analysis | code_navigate | version_diff             │
│  semantic_search | code_qa | ...                                │
├─────────────────────────────────────────────────────────────────┤
│                  核心服务层（已有）                                │
│  Neo4j Client | RAG Pipeline | Graph Service | File Service      │
├─────────────────────────────────────────────────────────────────┤
│                  存储层（已有）                                    │
│  Neo4j | PostgreSQL | MinIO | Embedding Index                   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. MCP Tool 定义

### 3.1 设计原则

1. **原子性**：每个 Tool 做一件事，LLM 通过组合多个 Tool 完成复杂任务
2. **自描述**：Tool 的 name + description 足够让 LLM 判断何时使用
3. **结构化输出**：返回结构化 JSON，便于 LLM 解析和推理
4. **幂等安全**：所有 Tool 只读，不修改图数据
5. **project_id 隔离**：所有查询都在项目范围内

### 3.2 Tool 清单

#### A. 代码导航类

```yaml
- name: list_packages
  description: 列出项目中的所有包及其基本信息（路径、文件数、类型数）
  input:
    project_id: string (required)
    filter: string (optional, 按包路径模糊过滤)
  output: [{path, name, file_count, type_count, function_count}]

- name: list_package_contents
  description: 列出某个包内的所有顶级声明（类型、函数、变量、常量）
  input:
    project_id: string (required)
    package_path: string (required)
    kind: string (optional, 过滤类型：struct/interface/function/variable/constant)
  output: [{id, name, kind, exported, file, start_line, signature}]

- name: get_entity_detail
  description: 获取某个代码实体的详细信息（属性、方法、字段、实现的接口等）
  input:
    project_id: string (required)
    entity_id: string (required, 如 "struct:github.com/foo/bar.MyStruct")
  output: {id, name, kind, file, start_line, end_line, signature, doc, methods, fields, implements, embeds, ...}

- name: get_file_declarations
  description: 获取某个文件中的所有声明
  input:
    project_id: string (required)
    file_path: string (required)
  output: [{name, kind, exported, start_line, end_line, signature}]

- name: get_source_code
  description: 获取某个代码实体的源代码片段
  input:
    project_id: string (required)
    file_path: string (required)
    start_line: int (optional)
    end_line: int (optional)
  output: {file_path, content, start_line, end_line}
```

#### B. 依赖分析类

```yaml
- name: get_imports
  description: 获取某个包的直接依赖和被依赖关系
  input:
    project_id: string (required)
    package_path: string (required)
    direction: string (optional, "outgoing"=我依赖谁 / "incoming"=谁依赖我 / "both", 默认 both)
  output: {imports: [{path, alias}], imported_by: [{path}]}

- name: get_transitive_deps
  description: 获取某个包的所有传递依赖（可指定深度）
  input:
    project_id: string (required)
    package_path: string (required)
    max_depth: int (optional, 默认 10)
  output: [{path, depth, is_stdlib}]

- name: detect_circular_deps
  description: 检测项目中的循环依赖
  input:
    project_id: string (required)
  output: [{cycle: [pkg_path, pkg_path, ...]}]
```

#### C. 调用链分析类

```yaml
- name: get_callers
  description: 获取某个函数/方法的所有调用方（上游）
  input:
    project_id: string (required)
    function_id: string (required)
    max_depth: int (optional, 默认 3)
  output: [{caller_id, caller_name, file, start_line, depth}]

- name: get_callees
  description: 获取某个函数/方法调用的所有函数（下游）
  input:
    project_id: string (required)
    function_id: string (required)
    max_depth: int (optional, 默认 3)
  output: [{callee_id, callee_name, file, start_line, depth}]

- name: get_call_path
  description: 查找两个函数之间的最短调用路径
  input:
    project_id: string (required)
    from_function_id: string (required)
    to_function_id: string (required)
    max_depth: int (optional, 默认 15)
  output: {found: bool, path: [{id, name, file}], depth: int}

- name: get_call_hotspots
  description: 获取被调用最多的函数排行
  input:
    project_id: string (required)
    limit: int (optional, 默认 20)
  output: [{function_id, name, caller_count, file, start_line}]
```

#### D. 影响分析类

```yaml
- name: analyze_impact
  description: 分析修改某个代码实体后的影响范围（调用方、实现者、读写方等）
  input:
    project_id: string (required)
    entity_id: string (required)
    max_depth: int (optional, 默认 3)
  output:
    direct_callers: [{id, name, file}]
    transitive_callers: [{id, name, file, depth}]
    implementors: [{id, name, file}]  # 如果是接口
    readers: [{id, name, file}]       # 如果是字段/变量
    writers: [{id, name, file}]       # 如果是字段/变量
    affected_packages: [string]
    risk_score: float                 # 综合影响评分
```

#### E. 数据流分析类

```yaml
- name: get_field_access
  description: 获取某个结构体字段的所有读写操作
  input:
    project_id: string (required)
    field_id: string (required)
  output:
    readers: [{function_id, function_name, file, start_line}]
    writers: [{function_id, function_name, file, start_line}]

- name: detect_write_conflicts
  description: 检测同一字段/变量被多个函数写入的情况（潜在并发问题）
  input:
    project_id: string (required)
    scope: string (optional, "all" / 指定包路径, 默认 all)
  output: [{field_id, field_name, writers: [{function_name, file}]}]
```

#### F. 接口与类型分析类

```yaml
- name: get_implementations
  description: 获取某个接口的所有实现类型
  input:
    project_id: string (required)
    interface_id: string (required)
  output: [{type_id, type_name, kind, via_pointer, file, start_line}]

- name: get_interfaces_of
  description: 获取某个类型实现了哪些接口
  input:
    project_id: string (required)
    type_id: string (required)
  output: [{interface_id, interface_name, method_count, file}]
```

#### G. 质量分析类

```yaml
- name: get_complexity_report
  description: 获取函数圈复杂度排行
  input:
    project_id: string (required)
    min_complexity: int (optional, 默认 5)
    limit: int (optional, 默认 50)
  output: [{function_id, name, complexity, file, start_line}]

- name: detect_dead_code
  description: 检测无调用者的导出函数（潜在死代码）
  input:
    project_id: string (required)
    exclude_patterns: [string] (optional, 排除模式如 "test", "main")
  output: [{function_id, name, file, start_line}]

- name: get_coupling_report
  description: 获取包级耦合度分析报告
  input:
    project_id: string (required)
  output: [{package_path, afferent_coupling, efferent_coupling, instability}]
```

#### H. 并发分析类

```yaml
- name: get_goroutine_launches
  description: 获取所有 goroutine 启动点和目标函数
  input:
    project_id: string (required)
  output: [{launcher_id, launcher_name, target_id, target_name, file, start_line}]

- name: get_channel_usage
  description: 获取 channel 的生产者/消费者配对
  input:
    project_id: string (required)
  output: [{channel_var, producers: [function_name], consumers: [function_name]}]
```

#### I. 版本对比类

```yaml
- name: diff_snapshots
  description: 对比两个版本快照之间的变更
  input:
    project_id: string (required)
    old_snapshot_id: string (optional, 默认上一个快照)
    new_snapshot_id: string (optional, 默认最新快照)
    entity_type: string (optional, 过滤类型)
  output:
    added: [{id, name, kind, file}]
    removed: [{id, name, kind, file}]
    modified: [{id, name, kind, file, change_summary}]
    stats: {added_count, removed_count, modified_count}

- name: detect_breaking_changes
  description: 检测导出 API 的不兼容变更
  input:
    project_id: string (required)
    old_snapshot_id: string (optional)
    new_snapshot_id: string (optional)
  output: [{entity_id, name, change_type, old_signature, new_signature}]
```

#### J. 语义搜索类

```yaml
- name: semantic_search
  description: 用自然语言搜索代码实体
  input:
    project_id: string (required)
    query: string (required, 自然语言描述)
    top_k: int (optional, 默认 10)
    entity_types: [string] (optional, 过滤实体类型)
  output: [{entity_id, name, kind, file, start_line, score, signature}]

- name: code_qa
  description: 基于代码知识图谱回答问题（GraphRAG）
  input:
    project_id: string (required)
    question: string (required)
  output: {answer: string, sources: [{entity_id, name, file, score}], cypher: string}
```

#### K. 执行自定义查询

```yaml
- name: execute_cypher
  description: 执行自定义的只读 Cypher 查询（高级用户/Agent 组合使用）
  input:
    project_id: string (required)
    cypher: string (required, 只读 Cypher 查询)
    params: object (optional, 查询参数)
  output: {columns: [string], rows: [[any]]}
```

### 3.3 Tool 分组与 Agent 推荐使用模式

```
代码理解任务:
  1. list_packages → 了解项目结构
  2. list_package_contents → 深入某个包
  3. get_entity_detail → 查看具体实体
  4. get_callers / get_callees → 理解调用关系
  5. get_source_code → 阅读源码

Bug 排查任务:
  1. semantic_search → 定位相关代码
  2. get_field_access → 追踪数据流
  3. get_call_path → 找到调用链
  4. detect_write_conflicts → 检查并发问题
  5. get_source_code → 确认代码

重构评估任务:
  1. analyze_impact → 评估影响范围
  2. get_implementations → 检查接口实现
  3. get_imports → 理解依赖
  4. get_coupling_report → 评估耦合度
  5. diff_snapshots → 确认变更范围

架构审查任务:
  1. detect_circular_deps → 循环依赖
  2. get_coupling_report → 耦合度
  3. get_complexity_report → 复杂度
  4. detect_dead_code → 死代码
  5. get_call_hotspots → 热点
```

---

## 4. MCP Server 实现设计

### 4.1 技术选型

使用 Go 实现 MCP Server，通过 **stdio 传输**与 LLM 通信：

```go
// cmd/mcp/main.go
package main

import (
    "github.com/quboliu/code-scalpel/backend/pkg/mcp"
)

func main() {
    server := mcp.NewServer(mcp.ServerConfig{
        Name:    "code-scalpel",
        Version: "1.0.0",
    })

    // 注册所有工具
    server.RegisterTools(
        mcp.NewListPackagesTool(graphService),
        mcp.NewGetCallersTool(graphService),
        mcp.NewAnalyzeImpactTool(graphService),
        // ...
    )

    // stdio 传输
    server.ServeStdio()
}
```

### 4.2 Tool 接口设计

```go
// pkg/mcp/tool.go

// Tool 定义标准工具接口
type Tool struct {
    Name        string          `json:"name"`
    Description string          `json:"description"`
    InputSchema json.RawMessage `json:"inputSchema"` // JSON Schema
    Handler     ToolHandler
}

type ToolHandler func(ctx context.Context, params json.RawMessage) (ToolResult, error)

type ToolResult struct {
    Content []ContentBlock `json:"content"`
    IsError bool           `json:"isError,omitempty"`
}

type ContentBlock struct {
    Type string `json:"type"` // "text" or "resource"
    Text string `json:"text,omitempty"`
}
```

### 4.3 Tool 实现示例

```go
// pkg/mcp/tools/call_chain.go

func NewGetCallersTool(svc *graph.Service) *Tool {
    return &Tool{
        Name:        "get_callers",
        Description: "获取某个函数/方法的所有调用方（上游），支持多层展开",
        InputSchema: mustMarshal(map[string]any{
            "type": "object",
            "properties": map[string]any{
                "project_id":  map[string]any{"type": "string", "description": "项目 ID"},
                "function_id": map[string]any{"type": "string", "description": "函数 ID，如 func:pkg.FuncName"},
                "max_depth":   map[string]any{"type": "integer", "default": 3, "description": "最大展开深度"},
            },
            "required": []string{"project_id", "function_id"},
        }),
        Handler: func(ctx context.Context, params json.RawMessage) (ToolResult, error) {
            var input struct {
                ProjectID  string `json:"project_id"`
                FunctionID string `json:"function_id"`
                MaxDepth   int    `json:"max_depth"`
            }
            if err := json.Unmarshal(params, &input); err != nil {
                return ToolResult{IsError: true}, err
            }
            if input.MaxDepth == 0 {
                input.MaxDepth = 3
            }

            callers, err := svc.GetCallers(ctx, input.ProjectID, input.FunctionID, input.MaxDepth)
            if err != nil {
                return ToolResult{IsError: true}, err
            }

            result, _ := json.MarshalIndent(callers, "", "  ")
            return ToolResult{
                Content: []ContentBlock{{Type: "text", Text: string(result)}},
            }, nil
        },
    }
}
```

### 4.4 Claude Code 集成配置

用户在项目中配置 `.mcp.json`：

```json
{
  "mcpServers": {
    "code-scalpel": {
      "command": "code-scalpel-mcp",
      "args": ["--neo4j-uri", "bolt://localhost:7687", "--project-id", "auto"],
      "env": {
        "NEO4J_USERNAME": "neo4j",
        "NEO4J_PASSWORD": "password"
      }
    }
  }
}
```

---

## 5. Code Intelligence Agent 设计

### 5.1 Agent 定位

将图知识库发展为一个**自主推理的代码智能 Agent**，不仅被动响应工具调用，还能：

- 主动规划分析步骤
- 组合多个工具完成复杂分析
- 生成结构化报告
- 提供可解释的分析过程

### 5.2 Agent 能力模型

```
┌─────────────────────────────────────────────┐
│              Agent 推理层                     │
│  任务规划 | 工具选择 | 结果综合 | 报告生成    │
├─────────────────────────────────────────────┤
│              分析策略层                       │
│  代码理解策略 | Bug分析策略 | 重构策略       │
│  架构审查策略 | 安全审计策略                  │
├─────────────────────────────────────────────┤
│              工具层（3.2 中定义的所有 Tool）   │
│  导航 | 依赖 | 调用链 | 影响 | 数据流 | ... │
├─────────────────────────────────────────────┤
│              知识层                           │
│  Neo4j 图数据 | 向量索引 | 源码 | 文档       │
└─────────────────────────────────────────────┘
```

### 5.3 Agent 预定义分析任务

```go
// pkg/agent/tasks.go

// 预定义的分析任务，Agent 可以一键执行
type AnalysisTask struct {
    Name        string
    Description string
    Steps       []TaskStep
}

var PredefinedTasks = []AnalysisTask{
    {
        Name:        "architecture_review",
        Description: "全面的架构审查报告",
        Steps: []TaskStep{
            {Tool: "detect_circular_deps", Purpose: "检查循环依赖"},
            {Tool: "get_coupling_report", Purpose: "分析包耦合度"},
            {Tool: "get_complexity_report", Purpose: "识别高复杂度函数"},
            {Tool: "detect_dead_code", Purpose: "发现死代码"},
            {Tool: "get_call_hotspots", Purpose: "识别调用热点"},
        },
    },
    {
        Name:        "change_impact",
        Description: "代码变更影响分析",
        Steps: []TaskStep{
            {Tool: "analyze_impact", Purpose: "评估直接和传递影响"},
            {Tool: "get_implementations", Purpose: "检查接口实现影响"},
            {Tool: "get_field_access", Purpose: "检查数据流影响"},
        },
    },
    {
        Name:        "onboarding_guide",
        Description: "新人代码导读",
        Steps: []TaskStep{
            {Tool: "list_packages", Purpose: "了解项目结构"},
            {Tool: "get_imports", Purpose: "理解依赖关系"},
            {Tool: "get_call_hotspots", Purpose: "找到核心函数"},
            {Tool: "get_implementations", Purpose: "理解抽象设计"},
        },
    },
}
```

### 5.4 Agent 作为 REST API 端点

```
POST /api/v1/projects/:id/agent/analyze
{
    "task": "architecture_review",
    "options": { "focus_packages": ["pkg/api/", "pkg/graph/"] }
}

POST /api/v1/projects/:id/agent/ask
{
    "question": "如果我修改了 neo4j.Client 的 GetProjectGraph 方法，会影响哪些地方？",
    "mode": "detailed"  // brief / detailed / report
}
```

---

## 6. Service 层适配设计

### 6.1 现有 Service 层与 MCP Tool 的映射

当前已有的 Service 方法可以直接复用：

| MCP Tool | 现有 Service 方法 | 需要新增 |
|----------|-------------------|----------|
| `list_packages` | ❌ 无 | ✅ 新增 Neo4j 查询 |
| `list_package_contents` | ❌ 无 | ✅ 新增 Neo4j 查询 |
| `get_entity_detail` | `GetEntityRelations` 部分 | ✅ 需增强 |
| `get_file_declarations` | ❌ 无 | ✅ 新增（依赖 File 节点和 DECLARES 边） |
| `get_source_code` | `FileService.GetFileContent` | ○ 已有 |
| `get_imports` | ❌ 无 | ✅ 新增（依赖 IMPORTS 边） |
| `get_transitive_deps` | ❌ 无 | ✅ 新增 |
| `detect_circular_deps` | `cyclicPackagesQuery` 部分 | ○ 已有，需封装 |
| `get_callers` | ❌ 无 | ✅ 新增 |
| `get_callees` | ❌ 无 | ✅ 新增 |
| `get_call_path` | ❌ 无 | ✅ 新增 |
| `get_call_hotspots` | `hotFunctionsQuery` 部分 | ○ 已有，需封装 |
| `analyze_impact` | ❌ 无 | ✅ 新增（组合多个查询） |
| `get_field_access` | ❌ 无 | ✅ 新增（依赖 READS/WRITES 边） |
| `detect_write_conflicts` | ❌ 无 | ✅ 新增 |
| `get_implementations` | ❌ 无 | ✅ 新增（依赖 IMPLEMENTS 边） |
| `get_interfaces_of` | ❌ 无 | ✅ 新增 |
| `get_complexity_report` | `functionMetricsQuery` 部分 | ○ 已有，需封装 |
| `detect_dead_code` | ❌ 无 | ✅ 新增 |
| `get_coupling_report` | ❌ 无 | ✅ 新增（依赖 IMPORTS 边） |
| `get_goroutine_launches` | ❌ 无 | ✅ 新增（依赖 LAUNCHES 边） |
| `get_channel_usage` | ❌ 无 | ✅ 新增（依赖 SENDS_TO/RECEIVES_FROM 边） |
| `diff_snapshots` | ❌ 无 | ✅ 新增（依赖时间属性版本化） |
| `detect_breaking_changes` | ❌ 无 | ✅ 新增 |
| `semantic_search` | `VectorSearch` | ○ 已有 |
| `code_qa` | RAG Pipeline | ○ 已有 |
| `execute_cypher` | `ExecuteQuery` | ○ 已有 |

### 6.2 新增 Service 方法设计

所有 MCP Tool 底层调用的 Service 方法统一放在 `pkg/graph/neo4j/` 中：

```go
// pkg/graph/neo4j/analysis.go — 新增文件，专门放分析查询

// 调用链分析
func (c *Client) GetCallers(ctx context.Context, projectID, functionID string, maxDepth int) ([]CallerInfo, error)
func (c *Client) GetCallees(ctx context.Context, projectID, functionID string, maxDepth int) ([]CalleeInfo, error)
func (c *Client) GetCallPath(ctx context.Context, projectID, fromID, toID string, maxDepth int) (*CallPath, error)

// 依赖分析
func (c *Client) GetPackageImports(ctx context.Context, projectID, pkgPath, direction string) (*ImportInfo, error)
func (c *Client) GetTransitiveDeps(ctx context.Context, projectID, pkgPath string, maxDepth int) ([]DepInfo, error)
func (c *Client) DetectCircularDeps(ctx context.Context, projectID string) ([][]string, error)

// 影响分析
func (c *Client) AnalyzeImpact(ctx context.Context, projectID, entityID string, maxDepth int) (*ImpactReport, error)

// 数据流
func (c *Client) GetFieldAccess(ctx context.Context, projectID, fieldID string) (*FieldAccessInfo, error)
func (c *Client) DetectWriteConflicts(ctx context.Context, projectID, scope string) ([]WriteConflict, error)

// 类型分析
func (c *Client) GetImplementations(ctx context.Context, projectID, interfaceID string) ([]ImplementorInfo, error)
func (c *Client) GetInterfacesOf(ctx context.Context, projectID, typeID string) ([]InterfaceInfo, error)

// 质量分析
func (c *Client) DetectDeadCode(ctx context.Context, projectID string, excludePatterns []string) ([]DeadCodeInfo, error)
func (c *Client) GetCouplingReport(ctx context.Context, projectID string) ([]CouplingInfo, error)

// 导航
func (c *Client) ListPackages(ctx context.Context, projectID, filter string) ([]PackageSummary, error)
func (c *Client) ListPackageContents(ctx context.Context, projectID, pkgPath, kind string) ([]EntitySummary, error)
func (c *Client) GetEntityDetail(ctx context.Context, projectID, entityID string) (*EntityDetail, error)
```

---

## 7. 实施路线

### 阶段一：基础图能力完善（前置条件）

完成 `go-graph-schema-design.md` 中阶段一和阶段二的解析增强：
- IMPORTS、IMPLEMENTS、File 节点、Variable/Constant
- ACCEPTS/RETURNS、DECLARES、PROMOTES、Parameter/Result

这些是 MCP Tool 能正常工作的**前置条件**。

### 阶段二：Service 层查询实现

实现 6.2 中的所有 Neo4j 查询方法，并通过现有 REST API 暴露：
- 新增 `/api/v1/projects/:id/graph/analysis/*` 路由组
- 复用 REST API 进行功能验证和前端集成

### 阶段三：MCP Server 实现

- 实现 MCP Server（stdio 传输）
- 注册所有 Tool
- 编写 `.mcp.json` 配置
- 与 Claude Code 集成测试

### 阶段四：Agent 层

- 实现预定义分析任务
- 实现 Agent REST API 端点
- 集成 LLM 推理（利用现有 RAG Pipeline）

---

## 8. 前端配合

MCP/Agent 的分析结果同样需要在前端展示：

| 分析能力 | 前端展示方式 |
|----------|------------|
| 调用链 | 调用树/图可视化 |
| 影响分析 | 影响范围高亮 + 影响实体列表 |
| 依赖分析 | 包级依赖图 |
| 数据流 | 读写关系表格 + 数据流图 |
| 版本对比 | Diff 视图（新增/删除/修改列表） |
| 质量报告 | 仪表板（复杂度、耦合度、死代码） |
| 循环依赖 | 高亮环路的依赖图 |

这些可以作为前端新增页面或现有 Insights 页面的增强功能。
