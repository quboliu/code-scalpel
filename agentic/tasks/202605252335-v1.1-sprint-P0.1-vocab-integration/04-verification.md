# 04-验证：P0.1 完整接入

> task-id：202605252335-v1.1-sprint-P0.1-vocab-integration
> 状态：⏳ 待 W1 实施完填

---

## 待填验证

| 项 | 状态 |
|---|---|
| `go build ./...` | ⏳ |
| `go test ./pkg/graph/neo4j/...`（含 e2e）| ⏳ |
| `go vet ./pkg/graph/neo4j/...` | ⏳ |
| Codex A (spark) commit 落盘 + verify | ⏳ |
| Codex B (gpt55h) commit 落盘 + verify | ⏳ |
| Claude 选优 / 合并方案落盘 | ⏳ |
| e2e gin 真跑（含 Neo4j 实例）| ⏳ |
| `migrate_v1.1_vocab.go --dry-run` 真 Neo4j 跑过 | ⏳ |
| 扫描报告 `docs/engineering/vocab-migration-report-2026-05-26.md` 含真数据 | ⏳ |
| ADR-0003 Go 列实测数据填充 | ⏳ |
| 合 main 后全局 gate | ⏳ |

合并完成后 → 由 Claude 填实际命令 + 数据。
