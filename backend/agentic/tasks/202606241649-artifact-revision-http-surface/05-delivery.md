# 交付总结

本切片已闭环。

## 变更说明

- 新增 `ArtifactRevisionRunResponse`、`ArtifactRevisionDiagramSetSummary`、`ArtifactRevisionSourceJobSummary`，由 artifact module 拥有 revision endpoint response contract。
- 新增 `ToArtifactRevisionRunResponse`，保持与原 `generation.ToGenerationRunResponse` 的 JSON 结构等价。
- 新增 generation revision adapter `NewGenerationRevisionRunCreator`，集中把 generation sentinel 翻译为 artifact sentinel。
- `artifact.Handler.CreateRevision` 移除 generation import，错误映射只依赖 artifact sentinel，成功响应使用 artifact DTO。
- router 改为向 artifact service 注入 `NewGenerationRevisionRunCreator(generationService)`。
- 新增测试覆盖 adapter 错误翻译、handler 错误映射、revision response JSON 兼容性。

## 验证结果

- `go test -count=1 ./pkg/api/artifact`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server`：通过。
- `git diff --check`：通过。

## 未处理项

- generation package 自身仍保留原 DTO 和 handler；这是 generation 原生 endpoint 的 owner，不属于本切片。
- GitHub / Dependabot 安全漏洞告警仍按用户决策暂不处理。

## 闭环结论

artifact revision HTTP 表面已收口到 artifact module 自己的 interface 和错误语言，generation 只作为 router 注入的 adapter implementation 保留，外部 JSON contract 未改变。
