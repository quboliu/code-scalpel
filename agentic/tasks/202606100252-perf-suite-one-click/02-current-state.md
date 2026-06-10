# 02 现状 — 已有 perf 资产勘探（subagent 勘探 + Claude 复核）

## 已有框架（docs/perf/，2026-05-17 task 202605171045）
4 层 + 容量层：
- `benchmarks/layer1_unit/` — Go bench_test.go 索引（analyzer/neo4j/rag/agent/middleware），`make bench`。
- `benchmarks/layer2_load/` — k6 固定 VU SLO 验证（graph_queries.js / mixed_workload.js + slo.json）。
- `benchmarks/layer3_integration/pipeline_bench_test.go` — `//go:build integration` 端到端 bench。
- `benchmarks/layer4_capacity/` — **核心**：剧本 A(存储/最大项目) / B(并发/语言) / C(混合) / D(soak) 的 k6 脚本 + `detect-knee.py`(滑窗二阶差分拐点) + `config/{corpus.json,criteria.json}` + `setup-projects.sh`(已能批建项目+真传 ZIP)。
- `benchmarks/ci/bench_regression.sh`(benchstat>15% 门禁) / `profiling/`(pprof 采集) / `space/`(1M 行压测)。
- `capacity-baseline.md` — **B-go 已真跑**(C_max_go=5, lockwait p95 8.95s)；A/C/D + Java/Rust 未跑。
- `reports/baseline-2026-05-17.md` 等 = **Draw V2 前端 perf**，与容量基线不同域，勿混。

## 对账结论（Claude 复核，承重项有证据）
- ✅ **6 个 API 端点零漂移**：login/register、projects POST、upload-url/complete、projects list、`/:id/analyze`(job/handler.go:210)、graph/catalog。
- ✅ **`force` 旁路已修**（job/service.go:110 `if !req.Force`）——B/C 单项目多并发前提已就绪。
- ✅ **5 个 prometheus 指标全名存在**（运行时 Namespace+Subsystem+Name 拼接，源码搜不到全名，逐个核对 metrics.go）：worker_job_queue_depth / pool_busy / graph_write_wait_duration_seconds / graph_write_slots_held / storage_s3_operation_duration_seconds。
- ✅ 工具：k6 v2.0.0 / python3 / jq 都在；compose 含 prometheus+grafana。

## 已知缺口/断链（实证，必须处理）
1. 🔴 **Makefile 路径断链**：target 写 `benchmarks/layer4_capacity/...`，但文件实际在 `docs/perf/benchmarks/...`，根目录无 `benchmarks/`（cleanup 迁目录漏改 Makefile）→ `make capacity-A` 从根跑 file-not-found。
2. **无 node_exporter/cadvisor** → 主机 CPU%/内存%/磁盘% Prometheus 查不到 → 报告须靠 `uname`/`/proc/cpuinfo`/`free`/`df`/`docker info`/`docker stats` 直接采。
3. **报告生成器完全缺失**（无任何采集 hw/sw/拓扑/综合指标的生成器）。可复用 `pkg/api/observability/service.go:1006 queryPrometheusScalar()`（已封 Prom 标量查询）。
4. **polyglot 监控/压测缺口**：compose 跑 8 worker（go/java/rust/python/c/cpp/ts/generation），但 prometheus.yml 只 scrape go/java/rust/generation；容量脚本只 go/java/rust。→ v1 不碰 python/c/cpp/ts（phase-2）。
5. **拐点判定半手工**（离线导 CSV→detect-knee→人肉映射 ramp stage）。
6. corpus.json 5 仓（urfave-cli/cobra/prometheus/dubbo/tokio）**未联网核对现存**。

## 机器现状（硬约束，见 ADR 0017）
5 核 / 19GB / 290G free；此刻 = dev + CI 自托管 runner 在跑 + 21 容器主栈 Up。故 perf 必须走隔离栈 + 用户挑空闲时段。
