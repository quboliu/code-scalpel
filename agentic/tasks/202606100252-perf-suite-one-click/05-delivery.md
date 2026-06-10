# 05 交付 — 一键 perf 体系（smoke 闭环，完整基线待用户跑）

## 任务
建独立、统一、一键的性能压测与报告体系（ADR 0018：手动一键先行、CI 自动化推迟）。复用 docs/perf
现有 4 层框架，补全自动编排 + 报告生成器 + 专用隔离 perf 栈。

## 交付物（subagent 建，Claude gatekeep）
- **改** Makefile：修 capacity target 路径断链（benchmarks/ → docs/perf/benchmarks/）。
- **新增**：
  - `deployments/docker-compose.perf.yml`（隔离 cs-perf 栈，端口偏移 + tmpfs + perf-prometheus）
  - `deployments/perf-prometheus.yml`（scrape 本栈 server/worker）
  - `docs/perf/suite/perf-stack.sh`（up-perf/down-perf/env-perf/targets，PERF_BUILD 开关）
  - `docs/perf/suite/collect-env.sh`（硬件/软件/拓扑 → env.json）
  - `docs/perf/suite/collect-metrics.sh`（perf-prometheus 5 指标 + docker stats，fail-closed）
  - `docs/perf/suite/gen-report.py`（md + JSON 双报告，7 章节）
  - `docs/perf/run-suite.sh`（一键总入口，参数化 --scenarios/--languages/--soak/--keep/--output，
    退出码有意义，末尾 teardown；为未来 CI 化设计）

## 闭环验收
- **smoke 端到端真跑通 exit 0**（全链路 API→worker→analyze→neo4j→prometheus→报告→焚毁，主栈不受影响）。
- 隔离纪律 Claude gatekeep 通过（cs-perf 独立 project + 端口偏移 + tmpfs，绝不碰主栈）。
- 报告 7 章节齐全（环境指纹 + 拓扑 + 各场景 + 综合指标 + 瓶颈 + 单机限制声明）。
- 顺带揪出并修复 toolchain 漂移回归（commit 2ef4f3be）。

## 已完成项
v1 一键体系骨架 + 全部组件 + smoke 验证 + ADR 0018 + 5 文档。

## 未完成项（诚实标注，非本 task 范围或待用户）
- **完整容量基线**（A/B/C/load/soak 真跑出数）：用户机器空闲时跑 `bash docs/perf/run-suite.sh`（ADR 0018）。
- 拐点自动 C_max 仍需人工对 ramp 阶段（半自动，02 现状已记）。
- polyglot（python/c/cpp/ts）压测/监控：phase-2（需补 corpus + 脚本 + prometheus scrape）。
- 未来接 CI 自动化：待有专用 perf 资源（run-suite.sh 已按可 CI 化设计，届时 nightly 加一行调它）。

## 回滚
纯新增（perf compose + docs/perf/suite/ + run-suite.sh）+ Makefile 路径修正。删文件即回滚，不碰主栈/CI。
