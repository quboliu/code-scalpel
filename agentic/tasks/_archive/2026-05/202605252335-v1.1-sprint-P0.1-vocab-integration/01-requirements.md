# 01-需求分析：v1.1 sprint W1 · P0.1 词表完整接入

> task-id：202605252335-v1.1-sprint-P0.1-vocab-integration
> 上游：[202605252330-v1.1-sprint-kickoff](../202605252330-v1.1-sprint-kickoff/) §2.1

---

## 1. 背景

v1.1 P0 blocker fix（task `202605252300-v1.1-p0-blocker-fix`）已落地：
- `pkg/graph/neo4j/vocab_constraint.go` 实现了 ValidateEdgeWithEndpoints + ValidateBatchOutDegree（含 SHACL domain/range + 自环 + *-to-one 出度）
- `pkg/graph/neo4j/writer.go` 在 `recreateEdges` 批量写入路径调用了 ValidateBatchOutDegree

但只是"通过单测"层级 —— **尚未对所有真实写入路径完整覆盖、尚未跑过 e2e gin 实测、ADR-0003 跨语言矩阵也未填实**。

W1.P0.1 把"已有代码骨架"变成"实战可用"。

## 2. 目标

- 把 SHACL 校验全面接入所有 Neo4j 写入路径（不只 batch；含 single-edge / recreateEdges / WriteIRIncremental 等）
- 跑 e2e gin 项目实测：所有真实产出的边全部合法（含 ALIASES, FIELD_OF_TYPE 等）
- 用 `scripts/migrate_v1.1_vocab.go --dry-run` 对现有所有项目数据跑一次扫描报告
- 填实 `docs/adr/0003-vocabulary-coverage-matrix.md` 的 Go 列（Java/Rust 留 P2.1）

## 3. 非目标

- 不重做 vocab_constraint 设计（已 r3 fix 通过）
- 不动 ADR-0001 / ADR-0004（设计稳定）
- 不做 P0.2 Worker 增量（独立 sub-task）

## 4. 输入输出

| 输入 | 用途 |
|---|---|
| `pkg/graph/neo4j/vocab_constraint.go` | 已实现的 validator |
| `pkg/graph/neo4j/writer.go` | 需要完整覆盖 |
| `docs/adr/0001-0004-*.{md,yaml}` | 设计依据 |
| `pkg/analyzer/golang/*` | Go analyzer 真实能力来源 |
| Demo gin 项目 | e2e 测试输入 |

| 输出 |
|---|
| `pkg/graph/neo4j/writer.go` 补全验证调用 |
| `pkg/graph/neo4j/writer_e2e_test.go` 新 e2e 测试（用真 gin） |
| `docs/engineering/vocab-migration-report-2026-05-26.md` 扫描报告 |
| `docs/adr/0003-vocabulary-coverage-matrix.md` 补 Go 列实测数据 |

## 5. 影响

- `pkg/graph/neo4j/writer.go`：补 single-edge 路径 validation
- `pkg/graph/neo4j/writer_e2e_test.go`：新文件
- `docs/engineering/vocab-migration-report-2026-05-26.md`：新文件
- `docs/adr/0003-vocabulary-coverage-matrix.md`：补 Go 列

## 6. 约束

- 任何边校验失败必须 fail-fast（不静默落库）
- e2e 测试必须用真 gin demo（不能 mock）
- 扫描报告必须 dry-run 跑过真 Neo4j 部署
- ADR-0003 Go 列必须基于实测，不能凭推断

## 7. 风险

| 风险 | 缓解 |
|---|---|
| 真 gin 跑出来发现 SHACL 约束有逻辑漏洞 | fail-fast 暴露 → 起 ADR-0002 演进 issue |
| 扫描报告发现存量非法数据 | 报告先落盘，迁移决策走 ADR-0001 §2.6 |
| 双模型分支结果分歧大 | Claude 端 diff + 挑更好的合并；不行就两份都丢，重新派 |

## 8. 验收

- ✅ `go build ./...` + `go test ./pkg/graph/neo4j/...` 全过
- ✅ e2e 测试用真 gin 项目跑通 + 所有边合法 + 没有 reject 触发
- ✅ 扫描报告落盘 + 含统计表
- ✅ ADR-0003 Go 列实测数据填充（19 个 type 至少 70% 标 ✅/⚠️/❌ 而非"待填"）
- ✅ 双家 review（codex r5 + agy r5）PASS（可选，本 sub-task 不强制；留 MVP gate 时统一跑）
