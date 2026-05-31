# 01 需求分析

## 文档信息

- Task ID: 202605300428-doc-creation-draft-api
- 日期: 2026-05-30
- 任务类型: P 级公共 API 语义调整

## 背景

用户在前序讨论中明确指出，Doc Creation API 名字需要和正式 `documents` 做区分。目前 Workbench Doc 的草稿接口使用 `/doc-creation/documents`，容易和 `/document-collections/:id/documents` 的发布后文档混淆。产品语义上，Workbench Doc 内部产物应先是创作草稿，发布或沉淀后才进入文档集。

## 目标

- 新增 `/doc-creation/drafts` 作为 Workbench Doc 草稿的主 API 路径。
- 前端 `/workbench/doc` 改走新 drafts API helper。
- 保留旧 `/doc-creation/documents` 路径作为兼容别名，避免已存在调用立即失效。
- 不改变数据库结构、权限语义、草稿集合和 proposal / plan 业务逻辑。

## 非目标

- 本轮不做草稿发布到 `/doc-collections` 的能力。
- 本轮不重命名数据库表或底层 `documents` 模型。
- 本轮不删除旧 `/doc-creation/documents` 兼容路径。

## 输入输出

- 输入：当前 doccreation handler、前端 API helper、Workbench Doc 页面调用。
- 输出：新增 drafts 路由、前端主调用改名、兼容路径保持可用。

## 影响范围

- 后端：`pkg/api/doccreation/handler.go`
- 前端：`web/app/src/lib/api.ts`、`web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- 验证：doccreation Go 测试、前端窄范围类型检查、HTTP 冒烟。

## 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 新旧路径响应结构不一致 | 前端调用失败 | 新 drafts helper 明确读取新 key；旧路径保留原 key |
| 旧调用方依赖 `/doc-creation/documents` | 兼容性破坏 | 旧路径继续注册到同一业务 handler |
| 命名只改前端不改后端 | 产品语义仍混乱 | 后端路由和前端 helper 同步改为 drafts |

## 验收标准

- `GET /doc-creation/drafts` 可返回草稿列表。
- `POST /doc-creation/drafts` 可创建草稿。
- `GET/PATCH /doc-creation/drafts/:id`、`/revisions`、`/proposals` 可用。
- `/workbench/doc` 页面通过新 helper 完成创建草稿、生成计划、生成 proposal。
- 旧 `/doc-creation/documents` 路径仍可用。
