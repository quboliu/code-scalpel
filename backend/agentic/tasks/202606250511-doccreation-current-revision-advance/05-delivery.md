# 05 交付总结

## 交付内容

- 新增包内私有 Module `createCurrentRevisionWithDB`，把“创建 Revision 并推进 Document 当前指针”收拢到单点 Implementation。
- 新增 `documentUpdatesWithCurrentRevision`，集中处理 Document updates map 与 `current_revision_id` 合并。
- 迁移以下生产路径：
  - 手动编辑与创建 Document。
  - Restore / Fork。
  - DLP apply。
  - Proposal apply。
- 新增 helper 单测，覆盖 current pointer 推进、parent 快照、显式 parent 保留和 updates map 不污染。

## 验收结论

本轮重构已闭环。Revision 推进知识从多个 caller 收拢到 `createCurrentRevisionWithDB` 私有 Module，外部 Interface、数据库结构和用户可见行为保持不变；Go 测试、server build、核心服务重部署和浏览器冒烟均通过。

重部署后的用户入口可访问：

- `http://192.168.67.3:3000`

浏览器验证结果：`/`、`/workbench/doc`、`/workbench/draw`、`/doc-collections`、`/diagram-sets`、`/codesets`、`/codesets/new` 均成功渲染，Puppeteer 收集到 `CONSOLE_ERRORS: 0`。

## 后续建议

- 下一步继续审视 Proposal apply 中 Proposal 状态迁移与冲突处理，看看是否能形成更深的 Proposal lifecycle Module。
