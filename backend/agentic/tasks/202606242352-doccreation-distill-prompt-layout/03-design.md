# 方案设计：拆出蒸馏 prompt 文件

## 候选方案

### 方案 A：只拆文件，不改 Interface

新增 `pkg/api/doccreation/distill_prompts.go`，移动 prompt 常量与 prompt helper。所有函数仍保持 package 内未导出，调用点不变。

优点：

- 风险最低。
- 测试覆盖直接复用。
- 改动集中，容易 review。
- 提升 `distill.go` 主流程 Locality。

缺点：

- 只是布局重构，尚未进一步抽象 prompt builder Interface。

### 方案 B：引入 prompt builder 类型

新增一个 struct 或接口，把 distill/refine prompt 构建封装为独立 Module。

优点：

- 未来如果出现多个 Adapter，可以形成更清晰 seam。

缺点：

- 当前只有一个实现，一个 Adapter 只是 hypothetical seam。
- 会扩大 Interface，增加调用者需要理解的概念。

## 最终方案

采用方案 A。当前没有第二个 prompt builder Adapter，引入额外 seam 会让 Module 变浅；只拆文件能提升 Locality，同时不扩大 Interface。

## 实施切片

1. 新增 `distill_prompts.go`。
2. 从 `distill.go` 移动：
   - `docParadigmDistillMaxSourceChars`
   - `paradigmMarkdownSchema`
   - `docParadigmDistillerPrompt`
   - `docParadigmRefinerPrompt`
   - `buildParadigmRefineUserPrompt`
   - `resolveParadigmDistillerPrompt`
   - `forceParadigmMarkdownContract`
   - `buildParadigmDistillUserPrompt`
   - `distillSourceBudgets`
   - `attachmentValue`
3. 保留 `docParadigmDistillNotice`、主流程、LLM 调用、模板写入和通用 helper 在 `distill.go`。
4. `gofmt` 并运行验证。

## Interface 与数据结构变更

无外部 Interface 变更，无请求响应结构变更，无数据库结构变更。

## 兼容性

保持 prompt 文案与 helper 行为原样移动，现有调用点不变。若测试通过，可视为行为兼容。

## 回滚

如验证失败，回滚本任务提交即可恢复原文件布局；未涉及数据迁移或运行时配置。

## 验证方案

- `rg` 核对 moved symbols 的位置。
- `gofmt -w pkg/api/doccreation/distill.go pkg/api/doccreation/distill_prompts.go`
- `wc -l` 观察文件尺寸变化。
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `rm -f server && git diff --check`
