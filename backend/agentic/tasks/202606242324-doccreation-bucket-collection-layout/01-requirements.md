# 需求分析

## 背景

`pkg/api/doccreation/documents.go` 在拆出 finder、Revision action、Space export 后仍包含 Bucket collection 查找 / 创建逻辑、基础 Document CRUD 与事务内创建 helper。`CreationDraftsCollectionSlug` 与 `EnsureCreationDraftsCollection` 是历史兼容命名，但其领域语义对应 `CONTEXT.md` 中的 Bucket：每用户自动创建，用于暂存 Workbench 正在创作且尚未归位的 Document。

继续把 Bucket collection implementation 放在 `documents.go` 顶部，会让基础 Document CRUD 文件继续承载存储桶初始化细节，降低 locality。

## 目标

- 将 Bucket collection 相关 implementation 移入独立文件。
- 保持 `CreationDraftsCollectionSlug`、`EnsureCreationDraftsCollection`、`ensureCreationDraftsCollection` 的名称、可见性和行为不变。
- 让 `documents.go` 更集中于基础 Document CRUD 与事务内创建 helper。

## 非目标

- 不重命名 `CreationDraftsCollectionSlug`，避免破坏历史调用。
- 不改变 `DocumentCollection` 数据模型。
- 不实现 Bucket / Market / 资产模块的大范围统一资产模型。
- 不修改 `doccollection.DeleteCollection` 的 protected collection 规则。

## 用户故事

作为维护者，我希望查找 Workbench Document 的 Bucket collection 初始化逻辑时，可以直接进入 `documents_bucket_collection.go`，而不是在 Document CRUD 文件中混找。

作为后续重构执行者，我希望 `documents.go` 进一步缩小职责，便于判断基础 CRUD 是否还有重复实现或需要更深的 Module Interface 设计。

## 输入输出

- 输入：
  - `CreationDraftsCollectionSlug`
  - `EnsureCreationDraftsCollection`
  - `ensureCreationDraftsCollection`
- 输出：新增 `pkg/api/doccreation/documents_bucket_collection.go`。

## 影响范围

- `pkg/api/doccreation/documents.go`
- `pkg/api/doccreation/documents_bucket_collection.go`

## 约束

- 只移动 implementation，不改对外 Interface。
- `CreationDraftsCollectionSlug` 必须继续从 `models.CreationDraftsCollectionSlug` 转发。
- 必须先完成任务文档，再改代码。
- 必须执行 `doccreation` 包测试、API / agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新文件 import 遗漏会导致编译失败。
- 若误改 collection 创建字段，会影响新用户首次创建 Document。
- 若误删导出常量，会破坏测试和历史调用。

## 验收标准

- Bucket collection implementation 位于 `documents_bucket_collection.go`。
- `documents.go` 不再包含 `CreationDraftsCollectionSlug` 与 ensure collection implementation。
- Go 测试、构建和空白检查通过。
