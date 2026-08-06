# 05 交付总结

## 交付内容

- 新增包内私有 `documentRevisionBody` Module，集中表达 Revision body snapshot 和 Document body updates。
- `UpdateDocument`、`writeAppliedProposalRevisionWithDB`、`RestoreDraftToRevision`、`ForkDraftFromRevision`、DLP apply 和 Document 初始 Revision 写入路径改用该 Module。
- 新增单测覆盖常规正文更新和 markdown-only 更新，确认 `word_count` 统一计算、额外 update map 不被污染、markdown-only 不写 `content`。
- 本轮明确遵守纪律：不执行任何删除仓库、删除 `.git`、删除远端仓库、删除 worktree 或清仓式 Git 清理命令。

## 验收结论

- 已闭环。包级测试、相关后端回归、whitespace 检查、server 编译、server 重建、API health 和真实 Chromium `/workbench/doc` console 冒烟均通过。
- 对外行为保持：Document / Revision 数据、Proposal apply、DLP apply、HTTP Interface、DTO 和数据库 schema 均无变化。
- 本切片增加了 Revision body Module 的 Depth：调用方不再分别理解 snapshot 字段与 Document body update map，正文一致性规则的 Implementation 集中在 `documentRevisionBody`，Locality 更好。

## 后续建议

- 下一步继续检查 `createCurrentRevisionWithDB` 周边是否还能把 Revision metadata 与 apply mode / change kind 组合收敛，但不应一次性重写所有 Revision lifecycle。
- npm audit 与 Node engine warning 仍按既定决策暂不处理，等前端或相关模块重构时再评估是否直接移除高风险依赖。
