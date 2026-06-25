# 需求分析

## 背景

`pkg/api/doccreation/service_test.go` 当前约 2250 行，混合了 Document、Plan、Proposal、DLP、web search、collaborator、source document 等多个测试簇。前面代码文件已按 handler / DTO / implementation 拆分，测试文件仍是当前最大阅读热点。

## 目标

- 将 DLP 相关服务测试从 `service_test.go` 拆入 `service_dlp_test.go`。
- 保持测试逻辑、断言、fixture 使用方式不变。
- 降低 `service_test.go` 的职责混杂程度，为后续继续拆 web search / Proposal / collaborator 测试做准备。

## 非目标

- 不重写 DLP 测试。
- 不调整 DLP implementation。
- 不改变测试数据库、fixture 或 fake adapter。
- 不合并 web search / discovery 测试。

## 用户故事

作为维护者，我希望修改 DLP 扫描或脱敏逻辑时，可以直接打开 `service_dlp_test.go` 找到对应服务级测试，而不是在 2000 多行综合测试文件里搜索。

作为后续重构执行者，我希望每个业务簇的测试逐步拥有自己的文件，让测试面和 implementation 文件的 locality 更一致。

## 输入输出

- 输入：`service_test.go` 中两个 DLP 测试：
  - `TestScanDraftDLPReturnsRedactedPreviewWithoutMutatingDraft`
  - `TestRedactDraftDLPApplyCreatesRevision`
- 输出：新增 `pkg/api/doccreation/service_dlp_test.go`，承载上述测试。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_dlp_test.go`

## 约束

- 只移动测试，不改断言语义。
- 保留共享 fixture 在 `service_test.go`，由同 package 测试复用。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新测试文件 import 不完整会导致编译失败。
- 移动时如果漏掉测试函数或误改断言，会削弱测试覆盖。

## 验收标准

- `service_dlp_test.go` 包含两个 DLP 服务测试。
- `service_test.go` 不再包含 DLP 测试函数。
- 验证命令通过。
