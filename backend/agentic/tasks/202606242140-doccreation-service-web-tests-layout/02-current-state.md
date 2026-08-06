# 现状分析

## 当前实现位置

`service_test.go` 目前包含 web 相关测试：

- `TestRunPlanWebSearchRedactsQueryAndPersistsSnapshots`
- `TestRunPlanWebSearchRejectsOffPolicy`
- `TestDiscoverPlanProjectsReturnsExplainableCandidates`
- `TestValidatePublicHTTPURLRejectsPrivateTargets`

这些测试位于约 542-700 行，夹在 Plan recommendation 与 comment/collaborator 测试之间。

## 关键路径

测试覆盖以下行为：

- `RunPlanWebSearch` 会脱敏 query，并持久化 snapshot evidence。
- web policy 为 off 时拒绝 search。
- `DiscoverPlanProjects` 返回可解释候选，并不泄漏他人 private project。
- `validatePublicHTTPURL` 拒绝 localhost、私网地址和非 HTTP URL。

## 已知问题

web search / discovery 是 Plan 的外部上下文能力，但测试与主 Document / Proposal / collaborator 测试混排。implementation 已经有 `web_search.go`，测试缺少对应 locality。

## 影响上下游

本次只移动测试函数。同 package 下仍可复用 `fakeWebSearchAdapter`、`fakeWebSnapshotFetcher` 和 `newDocCreationTestDB`，不需要导出新 helper。

## 架构判断

`service_web_test.go` 不引入新的 seam，只是把 web 上下文测试 slice 放到独立文件。它让测试结构更贴近 implementation 文件，提升 locality。
