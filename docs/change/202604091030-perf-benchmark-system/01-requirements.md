# 需求分析：全方位性能压测体系

## 文档信息

- Task ID: 202604091030-perf-benchmark-system
- 日期: 2026-04-09
- 级别: A 级（常规任务）

## 需求背景

项目已有 53k+ 行 Go 代码、186 个源文件，但**零 benchmark 测试**。项目包含多个 CPU/内存密集型热路径（SSA 构建、调用图分析、数据流分析、Neo4j 批写入），缺乏系统化的性能基线和回归检测能力。已有 Prometheus + Grafana 可观测性基础设施，但未充分利用于性能度量。

## 目标

1. 建立 6 层性能压测体系：单元 benchmark → k6 负载压测 → 集成基准 → profiling → CI 回归 → 可观测性
2. 覆盖所有 CPU/IO/内存密集型热路径
3. 可通过 Makefile 一键运行，开发者零门槛使用
4. CI 自动检测性能回归（>15% 退化即失败）

## 非目标

- 不重构现有代码的性能问题（仅建立检测手段）
- 不建设分布式压测集群（k6 本地运行即可）
- 不修改现有测试结构

## 影响范围

- 新增文件：~20 个（benchmark 测试、k6 脚本、profiling 脚本、Grafana dashboard）
- 修改文件：3 个（Makefile、pkg/metrics/metrics.go、pkg/analyzer/golang/analyzer.go）
- 不影响现有功能和测试

## 约束条件

- 单元 benchmark 不依赖外部基础设施（Neo4j、PostgreSQL）
- 集成 benchmark 通过 build tag `integration` 隔离
- pprof 通过 build tag `pprof` 条件编译
- 使用 Go 1.25 的 `b.Loop()` API

## 验收标准

1. `make bench` 运行通过，输出标准 benchmark 格式
2. `make bench-baseline && make bench-compare` 能产出 benchstat 对比报告
3. `make bench-analyzer-profile` 生成可查看的 cpu.out/mem.out
4. k6 脚本语法正确，可在运行中 server 上执行
5. Grafana dashboard JSON 可导入
6. CI 回归脚本可检测 >15% 退化
