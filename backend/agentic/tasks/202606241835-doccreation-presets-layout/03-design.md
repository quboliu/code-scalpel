# 方案设计

## 候选方案

### 方案 A：只移动 preset 公开方法

把 `ListPresets`、`CreatePreset`、`UsePreset`、`DeletePreset` 移入新文件，`findOwnedPreset` 留在 `service.go` helper 区。

优点是改动更小；缺点是 preset 的查询错误语义仍散落在 helper 区，模块 locality 不完整。

### 方案 B：移动 preset 公开方法和 owned helper

把 `DocCreationPreset` 的公开方法与 `findOwnedPreset` 一起移入 `presets.go`。

优点是 preset 的接口和直接支撑 helper 集中，删除测试显示如果移除该文件，preset 复杂度会集中消失，而不会继续散在 Plan helper 区。缺点是 `presets.go` 仍需要调用 Plan、template、diagram 等既有 helper。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/api/doccreation/presets.go`。
2. 从 `service.go` 机械搬迁：
   - `ListPresets`
   - `CreatePreset`
   - `UsePreset`
   - `DeletePreset`
   - `findOwnedPreset`
3. 删除 `service.go` 中对应实现。
4. `gofmt` 后运行聚焦测试、相关包测试、构建和 diff 检查。

## 接口与数据结构

不变。没有新增字段、路由、DTO、错误码或数据库 migration。

## 兼容性

同 package 搬迁保持 Go 符号和调用方不变；handler 和测试无需修改。

## 回滚方案

如验证失败，回滚本次新增 `presets.go`，把搬迁代码恢复到 `service.go` 的原位置即可。由于没有 schema 或接口改动，回滚不涉及数据处理。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/presets.go`
- `rg` 确认 preset 方法落在 `presets.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
