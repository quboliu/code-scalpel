# 现状分析

## 文档信息

- Task ID: 202605171130-capacity-discovery-observability
- 日期: 2026-05-17

## §2.1 指标实际清单（核查 `pkg/metrics/metrics.go` 全文 + grep 调用方）

| v2 设计声称需新增 | 实际指标名 | 定义位置 | 埋点位置 | 状态 |
| --- | --- | --- | --- | --- |
| pending_jobs | `codescalpel_worker_job_queue_depth{language}` | `pkg/metrics/metrics.go:96` | `pkg/worker/worker.go:381`（reconcilePool 每 5s 调用） | ✅ 已工作 |
| advisory_lock_wait_seconds | `codescalpel_graph_write_wait_duration_seconds{language}` | `pkg/metrics/metrics.go:234` | `pkg/worker/worker.go:594`（Acquire 后 Observe） | ✅ 已工作 |
| minio_put_duration_seconds | `codescalpel_storage_s3_operation_duration_seconds{operation}` | `pkg/metrics/metrics.go:294` | **无调用方**（grep `S3OperationDuration` 仅命中 metrics.go 自身） | ❌ 指标存在但永远不发射 |

## §2.2 Grafana 面板实际清单

`deployments/grafana/dashboards/performance.json` 现有 18 个面板，按 row 分组：

| Row | 面板 ID | 标题 |
| --- | --- | --- |
| 100 分析管线性能 | 101 / 102 / 103 | 分析阶段耗时 / Job 吞吐量 / Worker 利用率 |
| 200 图写入性能 | 201 / 202 / **203** | Nodes/sec / Edges/sec / **写槽竞争 P95（GraphWriteWait）** |
| 300 API 延迟 | 301 / 302 / 303 | HTTP P95 / 在途请求数 / 限流 QPS |
| 400 Agent 性能 | 401 / 402 / 403 | Session / 工具调用 / Token |
| 500 缓存与存储 | 501 / 502 / **503** | Graph 缓存命中率 / Insights 构建 / **S3 操作延迟（S3OperationDuration）** |
| 600 分析结果规模 | 601 / 602 | 结果大小 / Job 处理延迟 |

**结论**：v2 §3.5 列出的 3 个"新面板"中，2 个已经存在（203 / 503）。Pending Jobs 趋势是真实缺口，需要补一个面板。Panel 503 因 §2.1 中 S3OperationDuration 没人埋点而长期空白；本任务补埋点后该面板会自动开始展示数据。

## §2.3 S3 客户端调用面（`pkg/storage/s3/client.go` 全文核查）

外部库调用面共 **9 个方法**（每个都触达 minio-go 真实 RPC，是埋点目标）：

| 方法 | 行号 | 底层调用 | 建议 operation label |
| --- | --- | --- | --- |
| `GetPresignedUploadURL` | 101 | `PresignedPutObject` | `presign_put` |
| `GetPresignedDownloadURL` | 111 | `PresignedGetObject` | `presign_get` |
| `EnsureBucket` | 77（含 BucketExists 和 MakeBucket） | `BucketExists` + `MakeBucket` | `make_bucket`（合并） |
| `BucketExists` | 95 | `BucketExists` | `bucket_exists` |
| `ObjectExists` | 150 | `StatObject` | `stat` |
| `StatObject` | 163 | `StatObject` | `stat`（与 ObjectExists 共享 label） |
| `Upload` | 177 | `PutObject` | `put` |
| `Download` | 188 | `GetObject` | `get` |
| `DownloadToFile` | 197 | `FGetObject` | `get_file` |
| `Delete` | 206 | `RemoveObject` | `delete` |

非外部调用面（不必埋点）：
- `NewClient` / `parseEndpoint` / `Bucket` / `Generate*Path` 系列：纯本地构造或字符串拼接

## §2.4 已有埋点风格参考（用于保持一致性）

`pkg/worker/worker.go:594` 示例：

```go
waitSeconds := time.Since(waitStarted).Seconds()
metrics.GraphWriteWaitDuration.WithLabelValues(w.language).Observe(waitSeconds)
```

写法直白，无 helper 包装。本任务的 s3/client.go 由于有 9 个埋点位置，**值得抽一个 helper** 减少重复，但 helper 仅限本包内部，不外露。

## §2.5 v2 设计偏差总结（供 β 阶段参考）

| v2 设计 §3.5 | 偏差 | 修正 |
| --- | --- | --- |
| "新增 `codescalpel_pending_jobs{language}`" | 实际已存在，名为 `_worker_job_queue_depth` | β 阶段的剧本 PromQL 用实际指标名 |
| "新增 `codescalpel_advisory_lock_wait_seconds`" | 实际已存在，名为 `_graph_write_wait_duration_seconds` | 同上 |
| "新增 `codescalpel_minio_put_duration_seconds`" | 实际已存在，名为 `_storage_s3_operation_duration_seconds`；本 α 任务补埋点 | β 阶段 PromQL 用实际指标名，并按 `operation` label 过滤 |
| "埋点位置：upload/handler.go" | 实际正确位置是 storage/s3/client.go（架构是 presigned URL 直传） | 本 α 任务已修正 |
| "新增 3 个 Grafana 面板" | 实际只缺 1 个（Pending Jobs），其它 2 个已存在 | 本 α 任务只补 1 个 |
