# 02 现状分析

## 文档信息

- Task ID: 202606110931-m1-s3-diagramset-visibility
- 需求标题: M1 S3 DiagramSet 可见性重建
- 日期: 2026-06-11
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: assetcore 迁移由 `internal/bootstrap/assetcore.Run` 统一串行执行。
- 关键服务: `pkg/api/diagramset` 的列表、详情、搜索、发布、撤回、版本、fork。
- 关键页面: 本切片不直接改前端。
- 配置位置: 无。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `internal/bootstrap/assetcore/registry.go` | S1 迁移注册与执行框架 | 否 |
| `internal/bootstrap/assetcore/assert.go` | 对等断言助手 | 可能补充测试使用，不改接口 |
| `internal/bootstrap/assetcore/step02_owner_not_null.go` | S1/S2 迁移写法参考 | 否 |
| `internal/models/diagram_set.go` | DiagramSet 持久化模型 | 是 |
| `pkg/api/diagramset/service.go` | DiagramSet 读写、可见性、fork、搜索 | 是 |
| `pkg/api/diagramset/publish_service.go` | 发布/撤回 | 是 |
| `pkg/api/diagramset/versions_service.go` | 版本读权限 | 是 |
| `pkg/api/diagramset/dto.go` | API 响应字段 | 是 |
| `pkg/api/market/service.go` | Market diagram 公开资产查询 | 是，仅 diagram 相关 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
请求 / Market 聚合
  -> diagramset.Service 或 market.Service
  -> diagram_sets 旧公开谓词 source_kind='builtin' OR published_version_no IS NOT NULL
  -> published_version_no 映射到 diagram_set_versions.version_no
  -> 非 owner 读取发布快照
```

### 2.2 关键调用说明

- `publicScopeWhere` 返回旧谓词，被列表、详情、搜索、fork 复用。
- `Publish` 通过 `ensureCurrentDiagramSourceVersion` 得到版本号，再写 `published_version_no`。
- `Unpublish` 把 `published_version_no` 置空。
- `ListVersions` / `GetVersion` 对非 owner 只开放 `published_version_no` 对应版本。
- `applyPublishedSnapshotsForViewer` 对非 owner 用发布版本覆盖 `Source`。

## 3. 当前实现机制

### 3.1 功能行为

- builtin 图集公开且只读。
- 用户图集发布后公开，撤回后私有。
- owner 可见自己的私有草稿；非 owner 只能看公开图集。
- 非 owner 读取已发布用户图集时看到发布快照，owner 看到最新草稿并带 `has_unpublished_changes`。

### 3.2 关键逻辑

- 公开性 = `source_kind='builtin' OR published_version_no IS NOT NULL`。
- 发布指针 = `published_version_no`，再按 `(diagram_set_id, version_no)` 找版本行。
- Studio draft / published 状态用 `published_version_no IS NULL/IS NOT NULL`。

### 3.3 已有保护/约束

- builtin 更新、删除、建版本、发布、撤回均拒绝。
- `getMutableDiagramSet` 校验 owner。
- S1 assetcore 迁移框架逐步骤事务执行，失败回滚并阻止启动。

## 4. 已知问题

- `source_kind` 同时承担来源与公开性，违反 ADR 0019 语义铁律。
- 旧发布号不是 uuid 指针，后续统一 publish 内核需要再次转换。
- `published_version_no` 旧字段散落在 DTO、service、测试与 raw SQL 中。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- assetcore step04 迁移。
- DiagramSet 模型、服务、DTO、测试。
- Market diagram 查询与测试。

### 5.2 相关接口

- `GET /diagram-sets`、`GET /diagram-sets/:id`、search、version、publish、unpublish、fork。
- `GET /market/assets` 的 diagram 类型。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `diagram_sets` 当前有 `source_kind`、`published_version_no`，缺少 `visibility` 与 `published_version_id`。
- `diagram_set_versions` 已有 uuid 主键，可作为发布快照指针目标。

## 6. 上下游影响

### 6.1 上游依赖

- S1 平台账户与 owner NOT NULL 已完成。
- ADR 0019 要求无兼容包袱、对等断言和 fail-closed。

### 6.2 下游影响

- Market 与 DiagramSet 公共入口依赖新公开谓词。
- 前端可能仍读旧 `published_version_no`；本切片按用户边界只改后端，DTO 改为新字段。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: schema、模型字段、服务谓词与测试仍绑定旧发布号。
- 后续设计重点: 迁移前快照旧公开集合，迁移后用新谓词断言相等；服务层只把 `source_kind` 用于来源展示、过滤和 builtin 只读。
