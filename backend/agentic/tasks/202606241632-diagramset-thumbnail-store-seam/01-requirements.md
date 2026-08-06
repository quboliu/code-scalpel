# 需求分析

## 背景

上一轮已把 job 创建流程对 S3 的依赖收口为 source archive fingerprint seam。继续扫描后，`pkg/api/diagramset.Service` 通过 `WithThumbnailStore(*s3.Client)` 直接持有完整 S3 client，但 API diagramset 只在两个地方使用它：thumbnail proxy 读取预渲染 SVG，以及删除 diagram 时 best-effort 删除对应 thumbnail object。

## 目标

- 将 API diagramset 对 S3 client 的直接依赖收口为 thumbnail object store Interface。
- 让 `pkg/api/diagramset/service.go` 不再 import `pkg/storage/s3`。
- 保持 thumbnail proxy 的 ETag、cache-control、content-type、安全响应头和 404 降级行为不变。
- 保持 diagram delete 时 best-effort 删除 thumbnail object 的行为不变。
- 补测试覆盖 delete cascade 使用 thumbnail store。

## 非目标

- 不重构 `pkg/diagramsets.ThumbnailRunner`；它是真正的渲染/写对象管线，继续使用 concrete S3 adapter。
- 不改 thumbnail object key 规则。
- 不改 diagram set DTO 或路由。
- 不处理 Dependabot 安全告警。

## 用户故事

作为维护 Code Scalpel 的工程师，我希望 API diagramset Module 只知道“thumbnail object store 可以读取元数据、下载和删除缩略图对象”，而不是知道完整 S3 client。这样 handler/service 的测试可以用 fake store 覆盖，后续 thumbnail 存储实现变化时不需要改 diagramset 业务逻辑。

## 输入输出

- 输入：diagram ID、用户身份、thumbnail object key，以及可选 thumbnail object store。
- 输出：
  - 有权限且 thumbnail ready 时，proxy 从 store 下载 SVG 并输出缓存响应头。
  - ETag 命中时返回 304。
  - store 未配置、对象不存在、未 ready 或无权限时返回 404。
  - 删除 diagram 时 best-effort 删除 thumbnail object，失败只记录 warn，不中断删除。

## 影响范围

- `pkg/api/diagramset/service.go`
- `pkg/api/diagramset/handler.go`
- 新增 `pkg/api/diagramset/thumbnail_store.go`
- `pkg/api/diagramset/service_test.go`
- `pkg/api/router.go` 的 diagramset service 组装点
- 任务文档 `agentic/tasks/202606241632-diagramset-thumbnail-store-seam/`

## 约束

- 修改前必须完成需求、现状、设计文档。
- 保持 Router 作为 composition root 组装 concrete S3 adapter。
- 不扩大到 thumbnail runner 或 object storage 底层包。
- 测试不依赖真实 S3。

## 风险

- 如果 thumbnail store Interface 泄漏 `s3.ObjectInfo`，API diagramset 仍会被 storage adapter 类型污染。
- 如果 `WithThumbnailStore(nil)` 行为变化，会影响无对象存储开发环境。
- 如果 delete cascade 从 best-effort 变成 hard failure，会改变用户删除 diagram 的行为。

## 验收标准

- `pkg/api/diagramset/service.go` 不再 import `pkg/storage/s3`。
- `WithThumbnailStore` 接收 `ThumbnailObjectStore`。
- S3 adapter 只在 `thumbnail_store.go` 内出现。
- 删除 diagram 会通过 fake thumbnail store 删除对象；删除失败不影响 diagram 删除。
- `go test -count=1 ./pkg/api/diagramset ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server`、`git diff --check` 通过。
