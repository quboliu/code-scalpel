# 05 交付总结与闭环

- Task ID: 202605301006-workbench-doc-stage1-mvp-hardening
- 日期: 2026-05-30
- 任务类型: A 级功能硬化；涉及公共 API 行为保护

## 变更说明

本轮完成 Stage 1 的第一个标准化缺口：保护 Workbench Doc 的系统草稿 collection，禁止用户经 Doc Collections 删除 `creation-drafts` collection 本体。

## 实施内容

- 新增共享常量 `models.CreationDraftsCollectionSlug`。
- `doccreation.CreationDraftsCollectionSlug` 保留，并指向共享常量，避免破坏既有调用。
- `doccollection.DeleteCollection` 在 service 层识别 `creation-drafts` slug 并返回 `ErrProtectedCollection`。
- `DeleteCollection` handler 将受保护错误映射为 `409 Conflict`。
- 新增 doccollection service 测试：受保护 collection 不删除；普通 collection 仍可删除。
- 回填 Stage 0 总矩阵，将 `creation-drafts` collection 保护项标记为已闭环。

## 验证结果

- `/usr/local/go/bin/go test ./pkg/api/doccollection ./pkg/api/doccreation` 通过。

## 风险与后续

- 本轮只保护 collection 本体，不禁止删除其中单个草稿文档；这符合 PRD“collection 本身受保护、内容可管理”的语义。
- Stage 1 仍未完成：manual-first 自动草稿创建、版本查看/对比运行验证、MVP 标准回归仍待继续。

## 闭环结论

本轮子目标已闭环。总目标和 Stage 1 整体仍未完成，继续推进下一项：manual-first 自动草稿创建语义校准。
