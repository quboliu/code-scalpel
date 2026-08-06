# 03-design

任务：`202605301205-workbench-doc-stage8-collaboration-permissions`
级别：P。

## 方案

### 后端

- 新增 collaborator DTO/API：
  - `GET /doc-creation/drafts/:id/collaborators`
  - `POST /doc-creation/drafts/:id/collaborators`
  - `DELETE /doc-creation/drafts/:id/collaborators/:userId`
- service 新增权限 helper：
  - owner：collection owner。
  - read：owner 或任意 collaborator role。
  - edit：owner 或 `editor` / `owner` collaborator。
- 替换 doccreation 内关键路径：
  - get/list/revisions/proposals/trace 使用 read。
  - update/recover/fork/publish/create plan target/generate/apply/reject 使用 edit。
  - collaborator 管理只允许 owner。
- `ListDocuments` 返回 owner drafts + shared drafts，并去重。

### 前端

- Workbench Doc trace/side panel 增加 collaborator 管理区域。
- 输入 user id + role，owner 可添加；所有有 read 权限者可查看 collaborator 列表。

### 验证

- Go tests 覆盖 viewer read-only、editor update、non-collaborator denied。
- Stage 8 smoke 注册 owner/viewer/editor，验证分享、读写权限。
