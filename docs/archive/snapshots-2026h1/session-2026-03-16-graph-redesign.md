# 会话记录：图 Schema 全面重设计与实施

> 日期：2026-03-16
> 范围：Go 静态解析增强 + 图 Schema 重设计 + 版本化 + 分析查询 + REST API + MCP Server

---

## 一、完成的工作

### 设计文档（2 份）

| 文档 | 路径 | 内容 |
|------|------|------|
| 图 Schema 设计 | `docs/insights/go-graph-schema-design.md` | 完整节点/边清单、Schema 设计、时间属性版本化、增量更新、功能能力设计、应用场景 |
| MCP/Agent 设计 | `docs/insights/graph-agent-mcp-design.md` | 21 个 MCP Tool 定义、Agent 架构、Service 层映射、实施路线 |

### 代码实施（10 个 commit，24 个文件，+4,386 行）

| 阶段 | Commit | 改动 |
|------|--------|------|
| P1 | `c9d2276` | Proto 新增 4 NodeType（Module/NamedType/Result/TypeParam）+ 16 EdgeType；collector 新增 Variable/Constant/Import 提取；IR converter 新增 File 节点、IMPORTS 边、跨包 EMBEDS 修复；implements.go 新增 IMPLEMENTS 边（types.Implements）；concurrency.go 新增 LAUNCHES/DEFERS 边（ssa.Go/ssa.Defer）；writer 映射所有新类型；neo4j 索引更新 |
| P2 | `24c94a8` | collector 增强函数签名参数/返回值提取；typerels.go 新增 Parameter/Result 节点、ACCEPTS/RETURNS/DECLARES 边、类型引用穿透（stripTypeWrappers） |
| P3 | `eaab3b3` | writer 从 clear+create 改为增量 MERGE（三阶段：upsert 节点→重建边→删除检测）；snapshot.go 新增 Snapshot 元数据、content_hash（SHA256 语义指纹）、时间属性（valid_from/valid_to/last_updated/:Deleted label）；worker 集成增量写入+自动创建快照 |
| P4 | `eea63dc` | dataflow.go 增加 MapUpdate/Lookup 处理；ssaedges.go 新增 CAPTURES/SENDS_TO/RECEIVES_FROM/TYPE_ASSERTS/SELECTS 边 |
| P5 | `0f01a81` | collector 新增 NamedType/TypeAlias 提取；IR converter 生成对应节点和 ALIASES 边；migration.go Schema 迁移框架（AutoMigrate）；server main.go 集成 |
| 查询层 | `10c5a04` | analysis.go 20+ Cypher 查询方法：ListPackages、GetCallers/Callees/CallPath、AnalyzeImpact、GetImplementations、GetFieldAccess、DetectWriteConflicts、DetectDeadCode、GetCouplingReport、GetGoroutineLaunches 等 |
| REST API | `05f5455` | analysis_handler.go 21 个端点注册在 `/api/v1/projects/:id/graph/analysis/*` |
| MCP | `0867d05` | pkg/mcp/server.go + cmd/mcp/main.go，基于 modelcontextprotocol/go-sdk，stdio 传输，21 个 Tool |
| 验证 | `40da736` | integration_test.go 自分析测试：70,507 节点 + 1,166,482 边，13 种节点 + 17 种边类型全覆盖，5.4 秒 |

### 新增文件清单

```
cmd/mcp/main.go                          — MCP Server 入口
pkg/mcp/server.go                        — MCP Tool 注册（21 个工具）
pkg/analyzer/golang/implements.go        — IMPLEMENTS 边提取
pkg/analyzer/golang/concurrency.go       — LAUNCHES/DEFERS 边提取
pkg/analyzer/golang/typerels.go          — Parameter/Result 节点、ACCEPTS/RETURNS/DECLARES 边
pkg/analyzer/golang/ssaedges.go          — CAPTURES/SENDS_TO/RECEIVES_FROM/TYPE_ASSERTS/SELECTS 边
pkg/analyzer/golang/integration_test.go  — 集成测试
pkg/graph/neo4j/analysis.go             — 20+ 分析查询方法
pkg/graph/neo4j/snapshot.go             — Snapshot 模型 + content_hash + Diff 查询
pkg/graph/neo4j/migration.go            — Schema 迁移框架
pkg/api/graph/analysis_handler.go       — 21 个 REST API 端点
.mcp.json.example                       — Claude Code MCP 配置示例
```

### 修改文件清单

