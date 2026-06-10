# 03 设计 — 一键 perf 体系（buildable 规格）

## 总入口
`docs/perf/run-suite.sh` —— 一条命令端到端。参数化（为未来 CI 化）：
`--scenarios A,B,C,load,bench`（默认全跑）/ `--languages go,java,rust`（默认 go）/ `--soak [hours]`（默认关）/
`--keep`（不焚毁，调试用）/ `--output <dir>`（默认 docs/perf/reports/）。退出码有意义；出 markdown + JSON 双产物。

## 组件与文件（新建/改）

### 1. 修 Makefile 路径断链（前置，必做）
Makefile 里 `benchmarks/layer4_capacity/...` → `docs/perf/benchmarks/layer4_capacity/...`（capacity-A/B/C/D、fetch-corpus、setup-projects、detect-knee、bench 全部）。验证 `make capacity-A` 从仓库根能找到文件。

### 2. 专用隔离 perf 栈 `deployments/docker-compose.perf.yml`
复用 test-stack 范式，**独立 project `cs-perf` + 独立端口偏移**（避开主栈 8080/9090 与 test-stack 18080）：
- perf-server (host 28080→8080) / perf-worker (host 29091→9091) / pg 25432 / neo4j 27687 / minio 29000 / redis 26379。
- **自带 perf-prometheus**（host 29090→9090）+ `deployments/perf-prometheus.yml`：scrape `server:8080` + `worker:9091`（perf 栈内部服务名）。
- server env 同 test-stack（DEMO_USER seed、JWT、无真实 LLM 给 dummy key 让路由注册——同 test-stack.yml 已验证范式）。
- 起停脚本：`scripts/test-stack.sh` 加 `up-perf`/`env-perf`/`down-perf`（或独立 `docs/perf/suite/perf-stack.sh`，二选一，保持隔离纪律：tmpfs/无 container_name/`CS_TEST_STACK` 护栏不误连主栈）。

### 3. 环境指纹采集 `docs/perf/suite/collect-env.sh` → env.json
- 硬件：`nproc`、`/proc/cpuinfo`(model name)、`free -b`、`df -B1 /`、`uname -m`。
- 软件：`uname -a`、`go version`、`docker version`、perf 栈各镜像 tag（`docker compose -p cs-perf images`）、`git rev-parse HEAD`（SUT 版本）。
- 拓扑：解析 `docker-compose.perf.yml` 服务+端口+resource limits（mem/cpu）→ 结构化。

### 4. 指标采集 `docs/perf/suite/collect-metrics.sh`
- 从 perf-prometheus（:29090）按各场景时间窗 `query_range` 拉 5 个关键指标（worker_job_queue_depth / pool_busy / graph_write_wait_duration_seconds p95 / graph_write_slots_held / storage_s3_operation_duration_seconds）→ CSV/JSON。可参考 `pkg/api/observability/service.go:1006 queryPrometheusScalar()` 的查询封装。
- 主机资源（无 node_exporter）：场景运行期间定时 `docker stats --no-stream`（perf 容器 CPU%/MEM）+ 采样 `/proc/loadavg`、`df` → 时序 JSON。

### 5. 场景编排（run-suite.sh 内部，复用现有脚本）
- **预检**：k6/python3/jq/docker 在；warn 若主栈/runner 忙（提示空闲再跑，但不强制）。
- **起栈** up-perf --wait → 登录 perf-server 拿 token。
- **seed**：`setup-projects.sh` 按 corpus.json 建 N 项目（A 需 ≥64，B/C 按语言各几个，传真实 ZIP）。语料先 `fetch-corpus.sh`（go=urfave-cli/cobra；java=dubbo；rust=tokio）。
- **跑场景**（BASE_URL→perf :28080）：A(capacity_a_storage.js) / B(capacity_b_concurrency.js, LANGUAGE=go) / C(capacity_c_mixed.js) / load(layer2 graph_queries+mixed_workload) / bench(`make bench`)。每场景记起止时间戳（给指标时间窗）。
- **分析**：detect-knee.py 跑 B/C 的 queue_depth 时序 → C_max；layer2 SLO 判 pass/fail。

### 6. 报告生成 `docs/perf/suite/gen-report.py` → md + json
读 env.json + metrics + 各场景结果 + 分析 → 生成 `docs/perf/reports/perf-<UTC-ts>.md`（+ 同名 .json 机读）。**章节**：
1. 摘要：本机容量结论（最大项目数、各语言 C_max、关键 SLO）。
2. 环境指纹：硬件 + 软件（表格）。
3. 部署拓扑：perf 栈服务/端口/资源限制 + 架构简图。
4. 各场景结果：A/B/C/load/bench 逐场景指标 + 拐点。
5. 综合性能指标：延迟（p50/p95/p99）、吞吐、worker 队列、写槽竞争、S3 延迟、主机 CPU/内存峰值。
6. 瓶颈定位：哪个组件先饱和（worker CPU / neo4j 写 / pg / s3）。
7. **单机限制声明**：本机硬件 fingerprint 下的能力上限，非生产容量。

### 7. teardown
`if 非 --keep`：down-perf（down -v 焚毁）+ `bash deployments/ci/runner-gc.sh` 回收磁盘。

## 实施切片（subagent 按序建，每片可独立验证）
1. 修 Makefile 路径 + 验证 `make capacity-A` 能定位文件（不真跑）。
2. perf 栈 compose + perf-prometheus.yml + 起停脚本；`up-perf` 起来 6+1 容器 healthy、perf-prometheus 能 scrape 到 server/worker。
3. collect-env.sh → env.json（真采本机）。
4. collect-metrics.sh（对已起的 perf-prometheus 真拉一个指标验证）。
5. gen-report.py（用 env.json + 假/小数据先验证能出 md+json 结构）。
6. run-suite.sh 串起来 + **smoke 验证**：`--scenarios bench --languages go` 或极小 A（1 项目/低 VU/短时）端到端跑通出报告 + 焚毁。**不跑完整容量基线（那是用户空闲时的事，机器现在忙）**。

## 验证方案
逐切片验证（见上）；最终 smoke run 端到端 exit 0 + 出报告 + 栈焚毁干净。**完整基线由用户在机器空闲时跑**（ADR 0017）。

## 回滚
纯新增（compose overlay + docs/perf/suite/ 脚本 + Makefile 路径修正）。删文件即回滚，不碰主栈/CI。
