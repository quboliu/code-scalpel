# TODO-061A 设计

## 方案

新增 `internal/testschema` 测试 helper：

- 提供 SQLite 下共享的 `projects` 表创建函数。
- 表结构包含 `models.Project` 当前写入所需列。
- 建表后用 GORM migrator 断言 sentinel 列存在。

迁移调用点：

- `internal/bootstrap` demo seed 测试。
- `pkg/artifact` conclusion memory 测试。
- `pkg/hooks` dispatcher 测试。

## 为什么不是只补三处 SQL

只补三处 SQL 会让字段知识继续散落。共享 helper 把 `projects` 测试 schema 的 Interface 收敛到一个 seam，后续漂移会在 helper 的列断言处失败，Locality 更好。

## 风险

- SQLite 测试 schema 仍不是完整 Postgres schema replay；它只解决单元测试的模型列漂移。
- TODO-061 全量还需要后续切片：生产 AutoMigrate 退场、fresh/existing DB replay CI、半态恢复手册。
