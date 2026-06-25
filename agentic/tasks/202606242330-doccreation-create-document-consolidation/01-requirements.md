# 需求分析

## 背景

`pkg/api/doccreation/documents.go` 当前只剩基础 Document CRUD 与 `createDocumentInTx`。其中 `CreateDocument` 公开入口和 `createDocumentInTx` 私有 helper 存在大段重复 implementation：两者都负责确保 Bucket collection、归一化 title/content、创建 Document、创建 initial Revision，并更新 `current_revision_id`。

重复 implementation 会降低 locality：后续若修改 Document 初始创建字段、Revision 初始字段或默认标题，必须同步两处，容易产生漂移。

## 目标

- 让 `CreateDocument` 复用 `createDocumentInTx`。
- 保持 `CreateDocument` 的公开 Interface、返回值、错误语义和后台摘要触发不变。
- 为 `CreateDocument` 公开入口补一个窄测试，锁住 initial Revision 与 `current_revision_id` 行为。

## 非目标

- 不改变 `CreateDocumentRequest` / response DTO。
- 不改变 `createDocumentInTx` 的签名。
- 不修改 Plan generation 创建 Document 的调用方式。
- 不改变文档摘要生成策略。
- 不新增 repository / adapter seam。

## 用户故事

作为维护者，我希望 Document 初始创建逻辑只有一份 implementation，后续调整默认标题、初始 Revision 字段或 Bucket collection 归属时，可以在一个地方完成。

作为后续重构执行者，我希望 `documents.go` 中的 CRUD 主路径更短，便于判断剩余代码是否需要进一步深化 Module Interface。

## 输入输出

- 输入：
  - `CreateDocument`
  - `createDocumentInTx`
- 输出：
  - `CreateDocument` 通过事务调用 `createDocumentInTx`。
  - 新增或更新测试覆盖公开入口创建行为。

## 影响范围

- `pkg/api/doccreation/documents.go`
- `pkg/api/doccreation/service_documents_test.go`

## 约束

- 公开 Interface 不变。
- `maybeRefreshDocumentSummary` 仍只在事务成功后触发。
- `createDocumentInTx` 仍可被 `plans_generation.go` 调用。
- 必须执行 `doccreation` 包测试、API / agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 若 `CreateDocument` 返回的 `doc` / `revision` 指针处理错误，可能出现 nil 或 `current_revision_id` 未设置。
- 若摘要触发移动到事务内，会改变失败隔离语义；本次必须保持事务成功后触发。
- 新测试使用 sqlite fixture，需确认 fixture 表结构支持当前写入字段。

## 验收标准

- `CreateDocument` 不再重复 Document / initial Revision 创建字段赋值。
- `createDocumentInTx` 仍保留唯一创建 implementation。
- 新增 `CreateDocument` 公开入口测试通过。
- Go 测试、构建和空白检查通过。
