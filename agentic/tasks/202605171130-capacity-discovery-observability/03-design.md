# 方案设计

## 文档信息

- Task ID: 202605171130-capacity-discovery-observability
- 日期: 2026-05-17

## §3.1 总体方案

两件事，互相独立：

1. **S3 客户端统一埋点**：在 `pkg/storage/s3/client.go` 抽一个本包私有 helper `timeS3Op(operation string) func()`，在 9 个外部调用方法首行各加一句 `defer timeS3Op("xxx")()`
2. **Grafana 新面板**：在 `performance.json` 的"分析管线性能" row（100）末尾追加 panel 204 "Pending Jobs Over Time"

## §3.2 候选方案对比

### 埋点风格

| 方案 | 优点 | 缺点 | 选择 |
| --- | --- | --- | --- |
| 每个方法手写 `start := time.Now(); defer ...` | 风格与 worker.go:594 完全一致 | 9 处重复 5 行模板，易出错 | ❌ |
| **抽 helper `timeS3Op(op) func()`，单行 defer 调用** | 单行接入，DRY，错误率低 | 多一个内部函数；调用形态 `defer fn()()` 略不直觉 | ✅ |
| AOP/interceptor 包装整个 client | 完全无侵入 | 需要包装 minio.Client 所有方法，过度工程 | ❌ |

### Operation label 粒度

| 方案 | 选择 |
| --- | --- |
| 单一 `s3_op` label，全部归一 | ❌ 失去定位能力 |
| **按 9 个方法分类**（stat / put / get / get_file / delete / make_bucket / bucket_exists / presign_put / presign_get） | ✅ 已含 OPS 类型与延迟特性差异 |
| 按 HTTP verb 分类（PUT / GET / DELETE 等） | ❌ 颗粒太粗，stat 和 get 都是 GET 但延迟特性不同 |

label 命名遵循 metrics.go 既有风格（snake_case，单数）。

### Grafana 面板风格

参考已有 panel 102（Job 吞吐量），同 row 同色系；面板尺寸保持 8×8。

## §3.3 变更点详细设计

### 变更 1：`pkg/storage/s3/client.go` — 添加 helper + 9 处 defer

新增 helper（放在 import 之后、类型定义之前）：

```go
func timeS3Op(op string) func() {
    start := time.Now()
    return func() {
        metrics.S3OperationDuration.WithLabelValues(op).Observe(time.Since(start).Seconds())
    }
}
```

每个外部调用方法首行加 `defer timeS3Op("op")()`，对应表（02-current-state §2.3）。

`Upload` 方法额外加成功后的字节统计（复用已有 `S3BytesTransferred`）：

```go
func (c *Client) Upload(ctx context.Context, objectKey string, reader io.Reader, size int64, contentType string) error {
    defer timeS3Op("put")()
    _, err := c.client.PutObject(ctx, c.bucket, objectKey, reader, size, minio.PutObjectOptions{ContentType: contentType})
    if err != nil {
        return fmt.Errorf("failed to upload object: %w", err)
    }
    metrics.S3BytesTransferred.WithLabelValues("upload").Add(float64(size))
    return nil
}
```

新增 import：`"github.com/quboliu/code-scalpel/backend/pkg/metrics"`（其它文件已用此路径）。

### 变更 2：`deployments/grafana/dashboards/performance.json` — 追加 panel 204

panel 204 应紧贴 panel 103（Worker 利用率）右侧的下一行。但 row 100 已被三个 8×8 面板填满（y=1, h=8），需要往下找空位：

实际方案：放到 panel 102 / 103 同一行下方一行（y=9），但 row 200 也在 y=9 起。所以新面板**横跨整个屏幕宽度 24，放到 row 100 下方但 row 200 上方需要插入新 y 坐标**。简化方案：放到 row 200 的下方（y=18 之后）会与 panel 201 冲突。

**最终方案**：把 panel 204 放在 row 200 内部，紧贴 panel 203 之后的下一格——但 row 200 现已有 201/202/203 占满 y=10 一行。最干净的做法是**新开一个 y=18 行 panel 204**，但 row 200 区块在视觉上以"图写入性能"为主题。

考虑到"Pending Jobs"主题更贴近"分析管线性能"（row 100），最干净做法：

- 增加 panel id 204
- gridPos: `{h: 8, w: 24, x: 0, y: 9}` —— 横跨一整行，插在 row 100（y=0-8）与 row 200（y=9）之间
- 实施时把 row 200 及后续所有面板的 y 坐标 +9，避免重叠

为避免大改坐标，**改采更简方案**：把 panel 204 追加到 dashboard 末尾（panel 602 之后），归入新建的 row 700 "队列状态"。这是纯加法，0 风险。

最终 JSON 片段：

```json
{
  "collapsed": false,
  "gridPos": { "h": 1, "w": 24, "x": 0, "y": 55 },
  "id": 700,
  "title": "队列状态",
  "type": "row"
},
{
  "datasource": { "type": "prometheus", "uid": "prometheus" },
  "fieldConfig": { "defaults": { "unit": "short" } },
  "gridPos": { "h": 8, "w": 24, "x": 0, "y": 56 },
  "id": 701,
  "title": "Pending Jobs Over Time (按语言)",
  "type": "timeseries",
  "targets": [
    {
      "expr": "sum by (language) (codescalpel_worker_job_queue_depth)",
      "legendFormat": "{{language}}"
    }
  ]
}
```

> 备注：原计划 id 204 与原设计一致；实际为避免坐标重排改用 id 700/701（沿用"row 整百 + 子面板个位"的现有命名约定）。

## §3.4 兼容性影响

- 现有 metric `S3OperationDuration` 是 promauto 注册的 Histogram，已被 Prometheus 抓取多时（值始终为 0），新埋点开始后**指标数据接续，无重启 / 重命名 / 兼容问题**
- panel 503 "S3 操作延迟" 此前显示空，本任务后开始有真实数据，**不算行为变更**
- 新增 panel 701 是纯加法

## §3.5 回滚方案

`git revert` 单 commit 即可。两处变更均为纯加法。

## §3.6 验证方案

| 验证项 | 方法 |
| --- | --- |
| s3/client.go 编译通过 | `go build ./pkg/storage/s3/...` |
| 全仓库编译通过 | `go build ./...` |
| 相关包测试不退化 | `go test ./pkg/storage/... ./pkg/worker/... ./pkg/metrics/...` |
| 9 处埋点齐 | `grep -c "defer timeS3Op" pkg/storage/s3/client.go` 应为 9 |
| Grafana JSON 合法 | `python3 -m json.tool < performance.json > /dev/null` |
| panel 701 PromQL 指标名真实 | grep `codescalpel_worker_job_queue_depth` 在 metrics.go 中存在 |

详见 `04-verification.md`。
