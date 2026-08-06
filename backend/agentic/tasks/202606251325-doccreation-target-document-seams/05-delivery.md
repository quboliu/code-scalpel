# 05 交付总结

## 交付内容

- 新增 `planTargetDocument` 内部结构，统一表达 Plan target Document 的 `Document + CurrentRevision`。
- 把 agent request 的 target Document 读取路径改为 `previewPlanTargetDocumentWithDB`，Interface 明确为只读预览；Plan 无 target 时只返回 transient Document，不创建数据。
- 把 GeneratePlan / Proposal draft 的 target Document 路径改为 `materializePlanTargetDocumentWithDB`，Interface 明确为事务内持久化；Plan 无 target 时继续创建 Document 和初始 Revision，并更新 Plan target/status。
- 补充 agent request 无 target 测试，证明 preview 路径不会创建 Document / Revision，也不会更新 Plan target/status。

## 验收结论

- 已闭环。doccreation 单包测试、相关后端包测试、server 编译、空白检查、Docker 重建部署、API health 和真实 Chromium `/workbench/doc` 冒烟均通过。
- 未执行任何删除仓库、删除 `.git`、删除远端仓库或清仓式 Git 清理命令。

## 后续建议

- 下一条切片建议继续处理 Proposal build 内部的 preview / patch envelope 关系，减少 `buildDocumentChangeProposal` 对多个浅 Module 的编排知识。
- 前端 Node engine、npm audit、Next lint warning 仍按用户决策暂缓处理。
