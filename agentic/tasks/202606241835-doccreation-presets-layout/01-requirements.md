# 需求分析

## 背景

`pkg/api/doccreation/service.go` 已经完成 trace、markdown patch、proposal apply、template 等低风险切分，但文件仍接近 2900 行。当前 `DocCreationPreset` 的公开方法夹在 Plan 生命周期方法中间，阅读 Plan 主路径时需要跨过一段独立的 preset 逻辑。

## 目标

- 把 `DocCreationPreset` 的列表、创建、使用、删除逻辑集中到独立文件。
- 保持 `Service` 对外接口、HTTP handler、DTO、数据库 schema 和错误语义不变。
- 延续前几片的机械搬迁策略，降低后续拆 Plan 生命周期时的认知负担。

## 非目标

- 不重写 preset 与 plan 的业务关系。
- 不新增抽象 interface 或 adapter。
- 不调整测试断言、HTTP 路由、请求/响应结构。

## 用户故事

作为维护者，我希望 preset 逻辑从巨型 `service.go` 中独立出来，以便后续审视 Plan 生命周期时，文件布局能围绕领域能力而不是历史追加顺序组织。

## 影响范围

- `pkg/api/doccreation/service.go`
- 新增 `pkg/api/doccreation/presets.go`
- 本任务文档目录

## 约束

- 必须先完成需求、现状和设计文档，再修改代码。
- 仅做文件布局级重构，不改变行为。
- 所有落盘文档使用新加坡中文。

## 风险

- `presets.go` 需要继续复用 plan、template、diagram 校验 helper；移动时若遗漏 import 或 helper 调用会导致编译失败。
- `UsePreset` 调用 `CreatePlan`，因此不能把 Plan 生命周期切分与本片混在一起。

## 验收标准

- `ListPresets`、`CreatePreset`、`UsePreset`、`DeletePreset`、`findOwnedPreset` 均位于 `presets.go`。
- `service.go` 不再包含 preset 方法实现。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
