# 需求分析

## 背景

`service_test.go` 已拆出 DLP 与 web 上下文测试，但仍包含源 Document 选择器相关测试和它专用的 seed helper。源 Document 选择器是写作范式蒸馏选源模态的后端支撑，已有 `source_documents.go` 与 `handler_sources.go` 对应实现文件。

## 目标

- 将 `ListSourceDocuments` 服务测试从 `service_test.go` 拆入 `service_sources_test.go`。
- 将仅该测试使用的 `seedSourceDocumentCollection` 与 `seedSourceDocument` 一并移动。
- 保持测试函数名、断言和 fixture 语义不变。

## 非目标

- 不修改 `ListSourceDocuments` implementation。
- 不调整源 Document 排序、权限或摘要逻辑。
- 不重构通用 fixture。
- 不移动 collaborator 测试。

## 用户故事

作为维护者，我希望修改源文章选择器后端逻辑时，可以直接打开 `service_sources_test.go` 找到服务级测试和专用 fixture。

作为后续重构执行者，我希望 `service_test.go` 继续瘦身，逐步只保留共享 fake / fixture 与少量基础测试。

## 输入输出

- 输入：
  - `TestListSourceDocumentsUsesAllReadableCollections`
  - `seedSourceDocumentCollection`
  - `seedSourceDocument`
- 输出：新增 `pkg/api/doccreation/service_sources_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_sources_test.go`

## 约束

- 只移动测试与专用 helper，不改断言语义。
- 保持测试函数名不变，Go test 发现行为不变。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新测试文件 import 不完整会导致编译失败。
- 如果移动 helper 时误改字段，会改变源 Document fixture 语义。

## 验收标准

- `service_sources_test.go` 包含源 Document 选择器服务测试与两个专用 seed helper。
- `service_test.go` 不再包含上述测试和 helper。
- 验证命令通过。
