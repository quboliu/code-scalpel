# 现状分析

## 当前实现位置

`service_test.go` 当前在约 1481-1566 行包含：

- `TestListSourceDocumentsUsesAllReadableCollections`
- `seedSourceDocumentCollection`
- `seedSourceDocument`

相关 production 文件：

- `pkg/api/doccreation/source_documents.go`
- `pkg/api/doccreation/handler_sources.go`

## 关键路径

测试创建当前用户、他人用户、多个 Document collection 与 Document，再给共享 Document 添加 collaborator，最后调用 `svc.ListSourceDocuments(userID)`，验证：

- owned + collaborated readable Document 都会返回。
- archived 与不可读 Document 不返回。
- pinned 优先，然后按更新时间排序。
- Summary、WordCount、Tags 等元数据被正确返回。

## 已知问题

测试与专用 seed helper 混在综合 `service_test.go` 中；实现已经按 source 拆出，但测试 locality 仍落后。

## 影响上下游

本次只移动同 package 测试函数与 helper。`newDocCreationTestDB`、`normalizeTags` 等仍在 package 内可直接复用。

## 架构判断

`service_sources_test.go` 不是新 seam，只是让源 Document 选择器测试和对应 implementation 形成更清晰 locality。该文件删除后复杂度会回流到综合测试文件。
