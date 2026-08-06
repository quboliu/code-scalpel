# Cards Relationship Info Panel 设计

## 方案

新增 `lib/cardsRelationshipInfo.ts` 作为纯领域 builder：

- 输入：`CardsGraphModel`、`CardsSelection`、`CardsLocale`。
- 输出：当前节点摘要、metrics、coupling、relationship rows、relationship groups。
- seed 规则：
  - layer：层级 node id + 层级内所有 package/file/symbol ids。
  - package：package node id + package 内 file/symbol ids。
  - file：file node id + 文件内 symbol ids。
  - symbol：symbol node id + symbol id。
- 匹配规则：关系只要 source/target node 或 source/target symbol 命中 seed，即属于当前 selection 的一跳关系。
- 点击目标优先选择另一端的可见 node；不可见 symbol 回落到所在 file；portal 回落到可点击 layer/package。

## UI 调整

- `CardsRelationshipPanel` 改为消费 builder 输出。
- 面板顶部增加结构摘要 metrics：入边、出边、关系总数、耦合端点数。
- 关系行继续保留分组、路径说明、实体路径、scope、聚合状态，避免现有 parity 断言退化。

## 风险

- package/file 面板关系数会比过去更多，这是补齐关系事实，不是功能降级。
- 如果投影边与 `model.relations` 同时存在，需要按 relation id 去重，避免重复行。

## 回滚

- 回退新增 builder、测试和 `CardsRelationshipPanel` 调用即可恢复旧行为；没有数据迁移和后端改动。

