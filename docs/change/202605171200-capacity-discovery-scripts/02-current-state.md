# 现状分析

## 文档信息

- Task ID: 202605171200-capacity-discovery-scripts
- 日期: 2026-05-17

## §2.1 既有 k6 工装

`benchmarks/layer2_load/`（v1 产出）：

| 文件 | 性质 | 本任务复用方式 |
| --- | --- | --- |
| `scripts/graph_queries.js` | 固定 VU 查询 SLO | 借鉴自定义指标 / handleSummary 风格 |
| `scripts/mixed_workload.js` | 混合流量 SLO | **风格模板**，剧本 C 在此基础上加 ramp-up |
| `config/slo.json` | SLO 阈值 | 不动；本任务新增 `layer4_capacity/config/criteria.json` 走自己的阈值 |

## §2.2 既有 Makefile bench 入口（v1 产出）

```bash
make bench / bench-baseline / bench-compare / bench-report / bench-analyzer-profile / ...
```

本任务追加 `capacity-A/B/C/D` 不冲突。

## §2.3 α 已落地的观测能力

| 指标 | 用于剧本 |
| --- | --- |
| `codescalpel_worker_job_queue_depth{language}` | B 主导准则 / C 主导准则 / D 辅助 |
| `codescalpel_graph_write_wait_duration_seconds{language}` | B/C 辅助准则 |
| `codescalpel_storage_s3_operation_duration_seconds{operation}` | A 辅助 / D 辅助 |
| `codescalpel_http_request_duration_seconds{method,path}` | A/B/C/D 辅助（P95 延迟） |
| `codescalpel_http_requests_total{status}` | A/B/C/D 辅助（错误率） |

## §2.4 关键 API 形态（α 任务 02 §2.3 复述，剧本调用所需）

```
POST /api/v1/projects/:id/upload-url       → 申请上传 URL
POST /api/v1/projects/:id/upload-complete  → 确认上传完成
POST /api/v1/projects/:id/analyze          → 触发分析（写 job 表）
GET  /api/v1/projects                      → 列出项目
GET  /api/v1/projects/:id/graph/catalog    → 图查询
```

剧本 A 走 upload 链路；B/C 走 analyze；D 走 mixed。

## §2.5 现状缺口（本任务全量负责）

| 缺口 | 状态 |
| --- | --- |
| `benchmarks/layer4_capacity/` 目录 | 不存在（已创建空目录） |
| 语料下载工装 | 无 |
| 4 个剧本 | 无 |
| 拐点检测脚本 | 无 |
| 准则阈值配置 | 无 |
| Layer 4 README | 无 |
| Makefile capacity-* targets | 无 |

## §2.6 工具依赖现状

| 工具 | 状态 | 用途 |
| --- | --- | --- |
| `git` / `bash` / `zip` | 系统已有 | fetch-corpus.sh |
| `k6` | 不确定本机是否装 | 剧本执行；README 说明 `brew install k6` / `apt install k6` |
| `python3` | 系统已有 | detect-knee.py（仅 stdlib，无 pip 依赖） |
| `make` | 系统已有 | Makefile 入口 |
| `curl` / `jq` | 系统通常已有 | README 中的辅助命令 |
