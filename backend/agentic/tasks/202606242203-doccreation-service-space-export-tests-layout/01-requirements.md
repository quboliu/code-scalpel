# 需求分析

## 背景

`service_test.go` 已拆出多组服务测试，但仍包含 Export to Space 相关测试。领域词表已明确：后端旧名 `PublishDraftToSpace` 表示把独立 `Document` 归入某个 Codeset 的 Space，不等同于 Publish 到 Market。

## 目标

- 将 Export to Space 服务测试从 `service_test.go` 拆入 `service_space_export_test.go`。
- 将仅服务这组测试的 `fakeSpacePublisher` 一并移动到新测试文件。
- 保持测试函数名、断言和业务语义不变。
- 继续降低 `service_test.go` 的体积和职责混杂度。

## 非目标

- 不重命名生产代码中的 `PublishDraftToSpace` 历史标识符。
- 不修改 Export to Space implementation。
- 不调整 handler、DTO、路由或 Space publisher adapter。
- 不处理 Market Publish / Unpublish 语义。

## 用户故事

作为维护者，我希望排查 Document 归入 Codeset Space 的 provenance 元数据时，可以直接打开 `service_space_export_test.go` 找到相关服务级测试和 fake adapter。

作为后续重构执行者，我希望 Export to Space 测试与 Publish 到 Market 的语义区分更明显，避免继续把两个不同动作混在综合测试文件里。

## 输入输出

- 输入：
  - `fakeSpacePublisher`
  - `TestPublishDraftToSpaceUsesRevisionProvenance`
  - `TestPublishDraftToSpaceRequiresPublisher`
- 输出：新增 `pkg/api/doccreation/service_space_export_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_space_export_test.go`

## 约束

- 只移动测试与专用 fake adapter，不改 production Interface 或 implementation。
- 测试函数名保留历史标识符，避免无关重命名扩大 diff。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 移动 `fakeSpacePublisher` 后如果遗漏 imports，会导致编译失败。
- 如果错误重命名测试函数或 production 标识符，会让本切片混入语义变更。

## 验收标准

- `service_space_export_test.go` 包含 `fakeSpacePublisher` 与上述 2 个测试。
- `service_test.go` 不再包含 `fakeSpacePublisher` 或 Export to Space 测试函数。
- 验证命令通过。
