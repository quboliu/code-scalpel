# 05 交付总结

## 文档信息

- Task ID: 202606111035-m1-s6-unified-asset-core
- 需求标题: M1 S6 pkg/assets 内核与谓词收敛
- 日期: 2026-06-11
- 负责人: Codex

## 1. 变更说明

新增 `pkg/assets` 作为统一资产内核，提供：

- `Scope` / `ScopeFor`：统一 `Own`、`Public`、`Visible`、`PublishedOnly`、`PublishedPointerEquals` 谓词。
- `CanRead` / `CanMutate`：owner NOT NULL 后的读写判定。
- `ExistingActiveForkID` + `ForkGuardOptions`：原 forkguard 并入。
- `PublishPointer` / `UnpublishPointer`：版本化资产发布指针骨架。

旧 `pkg/api/access` 与 `pkg/api/forkguard` 已删除。Market、DiagramSet、DocumentCollection、DocCreation、DiagramParadigm、Composer、Agent、Project、Observability 等调用点已改为 `pkg/assets`。

## 2. 行为保持

- 没有修改 API 对外契约。
- 没有修改断言放水；仅把旧测试夹具补齐到 S1-S5 后的统一资产字段。
- Document 与 DiagramSet 的 publish 流程保留类型内实现，因为它们分别有 revision/source snapshot 与 builtin 错误顺序语义；范式 publish/unpublish 已接入 `PublishPointer`。

## 3. 验证结果

- `GOCACHE=/tmp/go-build-cache go build ./...`：通过。
- `GOCACHE=/tmp/go-build-cache go test ./...`：通过。
- 裸谓词 grep：完成，残留原因写入 `/tmp/m1-s6-report.md`。

## 4. 闭环结论

本任务已闭环。统一资产谓词与旧 access/forkguard 双轨已收敛到 `pkg/assets`；全量构建与测试通过；完整报告已写入 `/tmp/m1-s6-report.md`。
