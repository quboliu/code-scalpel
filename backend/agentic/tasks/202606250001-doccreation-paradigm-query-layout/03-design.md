# 方案设计：拆出写作范式读侧文件

## 候选方案

### 方案 A：拆出读侧查询与响应组装

新增 `pkg/api/doccreation/paradigm_queries.go`，移动可见性查询、版本选择、列表响应组装、绑定文档计数和版本响应 mapper。

优点：

- 保持外部 Interface 不变。
- 提升读侧 Implementation 的 Locality。
- `paradigm.go` 更聚焦写作范式写侧流程。
- 现有测试可直接验证行为保持。

缺点：

- 仍是布局重构，尚未进一步深挖读侧查询 Interface。

### 方案 B：引入读模型 Module 类型

新增读模型 struct，把所有读侧查询封装成一个显式 Module。

优点：

- 未来可形成更强读写分离 seam。

缺点：

- 当前没有第二个 Adapter，也没有独立生命周期。
- 会增加调用者需要理解的新 Interface，当前 Leverage 不足。

## 最终方案

采用方案 A。当前最主要问题是文件级 Locality，而不是缺少可替换 Adapter。只移动读侧 helper 能降低认知负担，同时避免制造 shallow Module。

## 实施切片

1. 新增 `pkg/api/doccreation/paradigm_queries.go`。
2. 从 `paradigm.go` 移动：
   - `findVisibleParadigmTemplate`
   - `paradigmTemplateVersions`
   - `defaultParadigmVersion`
   - `documentTemplateOwnedBy`
   - `publishedParadigmVersion`
   - `visibleParadigmTemplateVersions`
   - `paradigmListVersion`
   - `toParadigmListItem`
   - `countBoundParadigmDocuments`
   - `toParadigmVersionResponse`
3. 保留 `ListParadigms`、`GetParadigm`、`ListBoundParadigmDocuments`、写侧流程、发布流程和写入校验 helper 在 `paradigm.go`。
4. `gofmt` 并运行验证。

## Interface 与数据结构变更

无外部 Interface 变更，无请求响应结构变更，无数据库结构变更。

## 兼容性

保持 SQL、Scope、排序、错误映射和响应字段原样移动。若现有 lifecycle / publish 测试通过，可视为行为兼容。

## 回滚

如验证失败，回滚本任务提交即可恢复原文件布局；未涉及数据迁移或运行时配置。

## 验证方案

- `rg` 核对 moved symbols 的位置。
- `gofmt -w pkg/api/doccreation/paradigm.go pkg/api/doccreation/paradigm_queries.go`
- `wc -l` 观察文件尺寸变化。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
