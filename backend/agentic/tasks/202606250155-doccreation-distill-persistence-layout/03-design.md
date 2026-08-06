# 方案设计

## 候选方案

### 方案 A：只移动小 helper

只把 `distillTemplateVersion`、`findMutableTemplate`、`distillTemplateName` 移到新文件。

优点：风险最低。

缺点：`DistillParadigm` 仍然直接包含落库事务，主流程仍需理解模板版本持久化细节，locality 提升有限。

### 方案 B：抽出持久化 Module

新增 `distill_persistence.go`，抽出 `persistDistilledParadigm` 内部 helper，集中 sample context、创建新模板、追加目标模板版本、`default_version_id` 更新、可变模板查找和命名 helper。

优点：主流程更像编排入口；持久化事务、版本号和 default 指针规则集中，后续维护更直接。

缺点：需要引入一个 package-private result struct，变更略大于纯搬小 helper。

## 最终方案

采用方案 B。

本轮只改变 Implementation 组织，不改变外部 Interface、不新增外部 seam、不调整数据库结构。`persistDistilledParadigm` 是 package-private 内部 Module。

## 实施切片

1. 创建任务文档。
2. 新增 `distill_persistence.go`。
3. 从 `DistillParadigm` 抽出持久化调用。
4. 移动 `distillTemplateVersion`、`findMutableTemplate`、`distillTemplateName`、`uuidStrings`。
5. 清理 imports 并运行 `gofmt`。
6. 用 `rg` 检查函数分布。
7. 运行测试、构建和 diff 检查。
8. 补齐验证与交付文档，提交并推送。

## 变更点

- 新增：`pkg/api/doccreation/distill_persistence.go`
- 修改：`pkg/api/doccreation/distill.go`

## 接口与数据结构变更

无。

## 兼容性

兼容。所有函数均为 package-private，Go package 内可跨文件调用。`DistillParadigm` 的调用方和返回结构不变。

## 回滚方案

如验证失败，将持久化 helper 放回 `distill.go`，删除 `distill_persistence.go`，重新运行验证。

## 验证方案

- `rg -n "persistDistilledParadigm|distillTemplateVersion|findMutableTemplate|distillTemplateName|uuidStrings|func \\(s \\*Service\\) DistillParadigm" pkg/api/doccreation/distill*.go pkg/api/doccreation/paradigm*.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
