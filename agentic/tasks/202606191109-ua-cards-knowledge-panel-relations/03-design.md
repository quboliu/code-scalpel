# 03 方案设计

## 文档信息

- Task ID: 202606191109-ua-cards-knowledge-panel-relations
- 需求标题: Cards Knowledge/Info 面板展示 UA 风格关系
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 在 Knowledge/Info 面板中以 UA 风格展示当前节点的 outgoing wikilinks / 等价出链与 incoming backlinks / 等价入链。
- 关系数据以真实 graph edges 为主，meta 字符串列表为兼容补充。
- 可定位到现有 graph node 的关系项支持点击 reveal/select。
- 数据不足时给出空态，保持稳定渲染。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在面板内接收完整 `CardsKnowledgeGraph`，即时从 edges 和 node meta 生成关系分组 | 数据最完整；点击可通过 `nodeById` 解析；改动局部 | 面板 props 增加 graph | 是 |
| B | 在 adapter 阶段把 relation summary 写回每个 node meta | 面板 props 较少 | 会污染 node meta；更难区分真实数据与展示数据 | 否 |
| C | 只展示 `wikilinks/backlinks` meta | 实现最小 | 无法展示已有 graph edges；点击解析弱 | 否 |

## 3. 最终方案

- `CardsGraphView` 将当前 `knowledgeGraph` 传入 `CardsSidebar`。
- `CardsSidebar` 将 `knowledgeGraph` 和 `onReveal` 传入 `CardsKnowledgeInfoPanel`。
- 新增局部 relation view model：
  - 遍历 `graph.edges`，筛选 source 或 target 为当前 node 的边。
  - `edge.source === node.id` 进入 outgoing，目标是 `edge.target`。
  - `edge.target === node.id` 进入 incoming，目标是 `edge.source`。
  - 补充读取 `node.meta.wikilinks` 和 `node.meta.backlinks`，尝试按 node id、label 或 sourceNodeId 解析到 graph node；无法解析时只展示文本，不启用点击。
  - 按方向、目标、关系类型和标签去重，避免 edge 与 meta 重复。
- UI 增加关系区块，展示目标节点标签、类型、关系 label 和目标摘要短预览。
- 点击可解析节点的关系项调用 `onReveal(targetNodeId)`。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 面板 relation view model 与分组渲染 | AFK | — | US-1, US-2, US-3, US-5 | 组件测试断言 outgoing/incoming/empty |
| S-2 | reveal 交互接线 | AFK | S-1 | US-4 | 组件测试点击关系项断言 `onReveal` |
| S-3 | 文案与样式收口 | AFK | S-1 | US-1, US-5 | 聚焦测试 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Knowledge panel props 扩展 | 接收 knowledge graph 与 reveal 回调 |
| 代码（模块/接口级） | 关系 view model | 从 edges 与 meta 生成 outgoing/incoming 分组 |
| UI | 关系列表和空态 | 展示类型、关系标签、摘要预览，可点击项为 button |
| 文案 | locale 增加 relation labels | 中英文均补充 |
| 测试 | 聚焦组件测试 | 覆盖关系分组、空态、点击 reveal |

## 6. 接口 / 数据结构 / 配置变更

- HTTP API: 无变更。
- 数据结构: 不新增持久化结构，不修改 UA graph schema。
- 配置: 无变更。

## 7. 兼容性影响

- 没有 graph 或 meta 关系时显示空态。
- 旧 knowledge node 字段仍可渲染。
- 不要求 upstream 立即补齐 wikilinks/backlinks。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 关系字符串无法解析为节点 | 点击不可用 | 文本展示且禁用点击，不假装可跳转 | 用户反馈与测试空态 |
| 关系列表过长 | 面板拥挤 | 每组截断展示前若干项 | UI 截断表现 |
| 样式在真实页面有细节问题 | 视觉回归 | 聚焦测试先覆盖结构；交付记录未部署 live 的限制 | 后续 live smoke |

## 9. 回滚方案

1. 回退本任务 commit。
2. 重新运行聚焦前端测试。
3. 确认 Sidebar 回到旧 Knowledge/Info 面板行为。

## 10. 验证方案

- 运行 `npx vitest run src/__tests__/codesets/ua-cards-knowledge-info-panel.test.tsx --reporter verbose`。
- 时间允许时运行相关 Cards 前端测试。
- 不启动 compose；本地改动未部署到 live 时，不用 live frontend-verify 伪造症状级验证。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: Cards 知识/信息面板、Sidebar/GraphView 接线、locale、样式和聚焦测试。
- 需补充事项: 无。
