# 需求分析：容量发现观测打底（α 阶段）

## 文档信息

- Task ID: 202605171130-capacity-discovery-observability
- 日期: 2026-05-17
- 级别: A 级
- 关联设计: `docs/change/202605171045-capacity-discovery-design/03-design.md` §3.5
- 上游任务: 202605171045-capacity-discovery-design（v2 设计）
- 下游任务: 202605171200-capacity-discovery-scripts（β 测试工装）

## 需求背景

v2 设计 §3.5 列出容量探测要补的 3 个 Grafana 面板（Pending Jobs / Advisory Lock Wait / MinIO PUT Latency），并声明依赖 3 个"新增"指标。本阶段实际核查后发现：

| 指标 | v2 说"新增" | 实际状态 |
| --- | --- | --- |
| Pending Jobs 队列长度 | 新增 `pending_jobs` | 已存在 `codescalpel_worker_job_queue_depth{language}`，已在 `pkg/worker/worker.go:381` 周期性更新 |
| Advisory Lock 等待时间 | 新增 `advisory_lock_wait_seconds` | 已存在 `codescalpel_graph_write_wait_duration_seconds{language}`，已在 `pkg/worker/worker.go:594` 埋点 |
| MinIO 操作延迟 | 新增 `minio_put_duration_seconds` | 已存在 `codescalpel_storage_s3_operation_duration_seconds{operation}`，**定义了但无调用方** |

同样核查 Grafana dashboard：

| 面板 | v2 说"新增" | 实际状态 |
| --- | --- | --- |
| Advisory Lock 等待 | 新增 | 已存在 panel 203 "写槽竞争 P95" |
| MinIO 操作延迟 | 新增 | 已存在 panel 503 "S3 操作延迟"，但因指标无人埋点而显示空 |
| Pending Jobs 趋势 | 新增 | **真实缺失** |

## 目标

回应 v2 §3.5 三个面板的实际差距，最小代码改动：

1. 给 `pkg/storage/s3/client.go` 统一加 S3 操作时延埋点，让现有 `S3OperationDuration` 指标真正发射，使 panel 503 不再空
2. 给 Grafana dashboard 增 1 个 "Pending Jobs Over Time" 面板（id 预留 204，归入"分析管线性能" row）
3. 同步纠正 v2 设计的事实错误，写入本任务 02-current-state，作为给下游 β 任务的输入

## 非目标

- 不新增任何 Prometheus 指标（全部复用现有）
- 不动业务逻辑，只加埋点 + 面板
- 不实施 β 阶段的剧本/语料/Makefile

## 输入输出

输入：
- v2 设计 §3.5（面板要求）
- 现有 `pkg/metrics/metrics.go`、`pkg/storage/s3/client.go`、`performance.json` 实际状态

输出：
- `pkg/storage/s3/client.go` 修改（每个 S3 操作 defer 计时）
- `deployments/grafana/dashboards/performance.json` 修改（追加 panel 204）
- 本任务 5 件套 + commands.md

## 影响范围

| 文件 | 类型 | 风险 |
| --- | --- | --- |
| `pkg/storage/s3/client.go` | 修改 | 纯加法（defer 计时），不改业务路径，低风险 |
| `deployments/grafana/dashboards/performance.json` | 修改 | 纯加面板，不动现有面板 |
| `pkg/metrics/metrics.go` | 不动 | 复用现有 `S3OperationDuration` / `JobQueueDepth` / `GraphWriteWaitDuration` |
| `pkg/api/upload/handler.go` | 不动 | v2 设计原指此处埋点，实际正确位置是 s3/client.go |
| `pkg/worker/worker.go` | 不动 | 两个 worker 指标已经在埋 |

## 约束条件

- 不引入新依赖（time 已是标准库）
- 埋点必须包裹**所有**外部 S3 调用路径，不能漏（漏一个 panel 会显示偏低延迟，误导容量结论）
- Grafana 新面板的 gridPos 必须不与现有面板重叠

## 风险点

1. **埋点漏掉**：如果遗漏某个 S3 操作（如 `MakeBucket`、`PresignedPutObject` 等），那个操作的延迟不会进 panel 503，造成观测盲点。已在 §3.3 列全 9 个方法
2. **operation label 命名**：label 值需稳定，否则 PromQL 失效。本任务采用 `stat / put / get / get_file / delete / make_bucket / bucket_exists / presign_put / presign_get` 九值
3. **panel id 冲突**：现有 panel id 范围 100-602，新增 id 204（在"分析管线性能" row 内空位）

## 验收标准

| 编号 | 验收项 | 判定方法 |
| --- | --- | --- |
| 1 | s3/client.go 全 9 个外部调用方法均有 defer 计时 | `grep -c "timeS3Op\|S3OperationDuration" pkg/storage/s3/client.go` |
| 2 | `go build ./...` 通过 | shell 退出码 0 |
| 3 | `go test ./pkg/storage/... ./pkg/worker/... ./pkg/metrics/...` 通过 | shell 退出码 0 |
| 4 | Grafana JSON 合法 | `python -m json.tool < performance.json > /dev/null` |
| 5 | 新 panel 204 PromQL 引用真实指标名 `codescalpel_worker_job_queue_depth` | grep 验证 |
