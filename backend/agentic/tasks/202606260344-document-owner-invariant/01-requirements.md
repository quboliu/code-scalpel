# 01 需求分析

## 背景

用户在浏览器打开文档集里的预导入文章时看到「该文档可能已被删除，或你没有访问权限。」。列表能看到文章，但详情页打不开，说明数据存在但读权限链路不一致。

## 目标

- 从根源修复 seed 文档详情 404，而不是只手工修当前数据库。
- 让 `documents.owner_id` 成为可信鉴权真源，符合 ADR 0019「Document owner 直挂」。
- 已有坏数据在启动迁移时自动修复。
- 新坏数据不能静默进入数据库。
- 完成后浏览器端可验证文档详情正常打开。

## 非目标

- 不放宽详情鉴权为 collection owner JOIN 旧模型。
- 不重做 `/doc-collections` 前端交互。
- 不改变文档发布、协作、Market 语义。

## 用户故事

作为用户，我希望预导入的文档样例能从列表直接打开详情页，而不是显示被删除或无权限。

作为维护者，我希望以后 seed、迁移或新创建路径漏写 owner 时，测试或数据库约束能立刻暴露问题。

## 影响范围

- `internal/models.Document` 创建边界。
- `internal/bootstrap/assetcore` 资产迁移。
- `internal/bootstrap` markdown seed。
- 文档详情 API `/api/v1/documents/:id` 的数据前置条件。

## 验收标准

- 当前数据库中 `documents.owner_id = 00000000-0000-0000-0000-000000000000` 的行数为 0。
- seed 文档详情 API 返回 200。
- 浏览器打开 `http://192.168.67.3:3000/doc-collections/<documentId>` 不再显示无权限/未找到。
- 后端全量 `go test ./...` 通过。

