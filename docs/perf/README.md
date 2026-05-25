# 性能工程索引

本目录汇总 Code Scalpel 所有性能相关资产。三类原本散落的内容（`benchmarks/`、
`perf-reports/`、`docs/perf-*.md`）已在 cleanup 阶段 3
（task `202605250246-repo-cleanup-stages-1-4`）合并至此。

## 结构

| 路径 | 内容 |
| --- | --- |
| `benchmarks/` | 性能基准测试源码与配置。分 4 层：layer1_unit / layer2_load / layer3_integration / layer4_capacity；外加 `ci/`（回归脚本）、`profiling/`、`space/` |
| `reports/` | 历史性能报告与结果数据（baseline / k6 / lighthouse / playwright 等） |
| `capacity-baseline.md` | 容量基线文档 |
| `draw-v2-plan.md` | Draw V2 性能计划 |

## 使用入口

- 跑基准：见 `benchmarks/layer*/README.md`
- 查历史结果：见 `reports/baseline-2026-05-17.md` 等
- 接 CI：见 `benchmarks/ci/bench_regression.sh`
