# 02-现状分析：vocab 实施现状（W1 启动点）

> task-id：202605252335-v1.1-sprint-P0.1-vocab-integration
> main HEAD：`910f3db`

---

## 1. 已落地的代码

### 1.1 `pkg/graph/neo4j/vocab_constraint.go`（W3 blocker fix 落盘）
- `ValidateEdgeWithEndpoints(edge irv1.EdgeType, src, dst irv1.NodeType) error`
- `ValidateBatchOutDegree(edges []*irv1.Edge) error`
- `IsSourceOutDegreeStrictOne(edge irv1.EdgeType) bool`
- 嵌入 `embed/0004-vocabulary-domain-range.yaml`（ADR SoT 镜像副本）

### 1.2 `pkg/graph/neo4j/vocab_validator.go`
- `ValidateNodeType(nodeType) error`
- `ValidateEdgeType(edgeType) error`（标 Deprecated，保留兼容）

### 1.3 `pkg/graph/neo4j/writer.go`（部分接入）
- `recreateEdges`：✅ 调 `ValidateBatchOutDegree` + 对每条边调 `ValidateEdgeWithEndpoints`
- `nodeTypeToLabel`：✅ 返回 (string, error)，default 报错
- ⚠️ single-edge 路径未确认是否覆盖（需要重新审视 `WriteEdges` / `WriteIRIncremental` 等所有写入入口）

### 1.4 单测 `pkg/graph/neo4j/vocab_constraint_test.go`
- 32 边正反例 + 自环 + 出度（go test 全过）

## 2. 未落地的部分（W1 任务）

| 项 | 说明 |
|---|---|
| 完整覆盖所有写入路径 | 现仅 `recreateEdges` 调用；其它写入入口（如 batch 外 single-edge / WriteIRIncremental 增量路径）需检查并补 |
| 真 gin 项目 e2e 测试 | 当前单测用合成数据；要写一个跑真 analyzer + 真 Neo4j 的 e2e test |
| 历史数据扫描报告 | `scripts/migrate_v1.1_vocab.go --dry-run` 从未跑过真 Neo4j |
| ADR-0003 Go 列实测填充 | 当前 ADR-0003 Go 列仍是设计期推断，未对照 analyzer 真实产出 |

## 3. 依赖

- `pkg/analyzer/golang/*` 已有 implements / cfg / call graph 等 analyzer
- `seed-gin` 流程已自动化（task 202605181059）—— 可一键 seed
- 测试 Neo4j 起在 docker-compose 标准 stack

## 4. 与 P0.2 的关系

- P0.1 完成后 P0.2 接入 Worker 增量时不会受影响（SHACL 校验对增量/全量都一样）
- P0.1 e2e 测试可以与 P0.2 整合进 W3-W4 的 MVP demo
