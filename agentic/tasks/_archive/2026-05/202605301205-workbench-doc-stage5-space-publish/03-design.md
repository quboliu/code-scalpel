# 03 方案设计

## API

新增：

```text
POST /api/v1/doc-creation/drafts/:id/publish
```

请求：

```json
{
  "project_id": "...",
  "path": "docs/design.md",
  "revision_id": "...",
  "proposal_id": "...",
  "visibility": "project",
  "overwrite": false
}
```

响应：

- document
- document revision
- space item
- space revision

## 后端实现

- `doccreation.Service` 注入 Space publisher。
- 根据 document ownership 校验 draft。
- 根据 revision/proposal 校验来源链路。
- 生成 provenance metadata：
  - `source = workbench_doc`
  - `document_id`
  - `document_revision_id`
  - `proposal_id`
  - `agent_session_id`
  - `published_at`
- 调用 Space service 的 generated markdown publish 方法。

## Space service 方法

新增 `PublishGeneratedMarkdown`：

- 沿用项目写权限校验。
- 自动创建父目录。
- 新建或覆盖 markdown file。
- 写 `source_kind = generated`、`source_session_id`、metadata。
- 创建 Space revision。

## 前端

- 在 Workbench Doc 右栏加入基础发布表单：
  - project id
  - path
  - overwrite
- 默认 path 根据文档标题生成 `docs/<title>.md`。

## 验证方案

- `go test ./pkg/api/doccreation ./pkg/api/space`
- `cd web/app && npx -y tsc --project tsconfig.json --noEmit`
- API/browser smoke。
