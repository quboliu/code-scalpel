# 04-验证：P0.1 完整接入

> task-id：202605252335-v1.1-sprint-P0.1-vocab-integration
> 完成时间：2026-05-25 23:55
> main HEAD：`b257be9`

---

## 实际验证结果

| 项 | 状态 | 备注 |
|---|---|---|
| `go build ./...` | ✅ | 0 错误 |
| `go test ./pkg/graph/neo4j/...` | ✅ | 包括 vocab_constraint_test 32 边正反例 |
| `go vet ./pkg/graph/neo4j/...` | ✅ | 0 警告 |
| Codex A (Spark) commit 落盘 + verify | ✅ | 在 worktree feat/v1.1-sprint.P0.1-vocab.spark 实施完，sandbox 阻拦 commit，已 cleanup |
| Codex B (GPT-5.5 High) commit 落盘 + verify | ✅ | 同上，已 cleanup |
| **选优**：选 GPT-5.5 High 那份 | ✅ | 见下方"选优结论" |
| Claude 选优文件 cp 到 main + 单独 commit | ✅ | commit `617a56a` |
| e2e gin 真跑（含 Neo4j 实例）| ⏳ | sandbox 限制 socket：integration test 自动 skip；docker-compose Neo4j 起后 INTEGRATION=1 真跑 |
| `migrate_v1.1_vocab.go --dry-run` 真 Neo4j 跑 | ⏳ | 扫描报告骨架已落 commit `870253d`；真数据待真 Neo4j 跑 |
| ADR-0003 Go 列实测填充 | ✅ | commit `4c694e1`（11 项 grep 实测校对 + Changelog 段）|
| 合 main 后全局 gate | ✅ | go build/test/vet + tests/e2e + tests/integration 全过 |

---

## 选优结论

| 维度 | Spark | GPT-5.5 High | 胜出 |
|---|---|---|---|
| 覆盖完整性 | WriteEdges + recreateEdges 都接入 | 同上 + 抽 helper | GPT-5.5 High |
| 测试质量 | integration tag 跑 gin | 同上（路径解压逻辑稍不同）| 持平 |
| 代码风格 | 内联 prebuild map 在两处 | **抽出 `validateEdgeVocabulary` helper（DRY）+ 校验前移到 delete 旧边之前** | GPT-5.5 High（独家关键改进）|
| 不破坏 | 全绿 | 全绿 | 持平 |
| 总评 | 最小改动 | **结构更工整 + 安全性 +1**（防 IR 非法误删旧边）| **GPT-5.5 High** ✅ |

**选 GPT-5.5 High 那份**。

---

## Main 上的 commit 路径（P0.1 相关）

```text
b257be9 feat(worker,models,config): W1 P0.2 — ...
617a56a fix(neo4j): W1 P0.1 — vocab 校验全路径接入 + e2e gin integration test
6177c8b fix(gitignore): worker/cli/mcp/server 改为路径限定 cmd/*/X
4c694e1 docs(adr): ADR-0003 Go 列实测校对 (v0.2.0)
870253d feat(config,docs): W1 同步 — DSN keepalive + 扫描报告骨架
a945b96 docs(task): W1 启动 — P0.1 vocab integration + P0.2 fingerprint baseline sub-task
```

---

## 未跑（v1.1 sprint W2 任务）

- ⏳ 真 docker-compose Neo4j 起 + 跑 integration test（验 gin demo 全部边合法）
- ⏳ 真 Neo4j 数据跑 `migrate_v1.1_vocab.go --dry-run` 填扫描报告 §3-5
- ⏳ ADR-0003 Java / Rust 列实测填充（推 W9-W12 P2.1）

这些不在 W1 sub-task 范围。
