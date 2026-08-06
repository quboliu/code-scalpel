# M1 S5 fork 统一设计

## 最终方案

1. `internal/bootstrap/assetcore/step06_fork_columns.go`
   - 使用 catalog/`PRAGMA` helper 判断列是否存在后执行 `ALTER TABLE ... RENAME COLUMN ...`，兼容 Postgres 与 sqlite 测试。
   - 为 `skills`、`document_templates` 添加 `forked_from_id uuid NULL`。
   - 更名前记录行数与旧列非空计数，更名后断言行数不变、新列非空计数不变。

2. 模型字段
   - Document：`ForkedFromID`、`ForkedFromVersionID`。
   - DiagramSet / DiagramTemplate / Routine / Skill / DocumentTemplate：统一 `ForkedFromID`。
   - JSON 字段同步使用 `forked_from_id` / `forked_from_version_id`。

3. fork 幂等 helper
   - 在 API service 共享位置放一个小 helper，检查同 owner + `forked_from_id` + 活跃状态，存在则返回包含副本 id 的明确错误。
   - 不引入 `pkg/assets`，避免抢 S6 边界。

4. 行为改造
   - DiagramSet、Document、DiagramParadigm 在创建副本前调用幂等检查。
   - Document market fork 补 `forked_from_version_id = source.published_revision_id`。
   - CopySkill 克隆时写 `forked_from_id = source skill id`，其他语义保持 private 到自己名下。
   - Routine service 增 `Fork(ctx, sourceID, ownerID)`：要求上游 public，复制 prompt、skills、schedule、参数，owner 为 fork 者，`enabled=false`，记血缘；handler 增 `POST /routines/:id/fork`。

## 验证方案

- 新增/更新 assetcore step06 测试：列更名、行数断言、非空数断言、增列幂等。
- fork 路径测试：DiagramSet、Document、DiagramParadigm 重复 fork 拒绝且错误含副本 id；血缘字段写入新列。
- CopySkill 测试：复制后 `forked_from_id` 指向源 skill。
- Routine service 测试：公开 Routine 可 fork，private 上游拒绝，重复 fork 拒绝，副本 disabled 且血缘正确。
- 全量执行：`GOCACHE=/tmp/go-build go build ./... && GOCACHE=/tmp/go-build go test ./...`。
- grep 清残留：指定旧字段名和 Routine `ForkedFrom`/`forked_from` 旧列残留。

## 回滚

无线上用户但 live 数据必须保留。若 step06 失败，事务回滚并中止启动；代码回滚可恢复旧模型与旧列名访问。迁移前生产仍需按 ADR 0019 做全量备份。
