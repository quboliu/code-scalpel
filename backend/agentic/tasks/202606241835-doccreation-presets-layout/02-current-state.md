# 现状分析

## 当前实现位置

Preset 相关逻辑当前在 `pkg/api/doccreation/service.go`：

- `ListPresets`
- `CreatePreset`
- `UsePreset`
- `DeletePreset`
- `findOwnedPreset`

HTTP 入口位于 `pkg/api/doccreation/handler.go`，DTO 转换位于 `pkg/api/doccreation/dto.go`，数据库模型位于 `internal/models/doc_creation.go`。

## 关键路径

`handler.go` 的 `/presets` 路由调用 `Service` 方法：

- `GET /presets` → `ListPresets`
- `POST /presets` → `CreatePreset`
- `POST /presets/:id/use` → `UsePreset`
- `DELETE /presets/:id` → `DeletePreset`

`CreatePreset` 可以从已有 Plan 复制字段，也可以从请求字段直接构造 preset。`UsePreset` 会用 preset 字段调用 `CreatePlan` 生成新的 Plan，并更新 `last_used_at`。

## 已知问题

- `service.go` 仍有 2890 行，公开方法与 helper 混排，AI 和人类阅读时都需要扫描过多无关上下文。
- Preset 逻辑在 Plan 创建和 Plan 获取/更新之间，破坏 Plan 生命周期阅读连续性。
- `findOwnedPreset` 与 plan/document/proposal 的 owned helper 混排，后续想继续拆 helper 时边界不清。

## 上下游影响

本片只移动同 package 内代码，不改变 Go 可见性，也不改变调用路径。上游 handler、下游数据库模型和测试应保持不变。

## 领域与 ADR 依据

- `CONTEXT.md` 将 `Plan` 定义为一次创作的意图规格，preset 是对该规格的可复用蓝图，当前不需要新增领域词条。
- ADR 0011 确认模板是写作范式，本片不改变模板引用语义。
- ADR 0013 确认资产所有权与可见性模型，本片不改变 owner-scoped preset 查询。
