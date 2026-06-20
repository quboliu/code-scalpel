# 03 方案设计

## 文档信息

- Task ID: 202606192255-ua-cards-native-domain-detail-panels
- 需求标题: UA Cards Native Domain 详情 Panel 补全
- 日期: 2026-06-19
- 负责人: Worker B / Codex

## 1. 设计目标

- 对齐 UA `NodeInfo` 中 DomainNodeDetails 的核心信息层次。
- 只为 native domain graph 补完整详情，projected fallback 不作为本切片重点。
- Knowledge relation 点击保持 knowledge view selection。
- 不大改 GraphView，不触碰 export/search/navigation worker 范围。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 把 native domain node 映射成 structural `CardsSelection` | 改动少 | 丢 domain/flow/step 语义 | 否 |
| B | 增加 `domainSelection` + `CardsDomainInfoPanel` + helper | 信息完整，接线小 | 需要新增少量类型和 locale | 是 |
| C | 重构所有 panel 成统一 schema | 长期理想 | 超出本切片且冲突大 | 否 |

## 3. 最终方案

- `CardsDomainNodeData` 增加可选 `metadata` 与 `source`。
- UA domain adapter 将 `domainMeta`、`filePath`、`lineRange`、tags 等保留给 panel。
- 新增 `cardsDomainInfo.ts`，负责从 `CardsDomainFlowNode` + `CardsDomainGraph` 生成 metrics、relations、metadata/source rows。
- 新增 `CardsDomainInfoPanel.tsx`，复用现有 panel primitives 和 knowledge relation/meta 样式。
- `CardsGraphView` 用 `selectedNodeId` 从 `domainGraph.nodeById` 或 `data.sourceNodeId` 反查 `domainSelection`，传给 `CardsSidebar`。
- `CardsSidebar` 在 info tab 中优先显示 `CardsDomainInfoPanel`；knowledge panel 使用新增 `onKnowledgeReveal`。
- `CardsGraphView` 传 `onKnowledgeReveal={focusProjectNode}`，避免 knowledge relation 走 structural reveal。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Native domain metadata/source 保留 | AFK | — | US-1, US-2, US-3 | adapter/helper tests |
| S-2 | Domain info helper + panel | AFK | S-1 | US-1, US-2, US-3 | RTL panel tests |
| S-3 | Sidebar/GraphView 最小接线 | AFK | S-2 | US-4, US-5 | Sidebar focused test |
| S-4 | 验证与提交 | AFK | S-1~S-3 | US-5 | Vitest + commit |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 数据结构 | Domain node data metadata/source | 前端内部字段 |
| UI | `CardsDomainInfoPanel` | native domain / flow / step 信息框 |
| Helper | `cardsDomainInfo.ts` | metrics/relations/source rows 计算 |
| 接线 | `domainSelection` / `onKnowledgeReveal` | 最小 prop 扩展 |
| 文案 | `domainPanel` locale | zh/en 同步 |
| 测试 | panel/sidebar focused tests | 覆盖 domain 和 knowledge reveal |

## 6. 接口 / 数据结构 / 配置变更

- HTTP API: 无变更。
- 前端内部类型: `CardsDomainNodeData` 增加可选字段，向后兼容。
- 配置: 无变更。

## 7. 兼容性影响

- 没有 native domain graph 时保持原行为。
- Structural panel 和 knowledge panel 保持原渲染；只修正 knowledge relation callback 接线。
- 移动端不做专门适配，沿用现有 sidebar 渲染路径。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| `selectedNodeId` 是 source id 而非 native node id | 找不到 domainSelection | 同时按 node id 与 `data.sourceNodeId` 反查 | domain panel test |
| metadata 中 unknown value 直接渲染 | UI 出现 `[object Object]` | helper 只渲染 string/number/boolean/string[] | helper test |
| GraphView 冲突 | 合并成本增加 | 只新增 memo 和两个 prop | diff review |

## 9. 回滚方案

1. revert 本任务 commit。
2. Domain view 回到原 selection/overview 行为。
3. Knowledge relation 回到原 generic reveal 接线。

## 10. 验证方案

- 跑新增 `ua-cards-domain-info-panel` focused tests。
- 跑 sidebar/knowledge 相关 focused tests。
- 不跑 compose、不部署。

## 11. 设计结论

- 可实施。
- 实施边界清楚：native domain detail panel + knowledge reveal 接线。
