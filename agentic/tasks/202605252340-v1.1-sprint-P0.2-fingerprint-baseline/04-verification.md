# 04-验证：P0.2 fingerprint baseline

> task-id：202605252340-v1.1-sprint-P0.2-fingerprint-baseline
> 状态：⏳ 待 W1 实施完填

---

## 待填验证

| 项 | 状态 |
|---|---|
| `go build ./...` | ⏳ |
| `go test ./internal/models/...` | ⏳ |
| `go test ./pkg/worker/...` | ⏳ |
| `go vet` | ⏳ |
| Codex A (spark) commit + verify | ⏳ |
| Codex B (gpt55h) commit + verify | ⏳ |
| Claude 选优 / 合并方案 | ⏳ |
| migration up 在 testcontainer / 真 PG 跑过 | ⏳ |
| GORM model schema lint vs SQL | ⏳ |
| feature flag IncrementalEnabled 默认 false 测试 | ⏳ |
| heartbeat 启停单测 | ⏳ |
| acquireProjectLock / releaseProjectLock 单测 | ⏳ |
| 空 set GUARD reject 单测 | ⏳ |
| 合 main 后全局 gate | ⏳ |
