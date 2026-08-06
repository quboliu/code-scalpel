# 需求分析

## 背景

当前项目处于开发期，安全漏洞告警暂不处理，优先继续推进代码相关的结构性重构。上一批切片已分别收口 Catalog entity、observability 健康检查、job 源码包 fingerprint、diagramset thumbnail object store 等依赖边界。本切片继续沿着「从 API 层剥离具体基础设施依赖」的方向推进。

## 目标

- 将 `pkg/api/artifact` 中 artifact 下载内容读取对具体 S3 client 的直接依赖收口为窄接口。
- 保持现有下载行为不变：inline content 优先，object key 内容从对象存储读取，缺少读取器时返回 `ErrArtifactContentMissing`。
- 为 object-key 下载路径补充最小回归测试。

## 非目标

- 不调整 artifact pipeline 的 track / run 状态机。
- 不重构 `generation.Service` 依赖。
- 不重构 graph layout status provider。
- 不处理 GitHub / Dependabot 安全漏洞告警。

## 用户故事

作为维护者，我希望 artifact API service 不直接知道 S3 的下载流细节，这样后续迁移对象存储、替换测试 double、或合并 artifact profile / diagram pipeline 时，不需要在 API service 内继续传播基础设施细节。

## 输入输出

- 输入：现有 `artifact.Service` 下载逻辑、router 中 S3 client 注入点、artifact API 单元测试。
- 输出：一个 artifact 对象内容读取接口、S3 adapter、下载路径回归测试、验证记录与提交。

## 影响范围

- `pkg/api/artifact`
- `pkg/api/router.go`
- `agentic/tasks/202606241638-artifact-object-reader/`

## 约束

- 遵守 `AGENTS.md`：先分析、设计，再实施与验证。
- 文档使用新加坡中文。
- 不扩大切片，不顺手重构 generation / graph。
- 保持 `NewService(db, nil, nil)` 这类测试调用可继续工作。

## 风险

- constructor 第三个参数类型变化可能影响调用点编译。
- 下载逻辑若调整优先级，可能影响已有 inline artifact 下载。
- 测试库需要补 `generation_artifacts` 最小表结构，避免 GORM preload 或查询失败。

## 验收

- `pkg/api/artifact/service.go` 不再直接 import `pkg/storage/s3`。
- artifact object-key 下载通过窄接口读取 bytes。
- inline content 下载行为保持不变。
- object-key 缺少读取器时仍返回 `ErrArtifactContentMissing`。
- `go test -count=1 ./pkg/api/artifact`、相关 API 包测试和 `go build ./cmd/server` 通过。
