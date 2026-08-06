# 交付总结

本切片已闭环。

## 变更说明

- 在 artifact module 内新增 `RevisionRunCreator` interface，表达 artifact service 真正需要的 revision 创建能力。
- `artifact.Service` 字段从 `*generation.Service` concrete 依赖改为 `RevisionRunCreator`。
- `CreateRevisionRun` 改为调用 `revisionCreator.CreateRevisionRunFromArtifact`。
- 新增 `ErrArtifactRevisionUnavailable`，让缺依赖路径具备稳定错误 sentinel。
- 新增 revision 创建回归测试，覆盖成功转发、缺依赖、错误透传。

## 验证结果

- `go test -count=1 ./pkg/api/artifact`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server`：通过。
- `git diff --check`：通过。

## 未处理项

- artifact handler 仍直接引用 generation error sentinel 和 response mapper；这属于 HTTP 表面与 generation DTO 的后续解耦切片。
- GitHub / Dependabot 安全漏洞告警仍按用户决策暂不处理。

## 闭环结论

artifact service 对 generation concrete module 的直接依赖已收口为窄 interface，测试 surface 更集中，真实运行路径保持不变。
