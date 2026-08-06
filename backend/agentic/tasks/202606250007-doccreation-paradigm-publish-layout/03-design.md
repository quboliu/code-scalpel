# 方案设计：拆出写作范式发布文件

## 候选方案

### 方案 A：拆出发布入口和发布配置

新增 `pkg/api/doccreation/paradigm_publish.go`，移动 `PublishParadigm`、`UnpublishParadigm`、`documentTemplatePublishConfig`。

优点：

- 保持外部 Interface 不变。
- 发布指针 Adapter 配置集中，Locality 更好。
- 改动小，现有测试可直接验证。

缺点：

- 仍是布局重构，未进一步抽象发布生命周期。

### 方案 B：抽象写作范式生命周期 Module

把 create / version / set default / publish / archive 全部重组到新 Module 中。

优点：

- 可能进一步增强写侧生命周期 Locality。

缺点：

- 单次改动范围较大。
- 当前 create/version/set default 仍与写入校验 helper 强相关，一次性移动容易扩大 review 面。

## 最终方案

采用方案 A。发布指针逻辑和 `assets.PublishPointer` seam 关系明确，适合单独成文件；同时不引入新 Interface，也不改变行为。

## 实施切片

1. 新增 `pkg/api/doccreation/paradigm_publish.go`。
2. 从 `paradigm.go` 移动：
   - `PublishParadigm`
   - `UnpublishParadigm`
   - `documentTemplatePublishConfig`
3. 保留读写主流程、归档和写入校验 helper 在 `paradigm.go`。
4. `gofmt` 并运行验证。

## Interface 与数据结构变更

无外部 Interface 变更，无请求响应结构变更，无数据库结构变更。

## 兼容性

保持发布配置、错误、可见性字段和 `Freeze` 逻辑原样移动。若现有 lifecycle / publish 测试通过，可视为行为兼容。

## 回滚

如验证失败，回滚本任务提交即可恢复原文件布局；未涉及数据迁移或运行时配置。

## 验证方案

- `rg` 核对 publish 相关符号位置。
- `gofmt -w pkg/api/doccreation/paradigm.go pkg/api/doccreation/paradigm_publish.go`
- `wc -l` 观察文件尺寸变化。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
