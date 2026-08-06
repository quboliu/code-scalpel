# 02 现状分析

## 后端聚合 / 接入

- `pkg/api/space/service.go:ListMyFiles`（~1497）：count（baseQ）+ data（dataQ）两条查询聚合 owner 跨项目 markdown 文件，无 profile-card 排除。
- `pkg/api/space/service.go:PromoteFile`（~128）：校验 owner + file + markdown，无 profile-card 拒绝。
- `pkg/api/doccollection/service.go:CreateFromSpaceFile`：已幂等 get-or-create（task 202606050430）。

## 脏数据

实测 admin default collection：16 篇文档中 5 篇是已接入的画像卡（`source_space_item_id` 非空 + 标题 `profile-card.md/.en.md`）。Document 模型**无软删**（无 DeletedAt），删除为硬删；这些脏文档无 published/current revision、无绑定，硬删安全。

## 迁移范式

`internal/bootstrap/migrate_*.go` 定义 `func MigrateXxx(db *gorm.DB) error`，在 `cmd/server/main.go`（~250）顺序调用，失败 `os.Exit(1)`。

## 改造点

- ListMyFiles 两查询加 `name NOT IN (profile-card.md, profile-card.en.md)`。
- PromoteFile 加 profile-card 拒绝。
- 新增 `PurgeProfileCardDocuments` 迁移 + main.go 注册。
