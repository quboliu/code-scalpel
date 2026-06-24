# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 已拆出 Document / Draft / Revision 和 Plan 相关 handler，但 Preset 相关 HTTP handler 仍留在总文件中。Preset 是 Plan 的复用入口，函数数量少，适合作为下一刀纯布局整理。

## 目标

- 将 Preset 相关 HTTP handler 从 `handler.go` 迁移到独立文件。
- 保持 `/doc-creation/presets` 相关路由、请求响应与错误处理不变。
- 继续降低 `handler.go` 的概念密度。

## 非目标

- 不修改 Preset 业务逻辑。
- 不修改 Plan 创建或使用 Preset 的 Service 行为。
- 不改变路由注册顺序或公开 HTTP 契约。
- 不处理 DTO 与测试大文件拆分。

## 用户故事

作为维护者，我希望 Preset 入口集中在一个小文件中，这样定位预设的列表、创建、使用和删除逻辑时，不需要在总 handler 文件中穿过其他文档创作概念。

## 输入输出

- 输入：`handler.go` 中的 `ListPresets`、`CreatePreset`、`UsePreset`、`DeletePreset`。
- 输出：新增 `handler_presets.go`，并从 `handler.go` 删除上述函数。

## 影响范围

- `pkg/api/doccreation/handler.go`
- `pkg/api/doccreation/handler_presets.go`
- 本任务文档目录

## 约束

- 只做同包机械搬迁。
- 必须先落任务文档，再改代码。
- 验证至少覆盖 doccreation 包测试、相关 API/agent 测试、server 构建与 diff 检查。

## 风险

- 搬迁时可能遗漏 `net/http` import。
- `UsePreset` 返回 Plan 响应，迁移后仍依赖 Plan DTO 转换函数，必须保持同包调用不变。

## 验收标准

- Preset 相关 handler 只存在于 `handler_presets.go`。
- `RegisterRoutes` 未发生行为变更。
- 必要测试、构建和空白检查通过。
