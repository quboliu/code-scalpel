# 02 现状分析

## 文档信息

- Task ID: 202605301006-workbench-doc-stage1-mvp-hardening
- 日期: 2026-05-30

## 当前实现位置

- `pkg/api/doccreation/service.go` 定义 `CreationDraftsCollectionSlug = "creation-drafts"`，并用它确保用户草稿集合。
- `pkg/api/doccollection/service.go` 的 `DeleteCollection` 在确认 owner 后直接删除 collection 下文档并删除 collection 本体。
- `pkg/api/doccollection/handler.go` 对删除错误只区分 not found 和 internal error。
- `internal/models/document_collection.go` 当前没有系统 collection slug 常量。

## 当前问题

PRD 要求 `创作草稿` 对用户可见、可管理，但 collection 本体应受保护。当前删除路径没有识别 `creation-drafts`，用户可经 Doc Collections 删除该 collection，破坏 Workbench Doc 默认落点，下一次 Doc Creation 可能重新创建 collection，但历史草稿文档会随删除级联丢失。

## 可复用能力

- `DeleteCollection` 已集中处理 collection 删除，适合在 service 层做防护。
- handler 已有 error mapping，可新增受保护错误映射为 `409 Conflict`。
- 项目已有 `github.com/glebarez/sqlite` 用于 service 级测试。

## 结论

应在业务 service 层加保护，而不是只在前端隐藏删除按钮。为避免 `doccollection` 与 `doccreation` 互相 import，系统 slug 常量应上移到 `internal/models`。
