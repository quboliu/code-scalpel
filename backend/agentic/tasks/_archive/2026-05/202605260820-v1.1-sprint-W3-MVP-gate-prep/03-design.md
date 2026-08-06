# 03-方案设计：W3 MVP gate 4 子目标

> task-id：202605260820-v1.1-sprint-W3-MVP-gate-prep

---

## 1. G1: e2e gin pipeline 跑通

### 1.1 范围

写一个 e2e test 跑完整链路：
- gin demo IR → SHACL 校验 → 写 Neo4j (incremental 模式) → fingerprint 计算 → AnalysisRun 状态机 → MCP 工具查 (list_packages / search_entities / get_callers) → 关键词命中

### 1.2 实施

`tests/e2e/v1.1_mvp_gate_test.go` (new) with `//go:build mvp_gate`：

```go
//go:build mvp_gate

package e2e

import "testing"

func TestV1_1_MvpGate_GinPipeline(t *testing.T) {
    // 1. setup: docker-compose stack 起 + seed gin demo
    // 2. trigger worker job with IncrementalEnabled=true
    // 3. wait for AnalysisRun.GraphWriteStatus = completed (或 timeout 5 min)
    // 4. query Neo4j: list_packages / get_callers / 关键 cypher
    // 5. assert: 节点/边 count 合理；SHACL 0 reject；ProjectFileFingerprint 表写满
    // 6. invoke MCP tool 路径：list_packages → assert 返回 ≥ 5 项
    // 7. cleanup
}

func TestV1_1_MvpGate_v1_0_Compat(t *testing.T) {
    // 1. setup with IncrementalEnabled=false（关 feature flag）
    // 2. trigger worker job
    // 3. assert: AnalysisRun 表无新行（旧路径不写 incremental tables）
    // 4. Neo4j 仍正常写入，关系类型分布与 main HEAD 前等价
}
```

派单：Codex 双模型（spark + gpt55h），W2 经验。

## 2. G2: v1.0 兼容性回归

### 2.1 验收方法

通过 `TestV1_1_MvpGate_v1_0_Compat`（含在 G1 的 e2e）验证关 flag 时行为等价。

额外回归矩阵：
- 跑现有 `tests/integration/*` 全套（已通过 W1 验证 in main HEAD `dadcf8c`）
- 跑 `tests/agent_evals/*` （已 W1 在 main HEAD `dadcf8c` 通过）
- 关 + 开 flag 二者下 `go test ./pkg/worker/...` 都过

## 3. G3: Grafana 3 仪表盘

### 3.1 Perf Trends

`deployments/grafana/dashboards/perf-trends.json` (new)：
- 数据源：Postgres `benchmark_runs` 表（W2 P0.4 schema）
- Panel 1-2: API（k6）latency p95 + RPS trend (last 7d)
- Panel 3-4: Worker bench median + p95
- Panel 5-6: Neo4j read bench median + p95
- Panel 7-8: Agent eval token 用量 trend + accuracy trend

### 3.2 Agent A/B

`deployments/grafana/dashboards/agent-ab.json` (new)：
- 数据源：`benchmark_runs` where `tags.tool='agent-eval'`
- Panel 1-2: tokens by arm (bar + trend)
- Panel 3-4: wall_clock by arm
- Panel 5-6: tool_calls by arm

### 3.3 SLO Compliance

`deployments/grafana/dashboards/slo-compliance.json` (new)：
- 数据源：Prometheus 18 项 v1.1 新增 metric + 38 已有
- Panel 1-6: API endpoint p95 vs SLO threshold (alert if > slo.yaml)
- Panel 7-12: MCP / Worker / Graph metrics

派单：Claude 主写（Grafana JSON 是 declarative，无代码风险）。

## 4. G4: Baseline 入库 + PR-gate 切换

### 4.1 Baseline 跑流程

```bash
# 前置：W2 P0.4 codex 完成后 cmd/bench-worker + cmd/bench-neo4j 可用

# 3 轮 baseline
for i in 1 2 3; do
  ./bench-worker --scenario=gin --runs=3 --output=runs/baseline-worker-${i}.json
  ./bench-neo4j  --project-id=$GIN_PROJECT_ID --output=runs/baseline-neo4j-${i}.json
  k6 run --no-fail-on-thresholds scripts/perf/api/project-crud.k6.js --out json=runs/baseline-api-${i}.json
done

# 入库
python3 scripts/perf/ingest_baseline.py --runs runs/baseline-*.json
# → benchmark_runs 表 9 rows，tags.baseline=true
```

### 4.2 slo.yaml 反算

```python
# scripts/perf/derive_slo.py (new)
# 1. 从 benchmark_runs where tags.baseline=true 读出
# 2. 按 endpoint 计算实测中位数
# 3. slo[endpoint].p95_ms = median × 1.4 (buffer)
# 4. 写 scripts/perf/api/slo.yaml
```

### 4.3 CI 切 fail-on-regression

修 `.github/workflows/perf-api.yml`（如存在）：
- 旧：`k6 run --no-fail-on-thresholds ...`
- 新：`k6 run ...`（默认 fail-on-thresholds）
- thresholds 读 `scripts/perf/api/slo.yaml`

派单：Claude 主写（小代码 + Python）。

## 5. 派单计划（W3 整体）

| Sub-task | 派单 | 时间预算 |
|---|---|---|
| G1 e2e test | Codex 双模型 | D1（半天）|
| G2 v1.0 regression | Codex（合入 G1 test）+ Claude verify | D1 |
| G3 Grafana 3 dashboard | Claude 主写 | D2（1 天）|
| G4 Baseline 跑 + ingest + derive_slo + CI 切 | Claude（需部署互动）| D3-D4（2 天）|
| W3 MVP demo + tag | Claude + 用户验收 | D5（半天）|

总计 4-5 个工作日。

## 6. 风险

| 风险 | 缓解 |
|---|---|
| Grafana JSON 与 dashboards 实际 schema 不匹配 | 用 grafana_provisioning + 启动 dashboard 试导 |
| Baseline 跑出来抖动大 | 多跑 3 轮取中位数，按 ADR-0002 §3 评估 |
| token 下降不达 20% | 启 issue 调 graph_first prompt；不阻 G4 其它项 |
| W3 时间不够 | 优先级：G1 + G2 > G4 baseline > G3 dashboard > MVP demo |
