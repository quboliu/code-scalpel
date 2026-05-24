# 方案设计：Agent 框架演进 Phase 2

## 1. ContextManager 组件

### 设计思路
新建 `context_manager.go`，将 Planner 和 Synthesizer 的上下文构建逻辑统一管理。

核心能力：
- 对步骤历史做分层压缩（最近 3 步完整，之前做摘要）
- 管理 Token Budget 生命周期
- 按需构建工具描述

### 分层 Compaction 策略
```
最近 3 步：保留完整输出
第 4-N 步：仅保留 ToolName + Status + 关键信息摘要（每步 ≤200 字符）
失败步骤：始终保留完整错误信息
```

此策略不依赖 LLM 调用（纯规则摘要），避免 Compaction 本身消耗额外 token。
后续 Phase 可升级为 LLM 语义摘要。

## 2. Token Budget

### 设计思路
在 AgentConfig 中增加 `TokenBudget` 配置，Engine 每轮检查累积 token 用量。

### 阈值与动作
- < 70%：正常执行
- 70%-90%：触发 Compaction（压缩历史），告知 Planner 剩余预算有限
- ≥ 90%：跳过 Planner，直接 Synthesize

### 累积方式
利用现有的 step-level PromptTokens/CompletionTokens 字段，在 Engine 中维护 running total。

## 3. Progressive Tool Discovery

### 设计思路
当注册工具总数 > 15 时：
- 仅将 5 个高频工具描述注入 Planner prompt
- 注册 `search_tools` 元工具供 Planner 按需发现更多工具

### 高频工具（始终加载）
1. `list_packages` — 包结构总览
2. `search_entities` — 搜索代码实体
3. `get_entity_detail` — 获取实体详情
4. `get_callers` — 调用关系
5. `execute_cypher` — 自定义查询

### search_tools 元工具
- 参数：`query`（搜索关键词）
- 返回：匹配工具的 name + description
- 由 ContextManager 提供，不经过 Neo4j

## 回滚方案

所有变更向后兼容。如需回滚 `git revert` 即可。
ContextManager 通过配置开关 `AGENT_TOKEN_BUDGET` 控制，设为 0 禁用 Budget 检查。

## 验证方案

1. `go build ./...` 编译通过
2. `go vet ./...` 无警告
3. `go test ./pkg/agent/...` 所有测试通过
4. 验证工具数 > 15 时 Planner prompt 仅包含高频工具 + search_tools
