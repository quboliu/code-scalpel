# 05 交付总结

本阶段完成 proposal/Markdown AST patch 的标准闭环：`patch_json` 新增 `markdown_patch`，支持 `replace_document`、`append_section`、`replace_section`；proposal apply 不再只信任完整 preview，而是优先按结构化 patch 生成下一版正文。`replace_section` 找不到目标 heading 时会把 proposal 标记为 `conflicted` 并返回冲突错误，不生成 revision。

## 实施内容

- `pkg/api/doccreation/service.go`
  - 新增 `markdown_ast_v1` patch 数据结构。
  - proposal 生成时写入 `markdown_patch`。
  - apply 时通过 `applyProposalMarkdownPatch` 应用结构化 patch。
  - 新增 ATX heading 查找与 section replace 逻辑。
  - 新增 `markOwnedProposalConflicted`，确保事务回滚后 conflict 状态仍持久化。
- `pkg/api/doccreation/service_test.go`
  - 新增结构化 append patch apply 测试。
  - 新增 replace section 缺失 conflict 测试。
  - 新增 legacy preview fallback 测试。

## 验证结果

- `go test ./pkg/api/doccreation` 通过。
- 独立 smoke 栈 server 重建通过。
- API smoke 24/24 通过。
- 浏览器 smoke 通过。

## 闭环结论

- Stage 3：已闭环。
- 下一阶段：Stage 4 trace/evidence/citation，需要把 agent session steps、proposal/revision evidence refs 和 citation drill-down 串起来。
