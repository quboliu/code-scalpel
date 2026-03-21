# 方案设计：Text2SQL / QA / Agent 综合治理

## 候选方案对比

### 方案 A：最小修复方案
只完成未提交改动的收尾（补齐 ToolInfo 内容），不做其他增强。

- 优点：改动小，风险低
- 缺点：QA 的 Schema 问题、策略超卖、History 截断等问题不解决

### 方案 B：分层渐进方案（推荐）
分 5 个阶段，每阶段产出可验证的最小闭环：

1. Agent ToolInfo 完善 + Planner 提示词增强
2. Agent Strategy 名称纠正 + History 截断优化
3. QA Schema 增强
4. QA Cypher 验证层
5. 编译验证 + 测试验证

- 优点：每步可验证，风险可控，涵盖所有已识别问题
- 缺点：改动面较广

### 方案 C：大重构方案
统一 QA + Agent 架构，消除五套系统。

- 优点：彻底解决问题
- 缺点：改动过大，需要前后端联动，不适合单次迭代

## 最终方案：方案 B（分层渐进方案）

选择理由：覆盖所有已识别的技术问题，每步可独立验证，不依赖前端改动，风险可控。

---

## 实施计划（分 5 个阶段）

### 阶段 1：Agent ToolInfo 完善 + Planner 提示词增强

**目标**：让 LLM Planner 能准确理解每个工具的用途、参数和返回值。

**变更点**：

#### 1.1 `pkg/agent/executor.go` — ListToolInfos() 实现
为所有 21 个工具填充完整的 ToolInfo：

```go
func (e *Neo4jToolExecutor) ListToolInfos() []ToolInfo {
    return []ToolInfo{
        {
            Name:        "list_packages",
            Description: "列出项目中所有的 Go 包及其函数/类型/方法数量统计",
            Args:        []ToolArg{{Name: "project_id", Required: true, Desc: "项目 ID"}},
            Example:     `{"project_id": "abc-123"}`,
            Returns:     "包列表，每个包含 name, path, function_count, type_count, method_count",
        },
        // ... 每个工具都补充
    }
}
```

#### 1.2 `pkg/agent/planner.go` — 提示词增强
- 将工具列表格式改为包含描述、参数、示例的结构化格式
- 添加 2-3 个 few-shot 示例，展示正确的 JSON 输出格式
- 添加思维链引导（先分析目标 → 列信息需求 → 选工具 → 解释原因）

#### 1.3 `pkg/agent/types.go` — ToolInfo 结构体增强
- 添加 `ToolArg` 子类型用于结构化参数描述

### 阶段 2：Agent Strategy 名称纠正 + History 截断优化

**目标**：策略名称准确反映能力，减少 History 数据丢失。

**变更点**：

#### 2.1 `pkg/agent/strategy.go` — 策略重命名
- `security_scan` → 保留名称但修正描述为"并发安全与依赖结构检查"
- `performance_audit` → 保留名称但修正描述为"结构复杂度与调用热点分析"
- 更新 SynthesisPrompt 中的语义使其与实际能力匹配

#### 2.2 `pkg/agent/engine.go` — History 截断优化
- 将单步输出截断从 2000 字符提升至 4000 字符
- Synthesis 阶段截断从 4000 字符提升至 8000 字符
- 添加智能截断：保留 JSON 结构的头尾，截断中间重复数据

### 阶段 3：QA Schema 增强

**目标**：让 LLM 生成更准确的 Cypher 查询。

**变更点**：

#### 3.1 `pkg/graph/neo4j/client.go` — GetGraphSchema() 增强
- 添加常用属性名列表（name, qualified_name, file, start_line, end_line, signature, package, exported）
- 添加关系的源节点类型和目标节点类型说明
- 添加 2-3 个示例 Cypher 查询

#### 3.2 `pkg/api/graph/service.go` — buildQASystemPrompt() 增强
- 在系统提示词中添加属性说明
- 添加更多示例查询覆盖常见问题类型

### 阶段 4：QA Cypher 验证层

**目标**：在执行 LLM 生成的 Cypher 前进行安全和质量检查。

**变更点**：

#### 4.1 `pkg/api/graph/service.go` — 新增 validateGeneratedCypher()
- 检查是否包含 LIMIT（如果没有，自动追加 `LIMIT 50`）
- 检查是否有笛卡尔积风险（多个不相连的 MATCH 子句）
- 格式化 Neo4j 错误信息为用户友好的提示

### 阶段 5：编译验证 + 测试验证

**目标**：确保所有改动通过编译和测试。

- `go build ./...`
- `go vet ./...`
- `go test ./pkg/agent/...`

---

## 接口/数据结构变更

### 新增类型
```go
// pkg/agent/types.go
type ToolArg struct {
    Name     string `json:"name"`
    Required bool   `json:"required"`
    Desc     string `json:"desc"`
}
```

### 修改类型
```go
// pkg/agent/types.go — ToolInfo 增强
type ToolInfo struct {
    Name        string    `json:"name"`
    Description string    `json:"description"`
    Args        []ToolArg `json:"args"`
    Example     string    `json:"example"`
    Returns     string    `json:"returns"`
}
```

### 接口变更
- `ToolExecutor.ListToolInfos()` 返回值从空 ToolInfo 改为填充完整的 ToolInfo（接口签名不变）

## 兼容性影响

- **API 兼容**：无接口签名变更，完全向后兼容
- **tool_args 兼容**：planner.go 已有旧格式兼容代码
- **Strategy 兼容**：仅修改描述文本，不改变策略 ID（前端使用 ID 引用）

## 回滚方案

- 所有改动在同一个 feature 分支，可通过 `git revert` 整体回滚
- 各阶段改动相对独立，可按阶段部分回滚

## 验证方案

1. `go build ./...` — 编译通过
2. `go vet ./...` — 静态分析通过
3. `go test ./pkg/agent/...` — Agent 单元测试通过
4. 人工检查 ToolInfo 内容完整性
5. 人工检查 Planner 提示词质量
