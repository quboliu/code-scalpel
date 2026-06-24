# 需求分析

## 背景

持续重构目标要求逐步收口 API 层对大型 concrete module 的依赖。上一切片已将 artifact 下载对象内容读取从 S3 concrete client 收口为 `ArtifactObjectReader`。当前 `artifact.Service` 仍直接依赖完整的 `generation.Service`，但 artifact 侧实际只需要「从 artifact 创建 revision run」这一项能力。

## 目标

- 将 `artifact.Service` 对 `generation.Service` 的直接依赖收口为窄 interface。
- 保持 artifact revision 创建行为不变。
- 为 revision 创建路径补充最小单元测试，覆盖依赖缺失与转发行为。

## 非目标

- 不改变 generation module 的 revision 克隆逻辑。
- 不调整 artifact handler 的 HTTP 错误映射。
- 不重构 `generation.ToGenerationRunResponse` 或 generation DTO。
- 不处理安全漏洞告警。

## 用户故事

作为维护者，我希望 artifact module 只依赖它真正需要的 revision 创建能力，而不是知道完整 generation module，这样 artifact 的测试与后续重构可以集中在 artifact interface 上。

## 输入输出

- 输入：`artifact.Service.CreateRevisionRun`、`generation.Service.CreateRevisionRunFromArtifact`、router service 组装。
- 输出：artifact 侧 revision creator interface、constructor 字段调整、单元测试与验证记录。

## 影响范围

- `pkg/api/artifact/service.go`
- `pkg/api/artifact/service_m2_test.go`
- `pkg/api/router.go`
- `agentic/tasks/202606241644-artifact-revision-creator/`

## 约束

- 遵守 `AGENTS.md`：先分析、设计，再实施与验证。
- 文档使用新加坡中文。
- 不扩大到 generation 内部逻辑重构。
- 保持现有 `NewService(db, nil, nil)` 测试调用可继续工作。

## 风险

- constructor 参数语义变化可能影响 router 或测试调用点。
- 若 interface 方法签名与 generation 现有方法不一致，会导致额外 adapter 或编译失败。
- 如果 handler error mapping 被误改，可能影响 revision endpoint 行为。

## 验收

- `pkg/api/artifact/service.go` 不再 import `pkg/api/generation`。
- `artifact.Service` 只依赖 `RevisionRunCreator` 窄 interface。
- router 仍可直接注入 `generationService`。
- revision 创建转发和缺依赖错误有测试覆盖。
- `go test -count=1 ./pkg/api/artifact`、相关 API 包测试和 `go build ./cmd/server` 通过。
