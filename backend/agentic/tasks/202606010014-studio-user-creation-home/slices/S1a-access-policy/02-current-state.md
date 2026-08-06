# 02 现状分析

## 文档信息

- Task ID: 202606010203-diagramset-access-policy
- 需求标题: DiagramSet 统一访问控制与跨用户 IDOR 修复（S1a）
- 日期: 2026-06-01
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/diagramset/handler.go`、`pkg/api/diagramset/versions_handler.go`
- 关键服务: `pkg/api/diagramset/service.go`、`pkg/api/diagramset/versions_service.go`
- 相关模型: `internal/models/diagram_set.go`、`internal/models/diagram_set_version.go`
- 测试: `pkg/api/diagramset/service_test.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/diagramset/service.go` | DiagramSet CRUD/search/thumbnail/reindex | 是 |
| `pkg/api/diagramset/versions_service.go` | DiagramSet versions 读写 | 是 |
| `pkg/api/diagramset/handler.go` | HTTP CRUD/search/thumbnail/reindex | 是 |
| `pkg/api/diagramset/versions_handler.go` | HTTP versions 路由 | 是 |
| `pkg/api/diagramset/service_test.go` | service 层单测 | 是 |
| `pkg/api/drawchat/*`、`pkg/agent/tools/drawtools/*`、`pkg/api/doccreation/service.go` | Go 编译调用点 | 必要时小改 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
HTTP request
  -> auth middleware 写入 userID
  -> diagramset Handler
  -> diagramset Service
  -> diagram_sets / diagram_set_versions
```

### 2.2 关键调用说明

- 多数 handler 已调用 `middleware.GetUserID(c)`，但读写 service 方法未接收 `userID`，导致身份信息在 service 边界丢失。
- `Thumbnail` 路由注册在 auth group 外，当前没有用户上下文。
- versions 路由挂在已鉴权 group 下，但 service 仍只按 diagram id 查询。

## 3. 当前实现机制

### 3.1 功能行为

- `List` 支持 engine、source_kind、q、tags、分页。
- `Get` 按 `id` 取单行并 preload tags。
- `Update` 先 `Get`，再挡 builtin，最后写主表和 tags。
- `Delete` 先按 `id` 取主表，再挡 builtin，最后删除。
- `Search` 的 heuristic 路径复用 `List`；vector 路径直接 JOIN `diagram_sets`。
- `ListVersions` / `GetVersion` 先 `Get` 父图，再查版本。
- `CreateVersion` 先 `Get` 父图并挡 builtin，再事务内加版本、刷新主表 source。

### 3.2 已有保护/约束

- builtin 写保护已有 `ErrBuiltinReadOnly`。
- 创建用户图会设置 `OwnerID`。
- 尚无统一 owner / visible scope。

## 4. 已知问题

- `Get(id)` 只按 `id` 查询，任意登录用户可读他人私有图。
- `Update(id, req)` 和 `Delete(id)` 只挡 builtin，不校验 owner。
- `CreateVersion`、`EnqueueReindex`、`ThumbnailRef`、versions 读取、vector search 均未按当前用户 scope 收口。
- thumbnail 代理无鉴权，继续无条件 `id` 查询会泄漏私有图预览。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `DiagramSet.SourceKind`: builtin / user / ai_generated。
- `DiagramSet.OwnerID`: user 与 ai_generated 行的 owner；builtin 通常为空。

### 5.2 相关接口

- `GET /diagrams`
- `GET /diagrams/:id`
- `PATCH /diagrams/:id`
- `DELETE /diagrams/:id`
- `POST /diagrams/:id/reindex`
- `POST /diagrams/search`
- `GET /diagrams/:id/thumbnail`
- `GET /diagrams/:id/versions`
- `GET /diagrams/:id/versions/:versionId`
- `POST /diagrams/:id/versions`

### 5.3 相关表结构 / 存储结构

- `diagram_sets(id, source_kind, owner_id, ...)`
- `diagram_tags(diagram_id, namespace, tag, ...)`
- `diagram_embeddings(diagram_id, kind, model, vector, ...)`
- `diagram_set_versions(diagram_set_id, ...)`

## 6. 上下游影响

### 6.1 上游依赖

- auth middleware 必须能提供当前 `userID`。
- unauth thumbnail 请求没有 owner 上下文，只能按 public scope 服务。

### 6.2 下游影响

- drawchat 的 `@diagram` 解析需要拿到当前用户，否则只能解析 builtin。
- generic agent draw tools 没有 per-session user context 注入时，应保守退化为 public-only，避免跨用户泄漏。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: service 层缺统一 access policy，读写路径各自绕开 owner 校验。
- 后续设计重点: 集中 scope helper，所有读写入口先过 helper；handler 只负责传入 userID 和保持现有错误映射。
