# 现状分析

## 当前实现位置

`handler.go` 中 `ScanDraftDLP` 和 `RedactDraftDLP` 位于 Paradigm publish/unpublish handler 与 `ListTemplates` 之间。Service 层 DLP 行为已集中在 `pkg/api/doccreation/dlp.go`。

## DLP 相关函数

- `ScanDraftDLP`
- `RedactDraftDLP`

## 关键路径

- `RegisterRoutes` 注册草稿 DLP 扫描和脱敏端点。
- handler 通过 `currentUserID`、`parseIDParam`、`writeServiceError` 处理用户、参数和错误。
- `ScanDraftDLP` 返回扫描 run、finding 和 redacted preview。
- `RedactDraftDLP` 在 apply 时可能返回新 Revision。

## 已知问题

- DLP HTTP 入口仍在总 handler 文件中，和 Paradigm / Template 概念相邻，局部性弱。
- 总 handler 文件仍有 558 行，需要继续收敛。

## 影响上下游

- 上游路由注册保持不变。
- 下游 DLP Service、DTO 与响应转换保持不变。
- 现有测试应继续通过。
