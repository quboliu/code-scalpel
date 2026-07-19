# 05 交付总结：全站 UI/UX 商业化精修（后端切片）

- **task-id**：202607162219-sitewide-uiux-premium
- **状态**：实现、部署与症状级验收已闭环；本轮执行 commit 与 push。

## 交付内容

- observability 共享限流桶 burst `6 → 12`，修复合法连续导航被误伤的 429；稳态 `0.2 rps` 防滥用保护保持不变。
- `EnsureIndexes` 固化 `Entity.project_id` 单属性索引，解决大型图库按项目聚合全扫问题。

## 兼容性与功能保持

API 契约、鉴权、响应、查询语义与数据内容均不变。索引创建幂等，旧部署可平滑升级。

## 回滚

将 burst 恢复为 `6`，并按需执行 `DROP INDEX idx_entity_project IF EXISTS`；回滚不涉及业务数据迁移。
