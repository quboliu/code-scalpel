# 需求分析

## 背景

`service_web_test.go` 已承载 web search / web snapshot 相关服务测试，但该文件仍依赖定义在 `service_test.go` 顶部的 `fakeWebSearchAdapter` 与 `fakeWebSnapshotFetcher`。这让已拆出的 web 测试 slice 仍反向依赖综合测试文件。

## 目标

- 将 web 测试专用 fake adapter 从 `service_test.go` 移动到 `service_web_test.go`。
- 保持测试函数名、断言和业务语义不变。
- 继续减少 `service_test.go` 中与剩余测试无关的测试 fixture。

## 非目标

- 不修改 web search / snapshot production implementation。
- 不调整 `WebSearchAdapter` 或 `WebSnapshotFetcher` Interface。
- 不移动 web 测试函数，它们已在 `service_web_test.go`。
- 不处理网络访问策略或 SSRF 防护逻辑。

## 用户故事

作为维护者，我希望打开 `service_web_test.go` 时能看到 web search 测试需要的全部 fake adapter，不需要跳回综合测试文件理解测试依赖。

作为后续重构执行者，我希望 `service_test.go` 顶部只保留仍被该文件自身使用的共享 fixture，避免已经拆出的测试簇继续泄漏依赖。

## 输入输出

- 输入：
  - `fakeWebSearchAdapter`
  - `fakeWebSnapshotFetcher`
- 输出：两个 fake adapter 位于 `pkg/api/doccreation/service_web_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_web_test.go`

## 约束

- 只移动测试 fake adapter，不改 production Interface 或 implementation。
- `service_test.go` 仍保留其实际使用的 imports。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新位置遗漏 `ProviderName` 或 `Fetch` 方法会导致编译失败。
- 如果误删 `context` import，`service_test.go` 里仍有 `CreateTemplateFromDraft(context.Background())` 会编译失败。

## 验收标准

- `fakeWebSearchAdapter` 与 `fakeWebSnapshotFetcher` 位于 `service_web_test.go`。
- `service_test.go` 不再包含这两个 fake adapter。
- 验证命令通过。
