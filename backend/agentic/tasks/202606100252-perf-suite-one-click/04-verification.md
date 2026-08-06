# 04 验证 — 一键 perf 体系（subagent 建 + Claude 亲自 gatekeep）

## 切片验证（subagent 真跑 + Claude 复核）
1. **Makefile 路径断链修复**：`make -n capacity-A/B/C/D/bench-load/fetch-corpus/setup-projects` 全部解析到
   存在的 `docs/perf/benchmarks/...`；根目录无残留 `benchmarks/`。
2. **隔离 perf 栈**：`up-perf` 后 7 容器 Up（pg/neo4j/redis healthy）；perf-prometheus 三 scrape target 全 up。
   **Claude 隔离纪律 gatekeep 通过**：project `cs-perf`、host 端口全偏移（25432/28080/29091/29090…，避开主栈
   8080/9090/5433 与 test-stack 18080）、数据 tmpfs（物理上碰不到主栈 .data 卷）、无 container_name。
   （grep 一度报"撞主栈"是误报——命中的是容器内标准端口 8080/9090，host 侧已偏移。）
3. **collect-env**：env.json 真采到 aarch64/5 核/19.5GiB/289.9G free、go/docker/git、7 服务拓扑。
4. **collect-metrics**：对 live perf-prometheus 拉到真实样本（queue_depth/pool_busy/s3_p95），docker stats 7 容器，
   连通性 fail-closed。
5. **gen-report**：md + 机读 JSON 双产物，7 章节齐全。
6. **端到端 smoke（subagent 真跑 exit 0）**：`run-suite.sh --scenarios smoke` 全链路通——up-perf → collect-env →
   登录 → seed 1 个 go 项目 → analyze → **job 终态 success（API→worker→analyze→neo4j 图写→prometheus）** →
   collect-metrics → 出报告 → in-band teardown（7 容器+network 全 Removed + runner-gc）。焚毁后 cs-perf 容器 0、
   主栈 21 容器存活。报告真实数据：graph_write_slots_held max=1.0、S3 p95=0.0095s、analyze 期间 neo4j 121% CPU。

## 关键发现（subagent 揪出，已在别处修）
- **toolchain 漂移回归**：go.mod 1.25.11 vs Dockerfile golang:1.25.5 → `up-perf --build` 失败。**已在
  task 202606092152 commit 2ef4f3be 修复**（9 Dockerfile → 1.25.11 + sync 机制 + CI 漂移门禁）。
  smoke 当时用 `PERF_BUILD=0` 复用既存 :latest 镜像跑通。

## 待用户做（ADR 0018）
- **完整容量基线**（A/B/C/load + 可选 soak）由用户在机器空闲时跑（机器现忙，本次只 smoke）。
- 场景函数已 wire（调既有 make 目标 + 复用 detect-knee/export-prom-csv，未重造），`make -n` 验证解析正确，
  但**运行时行为未验**（smoke 不触发 ramp，故 analysis={}，符合预期）。
- 自动 C_max 取拐点处 queue_depth，**完整 C_max 仍需人工对 ramp 阶段的 arrival-rate**（02 现状已记）。
