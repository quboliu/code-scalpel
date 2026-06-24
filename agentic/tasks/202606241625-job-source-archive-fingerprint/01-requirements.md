# 需求分析

## 背景

继续从 composition root 外围扫描 concrete adapter 依赖时发现，`pkg/api/job.Service` 只为了创建分析任务时计算 zip upload 源码包 fingerprint，就直接持有完整 `*s3.Client`。这让 job Module 同时知道 S3 object key 规则、`StatObject`、ETag/size 拼接规则和完整对象存储 adapter，Interface 明显过宽。

## 目标

- 将 job 创建流程需要的外部能力收口为 “当前源码包 fingerprint” 的小 Interface。
- 让 `pkg/api/job/service.go` 不再直接 import `pkg/storage/s3`。
- 保持 zip upload 项目创建 job 时的 `CommitHash` 语义不变：`<etag-or-no-etag>:<size>`。
- 保持 source unchanged 冲突行为不变。
- 补充 job Service 单元测试，覆盖 fingerprint 写入、source unchanged 冲突和 force 绕过。

## 非目标

- 不改 upload/files 对 S3 的真实业务依赖。
- 不改 S3 object key 格式。
- 不改 job handler 响应 schema。
- 不处理 Dependabot 安全告警。

## 用户故事

作为维护 Code Scalpel 的工程师，我希望 job 创建逻辑只知道“读取当前上传源码包 fingerprint”，而不是知道对象存储 adapter 的完整实现细节。这样 source unchanged 逻辑可以用 fake source archive 直接测试，后续对象存储路径或元数据策略变化时，影响集中在一个 adapter。

## 输入输出

- 输入：project ID、用户 ID、创建 job 请求，以及可选的 source archive fingerprint reader。
- 输出：
  - zip upload 项目且有 reader 时，新 job 的 `CommitHash` 写入当前 fingerprint。
  - 如果最新成功 job 的 `CommitHash` 与当前 fingerprint 相同且未 force，返回 `SourceUnchangedError`。
  - force 为 true 时仍创建新 job。

## 影响范围

- `pkg/api/job/service.go`
- 新增 `pkg/api/job/source_archive.go`
- 新增 `pkg/api/job/service_test.go`
- `pkg/api/router.go` 的 job service 组装点
- 任务文档 `agentic/tasks/202606241625-job-source-archive-fingerprint/`

## 约束

- 修改前必须完成需求、现状、设计文档。
- Router 仍作为 composition root 组装 concrete S3 adapter。
- 不扩大到 job 队列、worker 或 upload/files 业务重构。
- 测试使用 sqlite，不依赖真实 S3 或 Postgres。

## 风险

- 若 adapter 没有保持原 fingerprint 拼接规则，会导致重复分析判断失效。
- 若 nil source archive reader 行为变化，会影响 S3 未配置时创建 job 的兼容性。
- 若 source unchanged 测试没覆盖 force，会漏掉用户显式重跑语义。

## 验收标准

- `pkg/api/job/service.go` 不再 import `pkg/storage/s3`。
- job Service 字段只持有 `SourceArchiveFingerprinter`。
- S3 adapter 仍使用 `s3.GenerateProjectSourcePath` 和 `StatObject` 保持原对象 key 与元数据语义。
- 新增测试覆盖 fingerprint 写入、unchanged 冲突、force 绕过。
- `go test -count=1 ./pkg/api/job ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server`、`git diff --check` 通过。
