# 需求分析

## 背景

上一轮 `proposal apply` 重构中，新增测试暴露了 `DocumentRevision.ParentRevisionID` 的 pointer alias 问题：把 `doc.CurrentRevisionID` 指针直接赋给新 Revision 后，如果后续 GORM 重新扫描同一个 `Document` 对象，可能覆盖该指针指向的值，导致返回对象中的 parent 变成新 Revision 自己。当前剩余同类写法还存在于手动编辑、恢复历史 Revision、DLP 脱敏应用路径。

## 目标

- 为 Document 当前 Revision id 快照建立一个私有内部 Module，集中处理 UUID 指针复制。
- 替换所有 `ParentRevisionID: doc.CurrentRevisionID` 写法。
- 补测试覆盖手动编辑、DLP apply、Restore 三条路径的 parent Revision 不变量。
- 保持 HTTP contract、数据库 schema、业务流程不变。

## 非目标

- 不调整 Revision 列表、DTO、发布/恢复/fork 的外部语义。
- 不改 DLP 扫描策略。
- 不改 Proposal apply 之外的写入顺序。
- 不处理依赖漏洞和前端 lint warning。

## 用户故事

作为维护者，我希望任何新 Revision 的 parent 都是创建时的 current Revision 快照值，而不是共享 Document 对象内部指针。这样后续重读 Document 或更新 current revision 不会污染已经返回或持久化的 Revision 语义。

## 影响范围

- `pkg/api/doccreation/documents_revisions.go`：新增私有 helper。
- `pkg/api/doccreation/documents.go`：手动编辑 Revision parent。
- `pkg/api/doccreation/documents_revision_actions.go`：Restore Revision parent。
- `pkg/api/doccreation/dlp.go`：DLP apply Revision parent。
- `pkg/api/doccreation/proposal_revision_write.go`：复用 helper。
- 相关测试文件补充 parent 断言。

## 约束

- 必须保留事务边界与写入顺序。
- helper 只做值复制，不查询数据库，不改变 nil 语义。
- 必须记录失败测试和验证命令。

## 风险

- 测试 fixture 可能没有覆盖 Restore 路径，需要新增最小 fixture。
- 如果 helper 名称过于泛型，会削弱领域语义；应命名为 current Revision 快照。
- 如果改动范围扩大到 unrelated Revision 行为，会增加回归风险。

## 验收标准

- 仓库内不再存在 `ParentRevisionID: doc.CurrentRevisionID`。
- `currentRevisionIDSnapshot` 覆盖 nil 与非 nil 语义。
- 手动编辑、DLP apply、Restore 的 returned Revision parent 均指向原 base Revision。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server && rm -f server` 通过。
- `git diff --check` 通过。
