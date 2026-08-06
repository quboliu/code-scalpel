# 02 现状分析

## 文档信息

- Task ID: 202606010235-diagram-publish-closure
- 需求标题: Diagram 发布闭环：published 指针、公共读快照、publish/unpublish 与并发保护
- 日期: 2026-06-01
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/diagramset/handler.go`
- 关键服务: `pkg/api/diagramset/service.go`、`pkg/api/diagramset/versions_service.go`
- 关键 DTO: `pkg/api/diagramset/dto.go`、`pkg/api/diagramset/versions_dto.go`
- 数据模型: `internal/models/diagram_set.go`、`internal/models/diagram_set_version.go`
- 启动迁移: `cmd/server/main.go`、`internal/bootstrap/*`
- 单测: `pkg/api/diagramset/service_test.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `internal/models/diagram_set.go` | DiagramSet 主表模型 | 是 |
| `internal/bootstrap/*` | 启动期幂等迁移 | 是 |
| `cmd/server/main.go` | 挂载 AutoMigrate 后迁移 | 是 |
| `pkg/api/diagramset/service.go` | scope、List/Get/Search、写入保护 | 是 |
| `pkg/api/diagramset/versions_service.go` | 版本列表/读取、CreateVersion | 是 |
| `pkg/api/diagramset/handler.go` | HTTP 路由与错误映射 | 是 |
| `pkg/api/diagramset/dto.go` | Diagram DTO | 是 |
| `pkg/api/diagramset/service_test.go` | 服务层单测 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
HTTP /diagrams*
  -> Handler 取 userID / 解析请求
  -> Service List/Get/Search/Update/Delete/CreateVersion
  -> GORM 访问 diagram_sets / diagram_set_versions
  -> DTO ToDiagramResponse
```

### 2.2 关键调用说明

- `publicScopeWhere` 当前只允许 `source_kind = 'builtin'`。
- `visibleScopeWhere` 当前为 public scope 或 owner scope。
- `Get` / `List` / `Search` 返回 `models.DiagramSet`，handler 统一用 `ToDiagramResponse` 转换。
- `CreateVersion` 会创建不可变版本，并同步把主表 `source` 与 `latest_version_no` 更新到最新版本。

## 3. 当前实现机制

### 3.1 功能行为

- builtin Diagram 对所有登录用户可读。
- user/ai_generated Diagram 只对 owner 可见。
- builtin 写路径通过 `ErrBuiltinReadOnly` 阻断。
- 跨用户写路径通过 owner 校验返回 `ErrNotFound`。

### 3.2 关键逻辑

- `getMutableDiagramSet` 是 Update/Delete/Reindex/CreateVersion 的 owner-only 门。
- `applyVisibleScope` 在读路径拼接可见性 SQL。
- DTO 当前直接读取 `DiagramSet.Source`，没有发布快照分流。

### 3.3 已有保护/约束

- S1a 已让 Get/Update/Delete 防跨用户 IDOR。
- CreateVersion 内已有父行 `SELECT FOR UPDATE`，防并发版本号竞争。

## 4. 已知问题

- public scope 尚未包含已发布用户 Diagram。
- 扩展 public scope 后，非 owner 若直接走主表 DTO，会读到 owner 最新草稿。
- 扩展 public scope 后，版本接口若不额外收口，会让非 owner 列出所有版本。
- 缺少 publish/unpublish API 和 `expected_version_no` 冲突错误。
- `diagram_sets` 缺少 `published_version_no`。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- DiagramSet API 后端。
- DiagramSet 版本模型。
- server 启动迁移。

### 5.2 相关接口

- 现有公共读接口：List/Get/Search/Versions。
- 新增写接口：publish/unpublish。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `diagram_sets.latest_version_no` 表示 owner 最新草稿版本号。
- `diagram_set_versions.version_no` 与 `diagram_set_id` 构成唯一版本身份。
- 需要新增 `diagram_sets.published_version_no`。

## 6. 上下游影响

### 6.1 上游依赖

- 调用方必须带登录用户 ID。
- publish 调用方必须传 `expected_version_no`。

### 6.2 下游影响

- 前端可读取 DTO 新字段显示发布状态。
- 公共图库读用户已发布图时，内容来自 published 版本。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，缺 published 指针、发布接口和公共读快照分流。
- 主要缺口: schema、scope、DTO 快照、publish/unpublish、并发错误、版本接口收口。
- 后续设计重点: 所有 public user Diagram 读路径必须只看 `published_version_no` 对应版本内容。
