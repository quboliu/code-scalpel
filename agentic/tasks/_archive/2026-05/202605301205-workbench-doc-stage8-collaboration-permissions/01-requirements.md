# 01-requirements

任务：`202605301205-workbench-doc-stage8-collaboration-permissions`
级别：P（鉴权/权限边界）。

## 背景

PRD 已预留 `document_collaborators`，但当前 Doc Creation 仍是 owner-only。Stage 8 需要让文档级 collaborator 参与编辑，同时不引入完整评论线程或多人实时协同。

## 目标

- owner 可管理 Workbench Doc draft 的 collaborators。
- collaborator 角色采用既有模型：`viewer`、`commenter`、`editor`、`owner`。
- `viewer/commenter` 可读文档、revisions、proposals、trace。
- `editor/owner` 可更新文档、创建 plan、生成 proposal、apply/reject proposal。
- collaborator 可在 Workbench Doc 列表看到被分享文档。
- 前端提供轻量 collaborator 面板，owner 可输入 user id + role 分享。

## 非目标

- 不实现邀请邮件、按 email 查用户、评论线程、多人实时协同。
- 不改变 `/doc-collections` 的通用文档资产权限；本阶段只覆盖 `/doc-creation`。

## 高风险评估

- 鉴权风险：错误放宽 owner-only 可能导致越权读写。缓解：只在 doccreation service 引入明确 read/edit/owner helper，并补 owner-only / collaborator tests。
- 兼容风险：现有 owner-only 行为不能退化。缓解：owner 路径继续通过 collection owner 判断。
- UI 风险：输入 user id 不友好。缓解：先作为低层能力，后续再接邀请/搜索。

## 回滚方案

- 移除 collaborator routes/UI，保留模型不影响既有 owner-only 路径。
- 若发现越权，立即回退 service helper 到 owner-only。

## 验收标准

- owner 可添加、列出、删除 collaborator。
- viewer 可读取 shared draft，但不能 update。
- editor 可 update shared draft，并产生 revision。
- editor 可基于 shared draft 创建 plan 并生成 proposal。
- 非 collaborator 仍不可访问。
- Go test、TS、Docker、标准 smoke、Stage 8 专项 smoke 通过。
