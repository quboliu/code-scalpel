# Cards Relationship Info Panel 交付

## 变更

- 新增 `cardsRelationshipInfo` 纯 builder，把一跳关系收集、seed 匹配、端点解析、路径说明、方向分组和耦合指标从 React 组件中抽离。
- `CardsRelationshipPanel` 改为消费 builder 输出，只负责渲染。
- package / file selection 现在能通过子 symbol facts 展示一跳关系；symbol 现有关系点击行为保持。
- dependency edge 纳入关系信息，避免 package/layer 依赖关系在面板中丢失。
- 全局 Cards 文案新增 `coupling` / `internal`。
- 新增 `ua-cards-relationship-info.test.ts`，覆盖 symbol、package、file 与 dependency 边。

## 回滚

- 回退本任务目录、`cardsRelationshipInfo.ts`、`CardsRelationshipPanel.tsx`、新增测试和 Cards panel 文案键即可。

