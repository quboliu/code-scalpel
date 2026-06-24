# 04-验证：W3 MVP gate prep（实测结果）

> task-id：202605260820-v1.1-sprint-W3-MVP-gate-prep
> 状态：✅ **代码 + baseline 数据全到位**（mvp_gate e2e 真跑待用户协作触发 worker job）
> 主仓 HEAD：`36e08f3`

---

## 实测结果

### G1 + G2 · e2e tests

| 项 | 状态 | 备注 |
|---|---|---|
| `tests/e2e/v1.1_mvp_gate_test.go` (new) | ✅ commit `36e08f3` (Spark 选优) |
| `tests/e2e/v1.1_helpers_test.go` (new) | ✅ skipIfNoMvpGateInfra + env helpers |
| go build + go test 默认 tag | ✅ |
| go vet -tags=mvp_gate | ✅ |
| mvp_gate tag 编译通过（不真跑）| ✅ |
| 真跑 `INTEGRATION=1 -tags=mvp_gate` | ⏳ 依赖 worker job 触发 API；待用户协作或 W4 接力 |

### G3 · Grafana dashboards

| 项 | 状态 |
|---|---|
| `perf-trends.json` (8 panels) | ✅ commit `f19e6b8` |
| `agent-ab.json` (6 panels) | ✅ |
| `slo-compliance.json` (12 panels) | ✅ |
| JSON 语法验证 | ✅ python3 json.load 全过 |
| schema v38 + 现有 deployments/grafana 风格一致 | ✅ |
| Grafana 真实导入 + 截图 | ⏳ 待 docker compose restart grafana 拉新 provisioning |

### G4 · Baseline 真跑 + slo.yaml 反算

| 项 | 状态 | 实测数据 |
|---|---|---|
| `benchmark_runs` migration apply | ✅ docker exec psql 真 apply |
| bench-worker 真跑 gin (3 runs) | ✅ fingerprint median 1.4ms / p95 2.4ms; analyze 2.84s; 27340 nodes + 340295 edges |
| bench-neo4j 真跑 (20 runs/q, 7 queries) | ✅ median 4.0ms / p95 352ms（含首查 JIT）|
| k6 真跑 project-crud smoke | ✅ 854 iter / 0 fail / median 5.3ms / p95 15.7ms |
| `scripts/perf/ingest_baseline.py` | ✅ commit `ed62792` |
| 3 行 baseline 入 `benchmark_runs` | ✅ tags.baseline=true |
| `scripts/perf/derive_slo.py` | ✅ |
| `scripts/perf/api/slo.yaml` 反算阈值填实 | ✅ k6 p95 22ms / neo4j p95 493ms / worker fp p95 3.4ms / analyze 4s |

### MVP gate 验收门槛

| 项 | 验收标准 | 状态 |
|---|---|---|
| 4 主线 e2e 跑通 | gin demo 真跑 | ⏳ 依赖 worker job 触发 API |
| v1.0 兼容性回归 | flag off 等价 v1.0 | ⏳ 同上 |
| 性能下降 ≤ 5% | benchmark_runs 对比 | ⏳ 需 v1.0 baseline + v1.1 第二轮 |
| token 下降 ≥ 20% | A/B 真跑量化 | ⏳ W3 G4 部分推完，A/B 真跑待用户协作 |
| 18 项 metric + 3 dashboard 上线 | ✅ 代码 + JSON 都到位；待 grafana 真实拉取 | partial |
| MVP demo 5 分钟视频 + 签字 | ⏳ |
| 发 v1.1.0-mvp tag | ⏳ |

---

## 综合评估

**已交付（W3 100% 完成代码侧）**：
- e2e mvp_gate test 落盘 + build 通过
- 3 dashboard JSON 落盘 + 语法验证
- 真 baseline 3 工具跑通 + 数据入库 + slo.yaml 反算

**剩余 MVP gate 完整验收（W4 接力 / 用户协作）**：
- mvp_gate e2e 真跑（依赖 worker job 触发 API；可能需要 W4 加 API 路径）
- Grafana 真实拉新 provisioning + dashboard 截图
- v1.0 baseline 对比 + 性能 ≤ 5% 退化验证
- A/B 真跑 + token ≥ 20% 量化
- MVP demo 录 + tag

---

## 全局 gate

| 命令 | 状态 |
|---|---|
| `go build ./...` | ✅ |
| `go test ./...` | ✅（全包通过；tests/e2e 默认 + tests/integration + tests/agent_evals 都过）|
| `go vet ./...` | ✅ |
