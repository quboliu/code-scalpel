# 方案设计

## 候选方案

### 方案 A：handler 继续引用 generation DTO，只把错误映射移出

优点：改动少。

缺点：handler 仍依赖 generation response mapper，artifact revision endpoint 的 response contract 仍归 generation package 所有，interface 不够深。

### 方案 B：artifact module 拥有 revision response DTO 与 generation adapter

优点：handler 只依赖 artifact 语言；generation 错误转换集中在 adapter；artifact revision endpoint 的 JSON contract 有本 module 自己的 DTO 和测试。

缺点：需要复制 generation run response 的字段与转换逻辑，必须用测试保护字段不丢。

## 最终方案

采用方案 B。

新增 artifact revision response DTO：

- `ArtifactRevisionRunResponse`
- `ArtifactRevisionDiagramSetSummary`
- `ArtifactRevisionSourceJobSummary`
- `ToArtifactRevisionRunResponse`

字段和 JSON tag 对齐现有 `GenerationRunResponse`，保持外部 contract 不变。

新增 artifact revision error sentinel：

- `ErrArtifactRevisionDiagramSetNotFound`
- `ErrArtifactRevisionDiagramSetVersionNotFound`
- `ErrArtifactRevisionSourceJobNotFound`
- `ErrArtifactRevisionSourceJobNotSuccessful`
- `ErrArtifactRevisionSourceJobRequired`
- `ErrArtifactRevisionSourceFingerprintMissing`

新增 generation adapter：

- `NewGenerationRevisionRunCreator(inner RevisionRunCreator) RevisionRunCreator`
- adapter 调用 inner，并把 generation sentinel 转成 artifact sentinel。

## 实施切片

1. 在 artifact service errors 中补 revision 专用 sentinel。
2. 新增 `generation_revision_creator.go` adapter，集中 import generation package。
3. 修改 router：传入 `artifactapi.NewGenerationRevisionRunCreator(generationService)`。
4. 修改 handler：移除 generation import，成功响应改为 `ToArtifactRevisionRunResponse`，错误分支只匹配 artifact sentinel。
5. 在 DTO 中新增 artifact revision response 与 converter。
6. 补充测试：response converter 覆盖关键字段，adapter 覆盖 generation error 到 artifact error 的转换，handler error mapping 使用纯 artifact sentinel。

## 接口与数据结构变更

- HTTP route、请求体、响应 JSON 字段不变。
- Go 内部新增 artifact revision DTO 和 adapter。
- 数据库 schema 不变。

## 兼容性

- router 的真实业务路径仍由 generation service 创建 revision run。
- response JSON 保持与原 `generation.ToGenerationRunResponse` 等价。

## 回滚方案

- handler 改回直接 import generation 并调用 `generationapi.ToGenerationRunResponse`。
- router 改回直接传 generation service。
- 删除新增 DTO、adapter 和测试。

## 验证方案

- `go test -count=1 ./pkg/api/artifact`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
- 用 `rg` 检查 `pkg/api/artifact/handler.go` 不再 import `pkg/api/generation`。
