# 03 方案设计

## 文档信息

- Task ID: 202605300428-doc-creation-draft-api
- 日期: 2026-05-30
- 执行人: Codex

## 候选方案

| 方案 | 内容 | 优点 | 缺点 |
| --- | --- | --- | --- |
| A | 直接把 `/doc-creation/documents` 改成 `/doc-creation/drafts` 并删除旧路径 | 命名最干净 | 破坏旧调用方，风险高 |
| B | 新增 `/doc-creation/drafts`，旧 `/documents` 保留兼容 | 语义清晰且兼容 | handler 中需要维护别名 |
| C | 只改前端 helper 名称，不改后端路径 | 改动最小 | API 语义问题仍存在 |

## 最终方案

选择 B。

## 变更点

### 后端

- 在 `RegisterRoutes` 中注册 `/doc-creation/drafts` 主路径：
  - `GET /drafts`
  - `POST /drafts`
  - `GET /drafts/:id`
  - `PATCH /drafts/:id`
  - `GET /drafts/:id/revisions`
  - `GET /drafts/:id/proposals`
- 旧 `/doc-creation/documents` 路径继续注册到同一 handler。
- 新路径列表响应使用 `drafts` key；旧路径列表响应继续使用 `documents` key。

### 前端

- `api.docCreation` 新增 drafts 命名 helper：
  - `listDrafts`
  - `createDraft`
  - `getDraft`
  - `updateDraft`
  - `listDraftRevisions`
  - `listDraftProposals`
- 保留旧 helper 作为兼容 wrapper。
- `/workbench/doc` 改用 drafts helper，并将列表读取从 `documents` key 改为 `drafts` key。

## 接口兼容性

- 新主路径：`/doc-creation/drafts`
- 旧兼容路径：`/doc-creation/documents`
- 不修改 plan/proposal/revision 的字段名，因为这些字段引用底层持久化 document id，属于数据模型层。

## 风险评估

- 风险等级：P 级，原因是新增公共 API 路径并调整前端调用。
- 主要风险是新旧路径行为不一致。通过共享同一业务方法和 HTTP 冒烟验证降低风险。
- 不涉及数据库 schema、鉴权、生产配置或部署脚本。

## 回滚方案

- 回退 `pkg/api/doccreation/handler.go` 中 drafts 路由新增。
- 回退 `web/app/src/lib/api.ts` 和 `/workbench/doc/page.tsx` 的 drafts helper 调用。
- 因未改数据库，回滚无需数据迁移。

## 灰度 / 分批发布建议

- 先发布兼容双路径版本。
- 观察前端和 API 日志确认 `/doc-creation/drafts` 正常使用。
- 旧 `/doc-creation/documents` 可在后续版本加 deprecation 记录，再决定是否删除。

## 监控观察点

- `/api/v1/doc-creation/drafts` 2xx / 4xx / 5xx 比例。
- `/api/v1/doc-creation/documents` 旧路径调用量。
- Workbench Doc 页面创建草稿和加载草稿列表是否报错。

## 验证方案

- `go test ./pkg/api/doccreation`
- 前端窄范围 TypeScript 检查。
- 启动本地后端和前端，用 Puppeteer 验证 `/workbench/doc` 创建草稿与生成 proposal。
- 用登录态 HTTP 请求验证新旧列表路径均可访问。
