# 03 方案设计

## 变更

1. `space/service.go`：包级 `profileCardFileNames = ["profile-card.md","profile-card.en.md"]` + `isProfileCardFileName(name)`。
   - `ListMyFiles`：baseQ + dataQ 各加 `.Where("[psi.]name NOT IN ?", profileCardFileNames)`。
   - `PromoteFile`：markdown 校验后加 `if isProfileCardFileName(item.Name) { return nil, ErrUnsupportedContent }`。
2. `internal/bootstrap/migrate_purge_profile_card_documents.go`：`PurgeProfileCardDocuments(db)` 硬删
   `DELETE FROM documents WHERE source_space_item_id IS NOT NULL AND title IN ('profile-card.md','profile-card.en.md')`，记录 RowsAffected；幂等（再跑 0 行）。
3. `cmd/server/main.go`：在 source_space_item 迁移后注册 `PurgeProfileCardDocuments`。

## 风险评估 / 回滚（P 级）

- **风险**：硬删数据。WHERE 双限定（source 非空 + 标题精确匹配）只命中接入的画像卡，不误伤用户手建文档（source 为 NULL）。这些行无 revision/绑定，无 FK 孤儿。
- **回滚**：代码 `git revert` + server 镜像回滚。已删数据不可逆，但属脏数据（误接入画像卡），删除即目标；如需保险可先快照 documents 表。
- **灰度**：本机单栈直接全量；生产建议先备份再发。
- **监控观察点**：迁移日志 `removed ... rows=N`；ListMyFiles 是否仍返回 profile-card（应 0）；promote profile-card 返回码（应 4xx）；documents 表 profile-card 接入行是否回升（应恒 0）。

## 验证

go build；server 重启看迁移日志；真实 API 验 ListMyFiles 排除 + promote 拒绝 + 脏行=0；live 页干净。
