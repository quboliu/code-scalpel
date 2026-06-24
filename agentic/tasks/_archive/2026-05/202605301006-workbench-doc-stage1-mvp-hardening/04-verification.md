# 04 部署与验证

## 文档信息

- Task ID: 202605301006-workbench-doc-stage1-mvp-hardening
- 日期: 2026-05-30
- 执行人: Codex
- 部署环境: 本地开发环境

## 构建 / 测试

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go 格式化 | `/usr/local/go/bin/gofmt -w internal/models/system_collections.go pkg/api/doccreation/service.go pkg/api/doccollection/service.go pkg/api/doccollection/handler.go pkg/api/doccollection/service_test.go` | 通过 | 格式化本轮 Go 改动 |
| 目标 Go 测试 | `/usr/local/go/bin/go test ./pkg/api/doccollection ./pkg/api/doccreation` | 通过 | 覆盖删除保护和 Doc Creation slug 兼容 |

## 验证覆盖

- `TestDeleteCollectionRejectsCreationDrafts`: 删除 `creation-drafts` collection 返回 `ErrProtectedCollection`，collection 和 document 都保留。
- `TestDeleteCollectionDeletesOrdinaryCollection`: 普通 collection 仍可删除，关联 documents 继续级联删除。
- `pkg/api/doccreation` 目标测试通过，说明常量上移没有破坏 Doc Creation 包编译和既有测试。

## 未执行项

- 未执行全量 `go test ./...`。
- 未执行前端类型检查和浏览器冒烟；本轮未改前端。
- 未执行 HTTP 层真实服务请求；handler 行为通过代码映射和 service 测试间接覆盖。

## 验证结论

本轮 `creation-drafts` collection 删除保护已达到 Stage 1 当前子目标的最小必要验证。完整 MVP 标准回归仍需在 Stage 1 后续子任务中执行。
