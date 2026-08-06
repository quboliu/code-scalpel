# 01 需求（跨仓任务，后端切片，P 级）— console-monitor-redesign

task-id：`202607050155-console-monitor-redesign`（前端主文档在 code-scalpel 同名目录）

用户诉求：/tack 与 /tasks「差、普通、乱」，要求信息丰富有图有表、可扩展（新增项/指标低成本）。grill 敲定：自研 SVG 图表套件 + 两 Overview 深改 + 后端加时序聚合。

后端切片：`GET /observability/timeseries?days=N`（默认 14，钳 7-60）——按天聚合 agent sessions（总量/失败/tokens）、analysis jobs（总量/失败）、routine runs（总量/失败）、generation runs。**series 以 key 寻址**（前端指标注册表按 key 消费），后续新增指标 = 追加 series，响应契约不破坏——这是扩展性设计的后端半边。实现为窗口内取行 + Go 分桶（SQL 方言零依赖、可单测）。挂 observability 既有限流（0.2 rps）。

P 级四件套：风险=窗口 60 天数据量上限（行级 select 仅 2-4 列，万级行毫秒级）+ 限流兜底；回滚=revert 单 commit（纯新增端点）；灰度=前端接入前零流量；监控=HTTP P99 按 path + 429 计数。
