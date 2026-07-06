# 03 方案设计（P 级）

- **task-id**：202607052237-enable-incremental-analysis

## 变更点

1. `internal/config/config.go`：`IncrementalEnabled` envDefault `false → true` + 注释说明退回方式；
2. `internal/config/config_test.go`：`TestWorkerIncrementalEnabledDefaultFalse` → `DefaultTrue`（断言新默认），补 `EnvFalse` 退回用例；
3. `deployments/docker-compose.yml`：8 个 worker 服务显式加 `CS_INCREMENTAL_ENABLED=true`（部署可见）。

## 候选对比

| 决策 | 选定 | 理由 |
| --- | --- | --- |
| 只 compose 启用 vs 翻 config 默认 | 翻 config 默认 + compose 显式 | GOAL.md 定增量为产品默认方向；config 默认 true 让所有部署一致，compose 显式增可见性 |
| 本期做 PARTIAL | 否 | v1.2 重活，Skip/Full 已交付壁垒第一档 |

## 风险/回滚/灰度/监控

- **风险**：fingerprint 误判 Skip 漏更新图。缓解：CAS 空指纹守卫 + 完整单测 + **真实两轮验证**；首轮必 Full。
- **回滚**：`CS_INCREMENTAL_ENABLED=false`（compose 或 env）一键回全量重建；代码 revert 单 commit。
- **灰度**：单机无灰度；可先在单个 worker 语言启用观察（本期全启，因执行器成熟且有退回开关）。
- **监控**：`analysis_runs.update_decision`（skip/full 分布）、分析耗时；图节点/边计数在 Skip 轮应不变。

## 验证方案

1. `go test ./internal/config ./pkg/worker`；
2. 部署 8 worker（CS_INCREMENTAL_ENABLED=true）；
3. 真实 codeset（prometheus/go sample）两轮重分析：
   - 轮1 → `SELECT update_decision, ... FROM analysis_runs` 应含 full + 指纹表有行；
   - 轮2（源不变）→ update_decision=skip + 耗时骤降 + Neo4j 该 project 节点/边计数不变（图未被 Skip 破坏）。
