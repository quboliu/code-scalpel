# agy 代码评审与采纳分析

## 文档信息

- Task ID: 202605221001-profile-card-generation-recovery
- 日期: 2026-05-22
- 评审对象: Profile Card 修复实际代码 diff
- 评审工具: 本机 `agy --print`

## 评审结论摘要

`agy` 对实际代码 diff 提出 3 个必须修改项和 3 个可接受风险。3 个必须修改项判断合理，已在当前工作区修正并重新验证。

## 必须修改项处理

| 序号 | 问题 | 判断 | 处理结果 |
| --- | --- | --- | --- |
| 1 | `collectProfileCardSummary` 把所有 Profile Card job 加载到 Go 内存中统计，存在 O(N) 性能风险 | 合理 | 已改为数据库 `GROUP BY` 和 `COUNT` 聚合，避免全量加载 |
| 2 | `RecoverStale` 独立扫描 `agent_sessions.updated_at`，可能误杀仍有健康 Profile Card job 心跳的长周期 LLM session | 合理 | 已用子查询排除仍有关联 active 且 heartbeat 新鲜的 Profile Card job session，并增加回归测试 |
| 3 | `recoverProfilePanic` 未被调用，自动触发 listener goroutine 缺少 panic 防护 | 合理 | 已移除死代码，并在 `subscribeProfileCardGeneration` 的 listener 与 callback 上增加 `defer recover()` |

## 可接受风险处理

| 序号 | 风险 | 判断 | 处理 |
| --- | --- | --- | --- |
| 1 | SQLite 单测没有覆盖 PostgreSQL 部分唯一索引 | 可接受 | 当前测试覆盖协调服务行为；真实索引通过启动迁移创建。后续可加 PostgreSQL 集成测试 |
| 2 | 写权限仍按 owner 判断 | 可接受 | 当前项目权限模型就是单 owner；未来团队权限上线时再抽项目写权限 helper |
| 3 | Handler 侧未截断 limit | 可接受 | Service 已限制默认 50、最大 100；Handler 层可后续补充，不影响安全性 |

## 额外验证

采纳代码评审意见后，已重新执行：

- `/usr/local/go/bin/gofmt`
- `/usr/local/go/bin/go test ./pkg/api/profilecard ./pkg/api/observability ./pkg/api ./...`

验证结果：通过。

## 结论

`agy` 的代码评审意见合理且已落实。当前代码相比初版更符合“健壮、可恢复、可观测”的要求，尤其避免了 `/tasks` 数据量增长后的内存瓶颈，以及恢复扫描误杀仍在健康生成的 Profile Card session。
