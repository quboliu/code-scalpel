# 方案设计

## 候选方案

### 方案一：Preset 与 Plan 放同一个文件

把 Preset 相关函数放入刚拆出的 `handler_plans.go`。

优点：Preset 会产生 Plan，概念有关联。

缺点：会让 `handler_plans.go` 同时承担 Plan 生命周期和复用模板入口，后续继续变大。

### 方案二：Preset 独立成文件

新增 `handler_presets.go`，只承载 Preset 的 list/create/use/delete。

优点：文件小而聚焦，后续如 Preset 增加分享、复制或排序能力，不污染 Plan 生命周期文件。

缺点：文件数量增加一个，但命名清楚，成本很低。

## 最终方案

采用方案二。新增 `pkg/api/doccreation/handler_presets.go`，同包迁移 Preset handler。`RegisterRoutes` 继续留在 `handler.go`，路由声明不变。

## 实施切片

1. 创建任务文档。
2. 新增 `handler_presets.go`，迁移 Preset handler。
3. 从 `handler.go` 删除原函数。
4. `gofmt` 格式化。
5. 执行测试、构建与 diff 检查。
6. 补齐验证与交付文档，提交并推送。

## 接口与数据结构变更

无。HTTP 路由、请求 DTO、响应 DTO、Service 调用均保持不变。

## 兼容性

所有函数仍是 `*Handler` 方法且处于同一包内，调用方无感知。

## 回滚方案

若验证失败，将 `handler_presets.go` 中函数搬回 `handler.go`，删除新文件并重新格式化。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
