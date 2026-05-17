# 部署与验证

## 文档信息

- Task ID: 202605171130-capacity-discovery-observability
- 日期: 2026-05-17

## §4.1 构建检查

```bash
go build ./...
```

- 结果：✅ exit 0
- `pkg/storage/s3` 单独构建：✅ `go build ./pkg/storage/s3/...` exit 0

## §4.2 S3 埋点完整性核查

```bash
grep -c "defer timeS3Op" pkg/storage/s3/client.go
```

- 期望 ≥ 9（02-current-state §2.3 列出 9 个外部调用面，`StatObject` 与 `ObjectExists` 共享 `stat` label）
- 实际 **10 处 defer + 1 处 doc 注释**（doc 注释里的 `defer timeS3Op("put")()` 用例字串也命中 grep）
- 10 处 defer 分布与设计一致：

| 行号 | 方法 | label |
| --- | --- | --- |
| 88 | EnsureBucket | make_bucket |
| 107 | BucketExists | bucket_exists |
| 113 | GetPresignedUploadURL | presign_put |
| 123 | GetPresignedDownloadURL | presign_get |
| 165 | ObjectExists | stat |
| 179 | StatObject | stat |
| 194 | Upload | put |
| 207 | Download | get |
| 217 | DownloadToFile | get_file |
| 227 | Delete | delete |

## §4.3 受影响包测试

```bash
go test ./pkg/storage/... ./pkg/worker/... ./pkg/metrics/... \
        ./pkg/analyzer/... ./pkg/rag/... ./pkg/api/middleware/... \
        ./pkg/graph/... ./tests/... -count=1
```

- 全部 `ok`，无 FAIL
- 涉及实际跑用例的包：`pkg/analyzer/golang`、`pkg/rag`、`tests/agent_evals`、`tests/e2e`、`tests/integration`
- 受 S3 client 直接影响的 `pkg/api/upload` 无测试文件，已在 02-current-state 标注

## §4.4 已知 Flaky：`pkg/agent`（与本任务无关）

**事实**：`pkg/agent` 测试 flaky，5 次中约 2-3 次报 `SQL logic error: no such table: card_decks`。

**调试纪律核对**：
- 假设 1：S3 埋点引入回归
- 验证：在 main 提交 b7bf557 上跑 5 次 `pkg/agent` 测试，结果 2/5 PASS（3/5 FAIL）；在本任务改动上跑 5 次，结果 3/5 PASS（2/5 FAIL）
- 结论：**本任务改动不是 flaky 的诱因，main 上同样 flaky，甚至比本任务版本更糟**

**问题归类**：上游存量缺陷，建议另开 task 排查（`pkg/agent` 的 sqlite 测试 DB 迁移顺序或 `card_decks` model 自动迁移条件问题）。本任务不修该 flaky，但写入文档为后续追溯留证据。

## §4.5 Grafana 面板验证

```bash
python3 -m json.tool < deployments/grafana/dashboards/performance.json > /dev/null
```

- 结果：JSON 合法
- 新增 panel 700 + 701（追加在文件末尾，原有 18 面板坐标不动）
- 701 的 PromQL 引用 `codescalpel_worker_job_queue_depth`，与 `pkg/metrics/metrics.go:96` 定义一致
- 总面板数：18 + 2 = 20

## §4.6 验收项核对（对应 01-requirements §验收标准）

| 编号 | 验收项 | 结果 |
| --- | --- | --- |
| 1 | s3/client.go 全 9 个外部调用方法均有 defer 计时 | ✅ 实际 10 处（02 说明 ObjectExists 与 StatObject 共用 `stat` label） |
| 2 | `go build ./...` 通过 | ✅ exit 0 |
| 3 | 相关包测试不退化 | ✅ 受影响包全 pass；`pkg/agent` flaky 已确认与本任务无关 |
| 4 | Grafana JSON 合法 | ✅ python json.tool 通过 |
| 5 | panel 701 PromQL 引用真实指标名 | ✅ `codescalpel_worker_job_queue_depth` 存在于 metrics.go:96 |

## §4.7 症状级验证（按 CLAUDE.md 调试纪律）

本任务的"症状"= 用户能在 Grafana 上看到 3 个面板（写槽 P95 / S3 操作延迟 / Pending Jobs over time）都有真实数据。**完整症状级验证需要把 server 跑起来 + 触发若干 S3 / job 操作 + 在 Grafana UI 上肉眼确认**——这部分**本任务暂未做**，需放到 β 阶段的 smoke run 一并验证（β-6）。

当前任务只完成了**代码就绪 + 静态验证**，未完成**症状级验证**。05-delivery 的"可发布"结论需相应保守表述。

## §4.8 阻塞点

无阻塞。代码就绪可合入，症状级验证延到 β 阶段。
