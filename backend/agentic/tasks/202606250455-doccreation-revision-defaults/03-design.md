# 设计方案

## 候选方案

### 方案 A：保持现状

优点：无改动。

缺点：默认字段知识继续分散，新增 Revision 路径容易漏填。

### 方案 B：新增默认字段 helper

新增：

```go
func documentRevisionWithDefaults(revision models.DocumentRevision) models.DocumentRevision
```

只在字段为空时填默认值：

- `PatchJSON` → `{}`
- `SourceProjectIDs` → `[]`
- `DiagramUsages` → `[]`
- `ApplyMode` → `confirm`

优点：Interface 小，Implementation 有明确 Locality；不会接管业务差异字段。

缺点：caller 仍需构造 Revision，但这是刻意保留的业务表达。

### 方案 C：统一所有 Revision 写入事务

优点：理论上能进一步减少重复。

缺点：手动编辑、DLP、Restore、Fork、Proposal apply 的事务上下文差异较大，本轮统一会扩大 Interface，风险高。

## 最终方案

采用方案 B。本轮只集中默认字段，不统一事务写入。

## 实施切片

1. 在 `documents_revisions.go` 新增 `documentRevisionWithDefaults`。
2. 迁移生产 Revision 构造点，去掉重复默认字段。
3. 新增 helper 单测，覆盖默认填充和显式字段保留。
4. 运行 Go 测试、server build、diff check。

## 兼容性

- 生成的 Revision 字段值保持一致。
- Proposal auto apply 的 `ApplyMode` 不会被覆盖。
- Restore/Fork 的 source/diagram 继承不变。
- 数据库和 API 不变。

## 回滚方案

如出现问题，可删除 helper 调用并恢复原字段手写。无 schema 和公共 Interface 变更，回滚低风险。