```
proto/ir/v1/analysis.proto + .pb.go     — 新增 4 NodeType + 16 EdgeType
pkg/analyzer/golang/analyzer.go         — pipeline 集成新提取阶段
pkg/analyzer/golang/collector.go        — Variable/Constant/Import/NamedType/TypeAlias/Params/Results 提取
pkg/analyzer/golang/ir_converter.go     — File/Variable/Constant/NamedType/TypeAlias 节点 + IMPORTS/ALIASES 边
pkg/analyzer/golang/dataflow.go         — MapUpdate/Lookup 数据流
pkg/graph/neo4j/writer.go              — 增量 MERGE 写入 + nodeTypeToLabel/edgeTypeToRelType 映射扩展
pkg/graph/neo4j/client.go              — 新索引
pkg/api/graph/handler.go               — 路由注册
pkg/worker/worker.go                    — 切换到增量写入 + 快照创建
cmd/server/main.go                      — AutoMigrate 替换 EnsureIndexes
go.mod / go.sum                         — 新增 modelcontextprotocol/go-sdk 依赖
```

---

## 二、当前 Schema 概要

### 节点类型（18 种，实际产出 13 种）

Package, File, Struct, Interface, NamedType, TypeAlias, Function, Method, Field, Variable, Constant, Parameter, Result, BasicBlock, Module, TypeParam, Class, Enum

### 边类型（32 种，实际产出 17 种）

CONTAINS, DEFINES, CALLS, IMPORTS, IMPLEMENTS, EMBEDS, READS, WRITES, DECLARES, ACCEPTS, RETURNS, CFG_NEXT, CFG_TRUE, CFG_FALSE, LAUNCHES, DEFERS, TYPE_ASSERTS + 尚未产出：ALIASES, FIELD_OF_TYPE, CONSTRAINS, TYPE_PARAM_OF, SENDS_TO, RECEIVES_FROM, CAPTURES, PROMOTES, UNDERLYING, CONVERTS_TO, SELECTS, PANICS_WITH, EXTENDS, REFERENCES, INSTANTIATES

### 版本化方案

时间属性版本化：每个 Entity 节点带 `valid_from`/`valid_to`/`last_updated`，删除通过 `:Deleted` label 标记。Snapshot 元数据节点记录每次分析的版本信息。

---

## 三、未完成的工作

### 前端集成（第三步，跳过了）
- 分析面板（调用链、依赖图、影响分析、质量报告）
- 快照管理 UI（版本列表、变更对比）
- 新节点/边类型的样式定义

### 验证缺口
- 当前集成测试只验证了解析器产出，**未验证**：
  - Neo4j 入库正确性（需要运行中的 Neo4j）
  - 增量更新逻辑（第二次分析时 MERGE/删除检测是否正确）
  - REST API 端点返回值
  - MCP Server 与 Claude Code 的实际集成
- 建议用 `example/go-master.zip` 做完整的端到端测试

### 边类型产出缺口
以下边类型已定义但尚未产出（需要更复杂的 SSA 分析或特定代码模式触发）：
- CAPTURES：需要闭包代码 + 对应的包级变量才能匹配
- SENDS_TO/RECEIVES_FROM/SELECTS：需要全局 channel 变量
- PROMOTES：需要嵌入字段方法提升检测（尚未实现提取逻辑）
- ALIASES：需要项目中存在 type alias 且目标类型也在图中
- FIELD_OF_TYPE：需要字段类型解析到已有节点
- CONSTRAINS/TYPE_PARAM_OF：需要泛型代码
- UNDERLYING/CONVERTS_TO/PANICS_WITH/INSTANTIATES：需要对应 SSA 指令模式

### 后续可优化
- end_line 提取（需要从 AST 获取 TypeSpec/FuncDecl 的 End() 位置）
- doc 注释提取（需要从 AST 的 Doc.Text() 获取）
- Properties 类型转换（在 writer 层将 string 类型的数值属性转为 Neo4j 原生 int/bool）

---

## 四、关键决策记录

1. **版本化选择了时间属性方案**而非快照复制，理由：空间效率（O(N+变更量) vs O(N×版本数)）、Neo4j 官方推荐
2. **边采用删除+重建**而非 MERGE，理由：边的复合键（src+tgt+type）MERGE 性能差，全删重建更可靠
3. **content_hash 排除位置信息**，理由：代码移动不算语义变更
4. **MCP 使用官方 go-sdk**（modelcontextprotocol/go-sdk v1.4.1），stdio 传输
5. **集成测试用项目自身**做自分析验证，理由：无需外部测试数据，覆盖所有节点/边类型

---

## 五、用户偏好记录

- 需要安装系统工具时必须等用户确认（见 memory/feedback_tool_install.md）
- 所有功能必须前端可配置可展示（见 memory/feedback_frontend_visibility.md）
- 遵循 CLAUDE.md 工作流：分析→设计→实施→验证→闭环
- 文档用中文
