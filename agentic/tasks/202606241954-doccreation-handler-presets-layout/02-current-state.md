# 现状分析

## 当前实现位置

`handler.go` 当前仍承载路由注册、错误辅助、协作者、Proposal、Preset、Comment、DLP、Paradigm 等多个 handler 族。Preset 相关函数位于 Proposal 列表和 Comment handler 之间。

## Preset 相关函数

- `ListPresets`
- `CreatePreset`
- `UsePreset`
- `DeletePreset`

## 关键路径

- `RegisterRoutes` 注册 `/presets`、`/presets/:id/use`、`/presets/:id`。
- handler 通过 `currentUserID`、`parseIDParam`、`writeServiceError` 等共享辅助函数处理用户、参数和错误。
- `UsePreset` 调用 `h.service.UsePreset` 后返回 `UsePresetResponse`，其中同时包含 Preset 与 Plan。

## 已知问题

- Preset 函数与 Proposal、Comment 等不相关 handler 相邻，阅读局部性弱。
- 总 handler 文件仍偏大，不利于按文档创作领域概念导航。

## 影响上下游

- 上游 Gin 路由注册不变。
- 下游 Service 方法和 DTO 转换函数不变。
- 现有测试应继续通过。
