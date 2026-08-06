# 02 现状分析

## 文档信息

- Task ID: 202605300428-doc-creation-draft-api
- 日期: 2026-05-30
- 执行人: Codex

## 当前实现位置

| 模块 | 文件 | 现状 |
| --- | --- | --- |
| 后端路由 | `pkg/api/doccreation/handler.go` | `/doc-creation/documents` 注册列表、创建、读取、更新、revisions、proposals |
| 后端服务 | `pkg/api/doccreation/service.go` | 草稿实际写入用户私有 `creation-drafts` collection |
| 前端 API | `web/app/src/lib/api.ts` | `api.docCreation.listDocuments/createDocument/getDocument/updateDocument/listRevisions/listProposals` |
| Workbench 页面 | `web/app/src/app/(dashboard)/workbench/doc/page.tsx` | 页面 UI 文案已多处使用“草稿”，但 API helper 仍叫 documents |

## 关键路径

1. 页面加载 `api.docCreation.listDocuments()` 获取创作草稿。
2. 用户创建草稿时调用 `api.docCreation.createDocument()`。
3. 页面根据草稿 id 调用 `getDocument/listRevisions/listProposals`。
4. 生成计划时，`target_document_id` 仍指向底层 `documents.id`，这是数据模型层语义，不在本轮改变。

## 已知问题

- API 路径 `/doc-creation/documents` 与正式文档集 API 的 `/document-collections/:id/documents` 容易混淆。
- 前端 helper 命名让调用者无法从代码层看出这是创作草稿。
- 后端已经有 `CreationDraftsCollectionSlug = "creation-drafts"`，说明领域语义本来就是 draft，只是 HTTP 表达未同步。

## 影响上下游

- 上游：Workbench Doc 页面和未来 agent 创作入口。
- 下游：proposal、revision、apply 逻辑继续使用同一个草稿 document id，不受影响。
- 兼容方：旧路径保留，避免现有脚本或调试调用失效。

## 结论

本轮应采用“新增 drafts 主路径 + 保留 documents 兼容别名 + 前端改主调用”的方式。这样能立即修正产品语义，同时避免一次性破坏旧调用方。
