# 交付总结与闭环

## 文档信息

- Task ID: 202605171130-capacity-discovery-observability
- 日期: 2026-05-17
- 级别: A 级

## 变更说明

### 改了什么

1. **`pkg/storage/s3/client.go`**：新增 `timeS3Op(op) func()` helper；10 个外部 S3 调用方法各加一行 `defer timeS3Op("...")()`；`Upload` 方法成功后追加一行 `S3BytesTransferred.WithLabelValues("upload").Add(...)`
2. **`deployments/grafana/dashboards/performance.json`**：追加 row 700 "队列状态" + panel 701 "Pending Jobs Over Time (按语言)"

### 为什么这么改

v2 设计 (`202605171045-capacity-discovery-design`) §3.5 列出"补 3 个新指标 + 3 个新面板"。本任务实际核查后发现：

- 3 个指标里 2 个已存在且已埋点；第 3 个（`S3OperationDuration`）已定义但**无人调用**
- 3 个面板里 2 个已存在；只缺 Pending Jobs

所以**真实工作量收敛为**：
- 补 S3 客户端的统一埋点（让 panel 503 不再空）
- 补 1 个 Pending Jobs 面板

### 改动了哪些文件

修改（2 个）：
- `pkg/storage/s3/client.go`
- `deployments/grafana/dashboards/performance.json`

新增（5 个，本任务文档）：
- `docs/change/202605171130-capacity-discovery-observability/01-requirements.md`
- `docs/change/202605171130-capacity-discovery-observability/02-current-state.md`
- `docs/change/202605171130-capacity-discovery-observability/03-design.md`
- `docs/change/202605171130-capacity-discovery-observability/04-verification.md`
- `docs/change/202605171130-capacity-discovery-observability/05-delivery.md`
- `docs/change/202605171130-capacity-discovery-observability/commands.md`

### 配置变更

无。

### 接口变更

无。复用现有指标 `S3OperationDuration` / `S3BytesTransferred`，label 名 `operation` / `direction` 与 metrics.go 现有定义完全匹配。

### 回滚预案

`git revert <commit>` 即可。两处修改均为纯加法（埋点 defer + JSON 末尾追加面板），无业务逻辑变化。

## 闭环验收

### 需求是否完成

✅ 完成（代码就绪 + 静态验证）。
⚠️ 症状级验证（在跑起的 server 上肉眼看 Grafana 三面板有数据）延到 β 阶段。

### 验收项逐条检查

| 编号 | 验收项 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | s3/client.go 全 9 外部调用方法埋点 | ✅ 10 处 defer | 04-verification §4.2 |
| 2 | `go build ./...` 通过 | ✅ | 04-verification §4.1 |
| 3 | 相关包测试不退化 | ✅ | 04-verification §4.3 + §4.4（flaky 排查） |
| 4 | Grafana JSON 合法 | ✅ | 04-verification §4.5 |
| 5 | panel 701 PromQL 引用真实指标 | ✅ | 04-verification §4.5 |

### 验证证据

- s3/client.go diff：`git diff pkg/storage/s3/client.go`
- 构建退出码：0
- 测试退出码（剔除 flaky）：0
- JSON 合法性：python json.tool 通过
- Pre-existing flaky 对照证据：04-verification §4.4 含 main / 改动后各 5 次跑测结果

### 遗留问题

1. **`pkg/agent` 测试 flaky**（与本任务无关）——`SQL logic error: no such table: card_decks` 偶发出现。建议开独立 task 排查 sqlite 测试迁移顺序或 model 注册问题
2. **症状级验证未做**——三个 Grafana 面板（203 / 503 / 701）有真实数据的端到端验证延到 β-6（smoke run 时一并核对）
3. **本任务无症状级证据，按 CLAUDE.md 调试纪律不应宣称"可发布"**——本文档表述为"代码已就绪，等待 β 阶段症状级验证"

### 上线建议

代码就绪可合入 main，但**不应在缺少症状级验证的情况下宣告该层观测"上线"**。完整上线判定需 β 阶段完成首轮 smoke 并在 Grafana 三面板看到真实数据。

### 后续待办

- **β-1 立即接续**：写测试工装任务（202605171200-capacity-discovery-scripts）的 01/02/03 文档
- β-6 smoke run 时显式核对 panel 203 / 503 / 701 数据
- 另开任务排查 `pkg/agent` flaky test
- 实施剧本 C 时，确认 panel 701 能按语言区分 pending 趋势
