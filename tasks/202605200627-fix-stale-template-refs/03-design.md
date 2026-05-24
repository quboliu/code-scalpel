# 03 方案设计 — 修复 templates 迁移残留

## 文档信息

- Task ID: 202605200627-fix-stale-template-refs
- 日期: 2026-05-20

## 变更点

| # | 文件 | 改动 | 性质 |
| --- | --- | --- | --- |
| 1 | `pkg/api/observability/service.go:412` | `.Preload("Template")` → `.Preload("DiagramSet")` | Bug 修复（191058 残留） |
| 2 | `pkg/agent/tools/generation.go` | `Parameters()`/`Validate()` 的 `template_id`/`template_version_id` → `diagram_set_id`/`diagram_set_version_id`，并补 `reference_document_ids` 可选参数 | Bug 修复（191058 残留） |
| 3 | `pkg/api/files/handler.go` | `handleError` default 分支新增 `slog.Error` 记录未映射错误的真实原因 | 改进 |
| 4 | MinIO `source.zip`（运维操作，非代码） | 重新上传真实 gin zip，修复被覆盖的对象 | 运维修复 |

## 兼容性影响

- 变更 1、2 是把残留的旧命名对齐到 191058 后的现状，属修 bug，不改对外契约
- 变更 3 仅新增日志
- 变更 4 不涉及代码

## 回滚方案

`git revert` 即可（纯后端、无 schema / 数据结构变更）。

## 验证方案

1. `go build ./...` + `docker compose build server` 通过
2. 重启 server，`/files/tree`、`/observability/{overview,summary,agent}` 均 200
3. 全库 grep 确认无其它 `.Preload("Template")` 类残留
