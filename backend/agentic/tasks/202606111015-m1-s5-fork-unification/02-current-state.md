# M1 S5 fork 统一现状分析

## 已知债务

- fork 血缘字段三套命名并存：Document 使用 `forked_from_document_id` 和 `forked_from_revision_id`，DiagramSet 使用 `forked_from_diagram_set_id`，DiagramTemplate 使用 `forked_from_template_id`，Routine 使用 `forked_from`。
- `skills` 缺少 fork 血缘列，`pkg/agent/session.go` 的 CopySkill 只做全字段克隆。
- Routine 模型已有血缘字段但 fork 实现不是 API 语义，当前 service 层仅存在内部复制片段。
- DiagramTemplate 已有重复 fork 检查，Document 和 DiagramSet 缺少同等幂等约束。
- Document 两处 fork 路径血缘粒度不一致：market/doccreation 路径已经按 revision 复制，doccollection fork 只记 document id。

## 关键实现位置

- 迁移框架：`internal/bootstrap/assetcore`，step01-step05 已按 `Step{Order, Name, Run}` 注册并由启动迁移串行执行。
- 模型：`internal/models/{document,diagram_set,diagram_template,routine,skill,doc_creation}.go`。
- fork 服务：`pkg/api/diagramset/service.go`、`pkg/api/doccollection/service.go`、`pkg/api/doccreation/service.go`、`pkg/api/diagramparadigm/service.go`、`pkg/api/market`、`pkg/routine`、`pkg/agent/session.go`。
- 测试夹具中存在旧列名 DDL，需要同步更新。

## 影响范围

本片是 P 级数据库结构和公共 API 变更，必须 fail-closed：迁移断言失败中止启动，重复 fork 返回错误而非默默复用或再建副本。
