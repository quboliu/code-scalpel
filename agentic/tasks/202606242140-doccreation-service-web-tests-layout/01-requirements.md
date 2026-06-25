# 需求分析

## 背景

`service_test.go` 已拆出 DLP 服务测试，但仍包含 web search、project discovery 与 URL guard 相关测试。这些测试属于 Doc Workbench 的外部取证 / web 上下文能力，与主 Document / Proposal 测试混排，继续增加综合测试文件的阅读负担。

## 目标

- 将 web search / project discovery / URL guard 服务测试从 `service_test.go` 拆入 `service_web_test.go`。
- 保持测试函数名、断言和 fixture 逻辑不变。
- 继续降低 `service_test.go` 体积，为后续 Proposal / publish / collaborator 测试拆分创造空间。

## 非目标

- 不改 web search implementation。
- 不改 project discovery 排序逻辑。
- 不改 SSRF URL guard。
- 不移动 fake adapter 定义，避免本切片扩大到 helper 重组。

## 用户故事

作为维护者，我希望修改 Plan 的 web search 或 project discovery 行为时，可以直接打开 `service_web_test.go` 找到服务级测试。

作为后续重构执行者，我希望 `service_test.go` 逐步从多业务簇综合文件收敛为共享 fixture + 少量基础测试。

## 输入输出

- 输入：`service_test.go` 中四个 web 相关测试：
  - `TestRunPlanWebSearchRedactsQueryAndPersistsSnapshots`
  - `TestRunPlanWebSearchRejectsOffPolicy`
  - `TestDiscoverPlanProjectsReturnsExplainableCandidates`
  - `TestValidatePublicHTTPURLRejectsPrivateTargets`
- 输出：新增 `pkg/api/doccreation/service_web_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_web_test.go`

## 约束

- 只移动测试，不改断言语义。
- 保留 fake web adapter / snapshot fetcher 在 `service_test.go`，由同 package 测试复用。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新测试文件 import 不完整会导致编译失败。
- 如果移动时遗漏 URL guard 测试，web 上下文能力的安全测试 locality 仍不完整。

## 验收标准

- `service_web_test.go` 包含上述四个测试。
- `service_test.go` 不再包含这些 web 相关测试函数。
- 验证命令通过。
