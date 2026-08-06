# 03 方案设计：全站 UI/UX 商业化精修（后端切片）

- **task-id**：202607162219-sitewide-uiux-premium

## 最终方案

1. 将 `observability_overview` 的 burst 从 `6` 提至 `12`，吸收两次连续整页水合；保持 `0.2 rps` 稳态限制和 `RateLimitByUserOrIP` 键策略不变。
2. 在 `EnsureIndexes` 增加幂等语句：`CREATE INDEX idx_entity_project IF NOT EXISTS FOR (n:Entity) ON (n.project_id)`，让仅按项目过滤的聚合查询使用单属性索引。

## 候选方案取舍

- 不选择放宽稳态 rps：会实质降低长期防滥用能力，且不是合法瞬时并发的根因。
- 不选择调用点绕过限流或缓存假数据：会掩盖共享桶容量模型错误。
- 不选择改写每条 Cypher：同类按项目过滤查询共享缺索引根因，索引是全局根本解。

## 风险与控制

- burst 增大可能容许更高瞬时请求量；上限仍为 12，且稳态限制不变。
- 在线建索引会短时消耗 Neo4j CPU/IO；使用 `IF NOT EXISTS` 保证重启幂等，并在低峰部署观察。

## 回滚、灰度与监控

- 回滚：burst 改回 `6`；执行 `DROP INDEX idx_entity_project IF EXISTS`。
- 灰度：先部署单实例，确认索引 online 与端点延迟后再扩实例；本任务已在 live 单栈完成验证。
- 监控：观察 observability 429 数、请求速率与 p95；观察 Neo4j 索引状态、CPU/IO、schema 端点 p95/p99。

## 验证方案

- `make gate` 作为提交前唯一质量门。
- 部署后用真实登录浏览器连续切换监控页面，检查 Network/console 429。
- 以真实 SCHEMA endpoint 量测端到端延迟，并用 `SHOW INDEXES` 确认索引 online。
