# 02 现状分析

## 文档信息

- Task ID: 202607060059-ircontract-invariant-tests
- 需求标题: 给 `pkg/ircontract` 的 `CheckIRInvariants` 补测试
- 日期: 2026-07-06
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/ircontract/invariants.go`
- 关键函数: `CheckIRInvariants`、`DuplicateNodeIDs`、`FormatViolations`
- 约束复用: `ValidateNodeType`、`ValidateEdgeWithEndpoints`、`ValidateBatchOutDegree`
- Proto 类型: `proto/ir/v1/analysis.pb.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/ircontract/invariants.go` | IR 良构 8 不变量组合守门员 | 否 |
| `pkg/ircontract/vocab_constraint.go` | vocab domain/range 与出度约束实现 | 否 |
| `pkg/ircontract/vocab_constraint_test.go` | 现有合法 endpoint 与 out-degree 测试模式 | 否 |
| `pkg/ircontract/vocab_validator_test.go` | 现有 NodeType / EdgeType 合法性测试模式 | 否 |
| `pkg/ircontract/invariants_test.go` | 本次新增组合不变量测试 | 是，新增 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
AnalysisResult
  -> CheckIRInvariants
  -> DuplicateNodeIDs / ValidateNodeType / ValidateEdgeWithEndpoints / ValidateBatchOutDegree
  -> []Violation
```

### 2.2 关键调用说明

- `CheckIRInvariants` 对 `AnalysisResult` 的节点和边做结构检查，违规以 `Violation{Rule, Detail}` 返回。
- `DuplicateNodeIDs` 负责节点 id 重复检测，`CheckIRInvariants` 复用它生成 `unique_node_id`。
- `ValidateEdgeWithEndpoints` 依赖 `edgeConstraints` 中的 vocab domain/range。
- `ValidateBatchOutDegree` 依赖 `edgeConstraints` 中的 cardinality 与 strong edge 标记。

## 3. 当前实现机制

### 3.1 功能行为

- `nil AnalysisResult` 直接返回 `non_nil`。
- 节点检查覆盖 nil 元素、空 id、无效 NodeType、重复 id。
- 边检查覆盖 nil 元素、UNSPECIFIED EdgeType、悬空 source/target、vocab endpoint 组合。
- 批量边检查覆盖 strong edge 自环与 `*-to-one` source 出度约束，并统一映射为 `out_degree`。

### 3.2 关键逻辑

- 节点类型索引以 `node id -> NodeType` 建立；空 id 节点不会进入索引。
- 只有 source/target 都存在且 edge type 非 UNSPECIFIED 时才执行 vocab endpoint 校验。
- `ValidateBatchOutDegree` 对 nil edge 会跳过，但对未知 edge type 会返回错误。

### 3.3 已有保护/约束

- `vocab_constraint_test.go` 已覆盖原子 endpoint 与 out-degree 校验。
- `vocab_validator_test.go` 已覆盖 NodeType / EdgeType 白名单校验。
- 尚未有 `CheckIRInvariants` 的组合层测试。

## 4. 已知问题

- 当前覆盖率约 51.3%，`CheckIRInvariants`、`DuplicateNodeIDs`、`FormatViolations` 缺少直接测试护栏。
- 组合层规则名是下游消费契约，现有测试未锁定这些 Rule 字符串。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `pkg/ircontract`

### 5.2 相关接口

- Go 包内函数接口，无 HTTP / RPC 接口变更。

### 5.3 相关配置

- 无配置变更。

### 5.4 相关表结构 / 存储结构

- 无数据库或存储结构变更。

## 6. 上下游影响

### 6.1 上游依赖

- 测试 fixture 依赖 `proto/ir/v1` 的 `Node`、`Edge`、`AnalysisResult` 字段和 enum 常量。
- 合法边组合依赖 `edgeConstraints` 已加载的 vocab 约束。

### 6.2 下游影响

- 新增测试会锁定 `CheckIRInvariants` 的 8 条 Rule 输出，降低写入门与 graphtest 合约漂移风险。
- 无运行时行为变化。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，组合守门员缺少测试。
- 主要缺口: 良构基线、8 条不变量 Rule 命中、`DuplicateNodeIDs`、`FormatViolations`。
- 后续设计重点: 严格按照 03 方案新增 `invariants_test.go`，从良构基线派生最小变更并断言具体 Rule。
