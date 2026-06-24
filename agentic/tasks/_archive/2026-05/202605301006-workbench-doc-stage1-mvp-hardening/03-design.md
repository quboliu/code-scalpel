# 03 方案设计

## 文档信息

- Task ID: 202605301006-workbench-doc-stage1-mvp-hardening
- 日期: 2026-05-30

## 方案

1. 在 `internal/models` 新增共享常量 `CreationDraftsCollectionSlug = "creation-drafts"`。
2. `pkg/api/doccreation` 保留原 exported 常量名，但改为引用 `models.CreationDraftsCollectionSlug`，避免破坏既有调用。
3. `pkg/api/doccollection` 新增 `ErrProtectedCollection`。
4. `DeleteCollection` 查到 collection 后，如 slug 为 `models.CreationDraftsCollectionSlug`，直接返回 `ErrProtectedCollection`，不进入删除事务。
5. `DeleteCollection` handler 将该错误映射为 `409 Conflict`。
6. 新增 service 测试覆盖 protected collection 不删除、普通 collection 仍删除。

## 兼容性

- `/doc-creation` API 不变。
- 普通 document collection 删除行为不变。
- `doccreation.CreationDraftsCollectionSlug` 对现有包保持可用。

## 风险

- 如果用户历史上手动创建了 slug 为 `creation-drafts` 的 collection，该 collection 也会被保护。由于 slug 是 per-owner unique 且该 slug 已被 PRD 定义为系统草稿集合，这是符合目标语义的。

## 验证方案

- 运行 `/usr/local/go/bin/go test ./pkg/api/doccollection ./pkg/api/doccreation`。
- 如环境限制导致失败，在 `04-verification.md` 记录失败原因和影响范围。
